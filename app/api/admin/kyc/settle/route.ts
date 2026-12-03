import { FieldValue } from "firebase-admin/firestore";
import { requireAdmin } from "@/lib/server/admin-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Final states an administrator can move a KYC submission into. */
const REVIEW_STATUSES = new Set(["verified", "rejected"]);

function readString(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/**
 * Reviews a single KYC submission. The transaction flips the submission record,
 * mirrors the outcome onto the member's profile `kycStatus`, and records a
 * member notification plus an admin audit entry in one atomic commit.
 */
export async function POST(request: Request) {
  const access = await requireAdmin(request);

  if (!access.ok) {
    return Response.json({ error: access.message }, { status: access.status });
  }

  let body: Record<string, unknown>;

  try {
    const parsed = await request.json();

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return Response.json({ error: "Invalid request body." }, { status: 400 });
    }

    body = parsed as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Invalid JSON request." }, { status: 400 });
  }

  const uid = readString(body.uid, 128);
  const id = readString(body.id, 200);
  const status = readString(body.status, 20);

  if (!uid || !id || !REVIEW_STATUSES.has(status)) {
    return Response.json(
      { error: "Invalid KYC review request." },
      { status: 400 },
    );
  }

  const { adminUid, db } = access;

  const recordRef = db.collection("users").doc(uid).collection("kyc").doc(id);
  const profileRef = db.collection("users").doc(uid);
  const notificationRef = db.collection("userNotifications").doc();
  const auditRef = db.collection("adminAuditLogs").doc();

  try {
    const result = await db.runTransaction(async (transaction) => {
      const recordSnapshot = await transaction.get(recordRef);

      if (!recordSnapshot.exists) {
        throw new Error("NOT_FOUND");
      }

      const currentStatus = String(recordSnapshot.data()?.status ?? "pending");

      // Review is a one-way transition out of `pending`, so an approved or
      // rejected submission can never be flipped twice.
      if (currentStatus === "verified" || currentStatus === "rejected") {
        return { alreadyReviewed: true, status: currentStatus };
      }

      transaction.set(
        recordRef,
        {
          status,
          reviewedAt: FieldValue.serverTimestamp(),
          reviewedBy: adminUid,
        },
        { merge: true },
      );

      transaction.set(
        profileRef,
        {
          kycStatus: status,
          kycReviewedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      const approved = status === "verified";

      transaction.create(notificationRef, {
        userId: uid,
        type: approved ? "kyc_approved" : "kyc_rejected",
        title: approved ? "Identity verified" : "Identity verification failed",
        message: approved
          ? "Your identity verification was approved."
          : "Your identity verification was rejected. Please resubmit your documents.",
        read: false,
        metadata: { status },
        createdAt: FieldValue.serverTimestamp(),
      });

      transaction.create(auditRef, {
        action: "kyc_reviewed",
        adminUid,
        targetUserId: uid,
        recordId: id,
        status,
        createdAt: FieldValue.serverTimestamp(),
      });

      return { alreadyReviewed: false, status };
    });

    return Response.json({
      success: true,
      status: result.status,
      message: result.alreadyReviewed
        ? "This KYC submission was already reviewed."
        : "KYC submission reviewed successfully.",
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";

    if (code === "NOT_FOUND") {
      return Response.json(
        { error: "The KYC submission could not be found." },
        { status: 404 },
      );
    }

    console.error("KYC review failed:", error);

    return Response.json(
      { error: "The KYC submission could not be reviewed." },
      { status: 500 },
    );
  }
}
