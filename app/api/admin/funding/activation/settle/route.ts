import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { requireAdmin } from "@/lib/server/admin-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Approves or rejects a member's activation redemption request. Approval marks
 * the account as activated; both outcomes are recorded atomically.
 */
export async function POST(request: NextRequest) {
  try {
    const access = await requireAdmin(request);

    if (!access.ok) {
      return NextResponse.json(
        { error: access.message },
        { status: access.status },
      );
    }

    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 },
      );
    }

    const uid = typeof body.uid === "string" ? body.uid.trim() : "";
    const id = typeof body.id === "string" ? body.id.trim() : "";
    const status = body.status;

    if (!uid || uid.length > 128 || !id || id.length > 128) {
      return NextResponse.json(
        { error: "A valid user and request are required." },
        { status: 400 },
      );
    }

    if (status !== "completed" && status !== "rejected") {
      return NextResponse.json(
        { error: "Unsupported settlement status." },
        { status: 400 },
      );
    }

    const { db, adminUid } = access;

    const userRef = db.collection("users").doc(uid);
    const requestRef = userRef.collection("activations").doc(id);
    const auditRef = db.collection("adminAuditLogs").doc();
    const notificationRef = db.collection("userNotifications").doc();

    const result = await db.runTransaction(async (transaction) => {
      // All reads must happen before writes in a Firestore transaction.
      const [userSnapshot, requestSnapshot] = await Promise.all([
        transaction.get(userRef),
        transaction.get(requestRef),
      ]);

      if (!userSnapshot.exists) throw new Error("USER_NOT_FOUND");
      if (!requestSnapshot.exists) throw new Error("REQUEST_NOT_FOUND");

      const record = requestSnapshot.data()!;

      if (record.status !== "pending") {
        throw new Error("ALREADY_SETTLED");
      }

      const approved = status === "completed";

      transaction.set(
        requestRef,
        {
          status,
          settledAt: FieldValue.serverTimestamp(),
          settledBy: adminUid,
        },
        { merge: true },
      );

      if (approved) {
        transaction.set(
          userRef,
          {
            activationStatus: "activated",
            activatedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
      }

      transaction.create(auditRef, {
        action: approved
          ? "admin_activation_approved"
          : "admin_activation_rejected",
        adminUid,
        targetUserId: uid,
        requestId: id,
        createdAt: FieldValue.serverTimestamp(),
      });

      transaction.create(notificationRef, {
        userId: uid,
        type: "activation",
        title: approved ? "Account activated" : "Activation request rejected",
        message: approved
          ? "Your account has been activated. Your funded balance is now available."
          : "Your activation request was rejected. Please contact support for assistance.",
        read: false,
        metadata: { requestId: id },
        createdAt: FieldValue.serverTimestamp(),
      });

      return { approved };
    });

    return NextResponse.json({
      success: true,
      status,
      message: result.approved
        ? "Account activated."
        : "Activation request rejected.",
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";

    if (code === "USER_NOT_FOUND") {
      return NextResponse.json(
        { error: "The user account does not exist." },
        { status: 404 },
      );
    }

    if (code === "REQUEST_NOT_FOUND") {
      return NextResponse.json(
        { error: "The activation request could not be found." },
        { status: 404 },
      );
    }

    if (code === "ALREADY_SETTLED") {
      return NextResponse.json(
        { error: "This activation request has already been settled." },
        { status: 409 },
      );
    }

    console.error("Admin activation settlement failed:", error);

    return NextResponse.json(
      { error: "Unable to settle the activation request." },
      { status: 500 },
    );
  }
}
