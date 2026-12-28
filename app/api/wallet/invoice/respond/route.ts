import { FieldValue } from "firebase-admin/firestore";
import { requireUser } from "@/lib/server/user-api";
import {
  formatWalletAmount,
  isWalletCurrency,
  parseWalletAmount,
} from "@/lib/server/wallet-currency";
import { applyDelta, normalizeBalances } from "@/lib/server/wallet-ledger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACTIONS = new Set(["approve", "reject"]);

/**
 * Lets the recipient of an invoice approve or reject it from their invoice
 * list. Approving debits the recipient and credits the issuer in one atomic
 * transaction; rejecting only records the decision. The mirrored invoice in the
 * recipient's subcollection is the source of truth for the response; the
 * issuer's original record is updated alongside it and the issuer is notified.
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
  const rejecting = action === "reject";
  const newStatus = rejecting ? "rejected" : "approved";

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
      // can never move funds or flip an already answered invoice.
      if (currentStatus !== "pending") {
        return { alreadySettled: true, status: currentStatus, amount: "", currency: "" };
      }

      const creatorId = typeof mirror.creatorId === "string" ? mirror.creatorId : "";
      const sourceId = typeof mirror.sourceId === "string" ? mirror.sourceId : "";

      if (!creatorId || !sourceId) {
        throw new Error("INVALID_INVOICE");
      }

      const currency = mirror.currency ?? mirror.symbol;

      if (!isWalletCurrency(currency)) {
        throw new Error("INVALID_AMOUNT");
      }

      const amountUnits = parseWalletAmount(
        typeof mirror.amount === "string" ? mirror.amount : String(mirror.amount ?? ""),
        currency,
      );

      if (amountUnits === null) {
        throw new Error("INVALID_AMOUNT");
      }

      const amount = formatWalletAmount(amountUnits, currency);
      const creatorSourceRef = db
        .collection("users")
        .doc(creatorId)
        .collection("invoices")
        .doc(sourceId);

      if (!rejecting) {
        const approverWalletRef = db.collection("wallets").doc(uid);
        const creatorWalletRef = db.collection("wallets").doc(creatorId);
        const approverWalletSnapshot = await transaction.get(approverWalletRef);
        const creatorWalletSnapshot = await transaction.get(creatorWalletRef);

        const approverBalances = normalizeBalances(
          approverWalletSnapshot.data()?.balances,
        );
        const creatorBalances = normalizeBalances(
          creatorWalletSnapshot.data()?.balances,
        );

        if (!approverBalances || !creatorBalances) {
          throw new Error("INVALID_WALLET_BALANCE");
        }

        const approverNext = applyDelta(approverBalances[currency], -amountUnits);

        if (approverNext === null) {
          throw new Error("INSUFFICIENT_FUNDS");
        }

        const creatorNext = applyDelta(creatorBalances[currency], amountUnits);

        if (creatorNext === null) {
          throw new Error("BALANCE_LIMIT_EXCEEDED");
        }

        transaction.set(
          approverWalletRef,
          {
            userId: uid,
            balances: { ...approverBalances, [currency]: approverNext },
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );

        transaction.set(
          creatorWalletRef,
          {
            userId: creatorId,
            balances: { ...creatorBalances, [currency]: creatorNext },
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );

        transaction.create(db.collection("walletTransactions").doc(), {
          userId: uid,
          counterpartyId: creatorId,
          type: "invoice_paid",
          currency,
          amount,
          amountUnits,
          previousBalance: formatWalletAmount(approverBalances[currency], currency),
          previousBalanceUnits: approverBalances[currency],
          newBalance: formatWalletAmount(approverNext, currency),
          newBalanceUnits: approverNext,
          reference: sourceId,
          status: "completed",
          createdAt: FieldValue.serverTimestamp(),
        });

        transaction.create(db.collection("walletTransactions").doc(), {
          userId: creatorId,
          counterpartyId: uid,
          type: "invoice_payment_received",
          currency,
          amount,
          amountUnits,
          newBalance: formatWalletAmount(creatorNext, currency),
          newBalanceUnits: creatorNext,
          reference: sourceId,
          status: "completed",
          createdAt: FieldValue.serverTimestamp(),
        });

        transaction.create(db.collection("userNotifications").doc(), {
          userId: uid,
          type: "invoice_paid",
          title: "Invoice paid",
          message: `${amount} ${currency} was debited from your wallet for the approved invoice.`,
          read: false,
          metadata: { invoiceId: sourceId, currency, amount },
          createdAt: FieldValue.serverTimestamp(),
        });
      }

      transaction.set(
        mirrorRef,
        { status: newStatus, amountUnits, respondedAt: FieldValue.serverTimestamp() },
        { merge: true },
      );

      transaction.set(
        creatorSourceRef,
        { status: newStatus, amountUnits, respondedAt: FieldValue.serverTimestamp() },
        { merge: true },
      );

      transaction.create(db.collection("userNotifications").doc(), {
        userId: creatorId,
        type: rejecting ? "invoice_rejected" : "invoice_approved",
        title: rejecting ? "Invoice rejected" : "Invoice paid",
        message: rejecting
          ? `Your invoice for ${amount} ${currency} was rejected by the recipient.`
          : `Your invoice for ${amount} ${currency} was approved and ${amount} ${currency} was credited to your wallet.`,
        read: false,
        metadata: { invoiceId: sourceId, status: newStatus, currency, amount },
        createdAt: FieldValue.serverTimestamp(),
      });

      return { alreadySettled: false, status: newStatus, amount, currency };
    });

    return Response.json({
      success: true,
      status: result.status,
      message: result.alreadySettled
        ? "This invoice was already responded to."
        : rejecting
          ? "Invoice rejected."
          : `Invoice approved. ${result.amount} ${result.currency} was transferred.`,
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

    if (code === "INSUFFICIENT_FUNDS") {
      return Response.json(
        { error: "Insufficient balance to approve this invoice." },
        { status: 400 },
      );
    }

    if (code === "BALANCE_LIMIT_EXCEEDED") {
      return Response.json(
        { error: "The invoice amount exceeds the supported range." },
        { status: 400 },
      );
    }

    if (code === "INVALID_INVOICE") {
      return Response.json(
        { error: "This invoice is missing details and cannot be responded to." },
        { status: 409 },
      );
    }

    if (code === "INVALID_AMOUNT" || code === "INVALID_WALLET_BALANCE") {
      return Response.json(
        { error: "This invoice cannot be settled. Please contact support." },
        { status: 409 },
      );
    }

    console.error("Invoice response failed:", error);

    return Response.json({ error: "The invoice response could not be saved." }, { status: 500 });
  }
}
