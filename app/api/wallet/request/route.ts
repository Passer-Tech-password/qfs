import { FieldValue } from "firebase-admin/firestore";
import { requireUser } from "@/lib/server/user-api";
import {
  formatWalletAmount,
  isWalletCurrency,
  parseWalletAmount,
} from "@/lib/server/wallet-currency";
import { resolveRecipient } from "@/lib/server/wallet-ledger";
import {
  RequestInputError,
  readObjectBody,
  readText,
} from "@/lib/server/wallet-requests";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_NOTE_LENGTH = 300;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  const access = await requireUser(request);

  if (!access.ok) {
    return Response.json({ error: access.message }, { status: access.status });
  }

  try {
    const body = await readObjectBody(request);
    const currency = body.currency;
    const payer = readText(body.email, 320);
    const note = readText(body.note, MAX_NOTE_LENGTH);

    if (!isWalletCurrency(currency)) {
      throw new RequestInputError("Unsupported currency.");
    }

    if (!payer || !EMAIL_PATTERN.test(payer)) {
      throw new RequestInputError("Enter a valid payer email address.");
    }

    const amountUnits = parseWalletAmount(
      typeof body.amount === "string" ? body.amount : String(body.amount ?? ""),
      currency,
    );

    if (amountUnits === null) {
      throw new RequestInputError(`Enter a valid positive ${currency} amount.`);
    }

    const amount = formatWalletAmount(amountUnits, currency);
    const { uid, email: requesterEmail, db } = access;

    // Resolve the payer to a QFS account so they are notified and can approve
    // or reject the request from their own list. Non-member emails are still
    // recorded as requests.
    const recipient = await resolveRecipient(db, payer);
    const recipientUid =
      recipient && recipient.uid !== uid ? recipient.uid : null;

    const requestRef = db
      .collection("users")
      .doc(uid)
      .collection("requests")
      .doc();
    const batch = db.batch();

    batch.set(requestRef, {
      direction: "request",
      type: "fund_request",
      counterparty: payer,
      currency,
      symbol: currency,
      amount,
      note,
      status: "pending",
      createdAt: FieldValue.serverTimestamp(),
    });

    if (recipientUid) {
      const incomingRequestRef = db
        .collection("users")
        .doc(recipientUid)
        .collection("requests")
        .doc();

      batch.set(incomingRequestRef, {
        direction: "in",
        incoming: true,
        type: "fund_request",
        requesterId: uid,
        requesterEmail,
        sourceId: requestRef.id,
        counterparty: requesterEmail || payer,
        currency,
        symbol: currency,
        amount,
        note,
        status: "pending",
        createdAt: FieldValue.serverTimestamp(),
      });

      batch.create(db.collection("userNotifications").doc(), {
        userId: recipientUid,
        type: "payment_request_received",
        title: "Payment request received",
        message: `${requesterEmail || "A user"} requested ${amount} ${currency} from you. Approve or reject it in Payment Requests.`,
        read: false,
        metadata: { currency, amount, from: uid },
        createdAt: FieldValue.serverTimestamp(),
      });
    }

    await batch.commit();

    return Response.json({
      success: true,
      id: requestRef.id,
      message: `Payment request for ${amount} ${currency} was sent to ${payer}.`,
    });
  } catch (error) {
    if (error instanceof RequestInputError) {
      return Response.json({ error: error.message }, { status: 400 });
    }

    console.error("Wallet fund request failed:", error);

    return Response.json(
      { error: "The request could not be submitted. Please try again." },
      { status: 500 },
    );
  }
}
