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
 * Lets the payer of a money request approve or reject it from their Payment
 * Requests list. Approving debits the payer and credits the requester in one
 * atomic transaction; rejecting only records the decision. The mirrored request
 * in the payer's subcollection is the source of truth for the response; the
 * requester's original record is updated alongside it and the requester is
 * notified.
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
    return Response.json({ error: "Invalid request response." }, { status: 400 });
  }

  const { uid, db } = access;
  const rejecting = action === "reject";
  const newStatus = rejecting ? "rejected" : "approved";

  const mirrorRef = db.collection("users").doc(uid).collection("requests").doc(id);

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
      // can never move funds or flip an already answered request.
      if (currentStatus !== "pending") {
        return { alreadySettled: true, status: currentStatus, amount: "", currency: "" };
      }

      const requesterId = typeof mirror.requesterId === "string" ? mirror.requesterId : "";
      const sourceId = typeof mirror.sourceId === "string" ? mirror.sourceId : "";

      if (!requesterId || !sourceId) {
        throw new Error("INVALID_REQUEST");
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
      const requesterSourceRef = db
        .collection("users")
        .doc(requesterId)
        .collection("requests")
        .doc(sourceId);

      if (!rejecting) {
        const payerWalletRef = db.collection("wallets").doc(uid);
        const requesterWalletRef = db.collection("wallets").doc(requesterId);
        const payerWalletSnapshot = await transaction.get(payerWalletRef);
        const requesterWalletSnapshot = await transaction.get(requesterWalletRef);

        const payerBalances = normalizeBalances(payerWalletSnapshot.data()?.balances);
        const requesterBalances = normalizeBalances(
          requesterWalletSnapshot.data()?.balances,
        );

        if (!payerBalances || !requesterBalances) {
          throw new Error("INVALID_WALLET_BALANCE");
        }

        const payerNext = applyDelta(payerBalances[currency], -amountUnits);

        if (payerNext === null) {
          throw new Error("INSUFFICIENT_FUNDS");
        }

        const requesterNext = applyDelta(requesterBalances[currency], amountUnits);

        if (requesterNext === null) {
          throw new Error("BALANCE_LIMIT_EXCEEDED");
        }

        transaction.set(
          payerWalletRef,
          {
            userId: uid,
            balances: { ...payerBalances, [currency]: payerNext },
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );

        transaction.set(
          requesterWalletRef,
          {
            userId: requesterId,
            balances: { ...requesterBalances, [currency]: requesterNext },
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );

        transaction.create(db.collection("walletTransactions").doc(), {
          userId: uid,
          counterpartyId: requesterId,
          type: "request_paid",
          currency,
          amount,
          amountUnits,
          previousBalance: formatWalletAmount(payerBalances[currency], currency),
          previousBalanceUnits: payerBalances[currency],
          newBalance: formatWalletAmount(payerNext, currency),
          newBalanceUnits: payerNext,
          reference: sourceId,
          status: "completed",
          createdAt: FieldValue.serverTimestamp(),
        });

        transaction.create(db.collection("walletTransactions").doc(), {
          userId: requesterId,
          counterpartyId: uid,
          type: "request_payment_received",
          currency,
          amount,
          amountUnits,
          newBalance: formatWalletAmount(requesterNext, currency),
          newBalanceUnits: requesterNext,
          reference: sourceId,
          status: "completed",
          createdAt: FieldValue.serverTimestamp(),
        });

        transaction.create(db.collection("userNotifications").doc(), {
          userId: uid,
          type: "request_paid",
          title: "Payment request paid",
          message: `${amount} ${currency} was debited from your wallet for the approved request.`,
          read: false,
          metadata: { requestId: sourceId, currency, amount },
          createdAt: FieldValue.serverTimestamp(),
        });
      }

      transaction.set(
        mirrorRef,
        { status: newStatus, amountUnits, respondedAt: FieldValue.serverTimestamp() },
        { merge: true },
      );

      transaction.set(
        requesterSourceRef,
        { status: newStatus, amountUnits, respondedAt: FieldValue.serverTimestamp() },
        { merge: true },
      );

      transaction.create(db.collection("userNotifications").doc(), {
        userId: requesterId,
        type: rejecting ? "payment_request_rejected" : "payment_request_approved",
        title: rejecting ? "Payment request rejected" : "Payment request paid",
        message: rejecting
          ? `Your request for ${amount} ${currency} was rejected.`
          : `Your request for ${amount} ${currency} was approved and ${amount} ${currency} was credited to your wallet.`,
        read: false,
        metadata: { requestId: sourceId, status: newStatus, currency, amount },
        createdAt: FieldValue.serverTimestamp(),
      });

      return { alreadySettled: false, status: newStatus, amount, currency };
    });

    return Response.json({
      success: true,
      status: result.status,
      message: result.alreadySettled
        ? "This request was already responded to."
        : rejecting
          ? "Request rejected."
          : `Request approved. ${result.amount} ${result.currency} was transferred.`,
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";

    if (code === "NOT_FOUND") {
      return Response.json({ error: "This request could not be found." }, { status: 404 });
    }

    if (code === "NOT_INCOMING") {
      return Response.json(
        { error: "Only requests sent to you can be approved or rejected." },
        { status: 403 },
      );
    }

    if (code === "INSUFFICIENT_FUNDS") {
      return Response.json(
        { error: "Insufficient balance to approve this request." },
        { status: 400 },
      );
    }

    if (code === "BALANCE_LIMIT_EXCEEDED") {
      return Response.json(
        { error: "The request amount exceeds the supported range." },
        { status: 400 },
      );
    }

    if (code === "INVALID_REQUEST") {
      return Response.json(
        { error: "This request is missing details and cannot be responded to." },
        { status: 409 },
      );
    }

    if (code === "INVALID_AMOUNT" || code === "INVALID_WALLET_BALANCE") {
      return Response.json(
        { error: "This request cannot be settled. Please contact support." },
        { status: 409 },
      );
    }

    console.error("Request response failed:", error);

    return Response.json({ error: "The request response could not be saved." }, { status: 500 });
  }
}
