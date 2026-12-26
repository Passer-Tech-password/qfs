import { FieldValue } from "firebase-admin/firestore";
import { requireUser } from "@/lib/server/user-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACTIONS = new Set(["approve", "reject"]);

/**
 * Lets the recipient of an invoice approve or reject it from their invoice
 * list. The mirrored invoice in the recipient's subcollection is the source of
 * truth for the response; the issuer's original record is updated alongside it
 * and the issuer is notified.
 */
export async function POST(request: Request) {
  const access = await requireUser(request);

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

  const id = typeof body.id === "string" ? body.id.trim() : "";
  const action = typeof body.action === "string" ? body.action.trim().toLowerCase() : "";

  if (!id || id.length > 200 || !ACTIONS.has(action)) {
    return Response.json({ error: "Invalid invoice response." }, { status: 400 });
  }

  const { uid, db } = access;
  const status = action === "approve" ? "approved" : "rejected";
  const mirrorRef = db.collection("users").doc(uid).collection("invoices").doc(id);

  try {
    const result = await db.runTransaction(async (transaction) => {
      const mirrorSnapshot = await transaction.get(mirrorRef);

      if (!mirrorSnapshot.exists) {
        throw new Error("NOT_FOUND");
      }

      const mirror = mirrorSnapshot.data() ?? {};

      if (mirror.incoming !== true) {
        throw new Error("NOT_INCOMING");
      }

      const currentStatus = String(mirror.status ?? "pending");

      // A response is a one-way transition out of `pending`; a second response
      // can never flip an already answered invoice.
      if (currentStatus !== "pending") {
        return { alreadySettled: true, status: currentStatus };
      }

      const creatorId = typeof mirror.creatorId === "string" ? mirror.creatorId : "";
      const sourceId = typeof mirror.sourceId === "string" ? mirror.sourceId : "";

      if (!creatorId || !sourceId) {
        throw new Error("INVALID_INVOICE");
      }

      const amount = String(mirror.amount ?? "");
      const currency = String(mirror.currency ?? mirror.symbol ?? "");

      transaction.set(
        mirrorRef,
        { status, respondedAt: FieldValue.serverTimestamp() },
        { merge: true },
      );

      transaction.set(
        db.collection("users").doc(creatorId).collection("invoices").doc(sourceId),
        { status, respondedAt: FieldValue.serverTimestamp() },
        { merge: true },
      );

      transaction.create(db.collection("userNotifications").doc(), {
        userId: creatorId,
        type: action === "approve" ? "invoice_approved" : "invoice_rejected",
        title: action === "approve" ? "Invoice approved" : "Invoice rejected",
        message:
          action === "approve"
            ? `Your invoice for ${amount} ${currency} was approved by the recipient.`
            : `Your invoice for ${amount} ${currency} was rejected by the recipient.`,
        read: false,
        metadata: { invoiceId: sourceId, status },
        createdAt: FieldValue.serverTimestamp(),
      });

      return { alreadySettled: false, status };
    });

    return Response.json({
      success: true,
      status: result.status,
      message: result.alreadySettled
        ? "This invoice was already responded to."
        : "Invoice response recorded.",
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";

    if (code === "NOT_FOUND") {
      return Response.json({ error: "This invoice could not be found." }, { status: 404 });
    }

    if (code === "NOT_INCOMING") {
      return Response.json(
        { error: "Only invoices sent to you can be approved or rejected." },
        { status: 403 },
      );
    }

    if (code === "INVALID_INVOICE") {
      return Response.json(
        { error: "This invoice is missing details and cannot be responded to." },
        { status: 409 },
      );
    }

    console.error("Invoice response failed:", error);

    return Response.json({ error: "The invoice response could not be saved." }, { status: 500 });
  }
}
