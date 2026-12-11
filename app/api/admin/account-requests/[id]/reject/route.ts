import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { requireAdmin } from "@/lib/server/admin-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Rejects an account request. The request status is flipped to `rejected`
 * and an optional review note can be recorded. The submitted ID document is
 * kept on file for audit purposes.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const access = await requireAdmin(request);

  if (!access.ok) {
    return NextResponse.json(
      { error: access.message },
      { status: access.status },
    );
  }

  const { id } = await params;

  if (!id || typeof id !== "string" || id.length > 128) {
    return NextResponse.json(
      { error: "A valid account request identifier is required." },
      { status: 400 },
    );
  }

  let body: { reviewNote?: unknown } = {};

  try {
    const parsed = await request.json();
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      body = parsed;
    }
  } catch {
    // Body is optional for a reject action.
  }

  const reviewNote =
    typeof body.reviewNote === "string"
      ? body.reviewNote.trim().slice(0, 500)
      : "";

  try {
    const ref = access.db.collection("accountRequests").doc(id);
    const snap = await ref.get();

    if (!snap.exists) {
      return NextResponse.json(
        { error: "The account request could not be found." },
        { status: 404 },
      );
    }

    const data = snap.data() ?? {};

    if (typeof data.status === "string" && data.status === "approved") {
      return NextResponse.json(
        { error: "An approved request cannot be rejected." },
        { status: 409 },
      );
    }

    const update: Record<string, unknown> = {
      status: "rejected",
      rejectedAt: FieldValue.serverTimestamp(),
      reviewedBy: access.adminUid,
    };

    if (reviewNote) {
      update.reviewNote = reviewNote;
    }

    await ref.set(update, { merge: true });

    await access.db.collection("adminAuditLogs").add({
      action: "admin_account_request_reject",
      adminUid: access.adminUid,
      targetRequestId: id,
      targetEmail: typeof data.email === "string" ? data.email : "",
      createdAt: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({
      success: true,
      message: "The account request has been rejected.",
    });
  } catch (error) {
    console.error("Failed to reject account request:", error);

    return NextResponse.json(
      { error: "We couldn't reject the account request." },
      { status: 500 },
    );
  }
}
