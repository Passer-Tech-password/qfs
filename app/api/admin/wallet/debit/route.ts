import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { requireAdmin } from "@/lib/server/admin-api";
import {
  formatWalletAmount,
  isWalletCurrency,
  parseWalletAmount,
} from "@/lib/server/wallet-currency";
import {
  applyDelta,
  isValidIdempotencyKey,
  normalizeBalances,
  resolveRecipient,
  type ResolvedRecipient,
} from "@/lib/server/wallet-ledger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 60 * 1000;
const MAX_REASON_DETAIL = 300;

/** Administrative debit reasons, mirroring the funding console copy. */
const DEBIT_REASONS: Record<string, string> = {
  incorrect_funding_amount: "Incorrect funding amount",
  accidental_overfunding: "Accidental overfunding",
  duplicate_funding_correction: "Duplicate funding correction",
  incorrect_admin_credit: "Incorrect administrative credit",
  wrong_account_funding_correction: "Wrong account funding correction",
  other: "Other administrative correction",
};

type DebitResult = {
  duplicate: boolean;
  transactionId: string;
  amount: string;
  currency: string;
  previousBalance: string;
  newBalance: string;
  reassignedTo: string | null;
};

/**
 * Performs an administrative debit against a user's *available* wallet
 * balance. Reserved `holds` are stored separately and are never touched, so a
 * debit can never consume funds that are set aside for pending operations.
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

  const uid = typeof body.uid === "string" ? body.uid.trim() : "";
  const currency = body.currency;
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  const reasonDetail =
    typeof body.reasonDetail === "string" ? body.reasonDetail.trim() : "";
  const originalFundingTransactionId =
    typeof body.originalFundingTransactionId === "string"
      ? body.originalFundingTransactionId.trim()
      : "";
  const reassignInput =
    typeof body.reassignToUid === "string" ? body.reassignToUid.trim() : "";
  const idempotencyKey = body.idempotencyKey;

  if (!uid || uid.length > 128) {
    return Response.json({ error: "Select a valid user account." }, { status: 400 });
  }

  if (!isWalletCurrency(currency)) {
    return Response.json({ error: "Unsupported wallet currency." }, { status: 400 });
  }

  if (!isValidIdempotencyKey(idempotencyKey)) {
    return Response.json({ error: "Invalid debit request identifier." }, { status: 400 });
  }

  if (!Object.prototype.hasOwnProperty.call(DEBIT_REASONS, reason)) {
    return Response.json({ error: "Select a valid debit reason." }, { status: 400 });
  }

  if (reason === "other" && reasonDetail.length === 0) {
    return Response.json(
      { error: "Provide an explanation for this administrative correction." },
      { status: 400 },
    );
  }

  if (reasonDetail.length > MAX_REASON_DETAIL) {
    return Response.json(
      { error: `The reason cannot exceed ${MAX_REASON_DETAIL} characters.` },
      { status: 400 },
    );
  }

  if (originalFundingTransactionId.length > 200) {
    return Response.json({ error: "Invalid funding transaction reference." }, { status: 400 });
  }

  const amountUnits = parseWalletAmount(body.amount, currency);

  if (amountUnits === null) {
    return Response.json(
      {
        error: `Enter a valid positive ${currency} amount with no more than the permitted decimal places.`,
      },
      { status: 400 },
    );
  }

  const { db, adminUid, adminEmail } = access;

  // Wrong-account corrections may route the recovered funds to the intended
  // recipient. The target is resolved server-side and never trusted from input.
  let reassignTarget: ResolvedRecipient | null = null;

  if (reassignInput) {
    reassignTarget = await resolveRecipient(db, reassignInput);

    if (!reassignTarget) {
      return Response.json(
        { error: "The intended recipient account could not be verified." },
        { status: 404 },
      );
    }

    if (reassignTarget.uid === uid) {
      return Response.json(
        { error: "The intended recipient must be a different account." },
        { status: 400 },
      );
    }
  }

  const userRef = db.collection("users").doc(uid);
  const walletRef = db.collection("wallets").doc(uid);
  const transactionRef = db
    .collection("walletTransactions")
    .doc(`debit_${idempotencyKey}`);
  const userTransactionRef = db
    .collection("users")
    .doc(uid)
    .collection("transactions")
    .doc(`debit_${idempotencyKey}`);
  const rateRef = db.collection("adminDebitRateLimits").doc(adminUid);
  const auditRef = db.collection("adminAuditLogs").doc();
  const notificationRef = db.collection("userNotifications").doc();

  const fundingRef = originalFundingTransactionId
    ? db.collection("walletTransactions").doc(originalFundingTransactionId)
    : null;
  const reversalRef = originalFundingTransactionId
    ? db.collection("adminFundingReversals").doc(originalFundingTransactionId)
    : null;

  const targetWalletRef = reassignTarget
    ? db.collection("wallets").doc(reassignTarget.uid)
    : null;
  const targetTransactionRef = reassignTarget
    ? db.collection("walletTransactions").doc(`debit_reassign_${idempotencyKey}`)
    : null;
  const targetNotificationRef = reassignTarget
    ? db.collection("userNotifications").doc()
    : null;

  const reasonLabel = DEBIT_REASONS[reason];

  try {
    const result = await db.runTransaction(async (transaction) => {
      // All reads happen before any writes.
      const [userSnapshot, walletSnapshot, existingTransaction, rateSnapshot] =
        await Promise.all([
          transaction.get(userRef),
          transaction.get(walletRef),
          transaction.get(transactionRef),
          transaction.get(rateRef),
        ]);

      if (!userSnapshot.exists) {
        throw new Error("USER_NOT_FOUND");
      }

      if (existingTransaction.exists) {
        const existing = existingTransaction.data()!;

        const sameRequest =
          existing.userId === uid &&
          existing.adminUid === adminUid &&
          existing.currency === currency &&
          existing.amountUnits === amountUnits;

        if (!sameRequest) {
          throw new Error("IDEMPOTENCY_CONFLICT");
        }

        return {
          duplicate: true,
          transactionId: transactionRef.id,
          amount: existing.amount,
          currency: existing.currency,
          previousBalance: existing.previousBalance,
          newBalance: existing.newBalance,
          reassignedTo: existing.reassignedTo ?? null,
        } satisfies DebitResult;
      }

      const balances = normalizeBalances(walletSnapshot.data()?.balances);

      if (!balances) {
        throw new Error("INVALID_WALLET_BALANCE");
      }

      const previousUnits = balances[currency];

      // Only spendable balance may be debited; reserved funds stay untouched.
      if (previousUnits < amountUnits) {
        throw new Error("INSUFFICIENT_AVAILABLE_BALANCE");
      }

      const newUnits = previousUnits - amountUnits;

      // Original funding reversal protection: never reverse more than the
      // funding credited, and never reverse the same funding twice over.
      let reversedUnitsBefore = 0;
      let originalAmountUnits = 0;

      if (fundingRef && reversalRef) {
        const [fundingSnapshot, reversalSnapshot] = await Promise.all([
          transaction.get(fundingRef),
          transaction.get(reversalRef),
        ]);

        if (!fundingSnapshot.exists) {
          throw new Error("FUNDING_NOT_FOUND");
        }

        const funding = fundingSnapshot.data()!;

        if (
          funding.type !== "admin_funding" ||
          funding.userId !== uid ||
          funding.currency !== currency ||
          !Number.isSafeInteger(funding.amountUnits)
        ) {
          throw new Error("FUNDING_MISMATCH");
        }

        originalAmountUnits = Number(funding.amountUnits);
        reversedUnitsBefore = Number(reversalSnapshot.data()?.reversedUnits ?? 0);

        const remainingUnits = originalAmountUnits - reversedUnitsBefore;

        if (amountUnits > remainingUnits) {
          throw new Error("REVERSAL_EXCEEDED");
        }
      }

      let reassignedUnits: number | null = null;
      let targetBalancesNext: Record<string, number> | null = null;

      if (targetWalletRef && reassignTarget) {
        const targetSnapshot = await transaction.get(targetWalletRef);
        const targetBalances = normalizeBalances(targetSnapshot.data()?.balances);

        if (!targetBalances) {
          throw new Error("TARGET_WALLET_INVALID");
        }

        reassignedUnits = applyDelta(targetBalances[currency], amountUnits);

        if (reassignedUnits === null) {
          throw new Error("TARGET_BALANCE_LIMIT");
        }

        // Write the complete map so other currencies are preserved.
        targetBalancesNext = { ...targetBalances, [currency]: reassignedUnits };
      }

      const now = Date.now();
      const rateData = rateSnapshot.data();
      const previousWindow = rateData?.windowStartedAt;
      const windowStart =
        previousWindow instanceof Timestamp ? previousWindow.toMillis() : 0;
      const currentCount =
        windowStart > 0 && now - windowStart < RATE_WINDOW_MS
          ? Number(rateData?.count ?? 0)
          : 0;

      if (currentCount >= RATE_LIMIT) {
        throw new Error("RATE_LIMIT");
      }

      balances[currency] = newUnits;

      const formattedAmount = formatWalletAmount(amountUnits, currency);
      const previousBalance = formatWalletAmount(previousUnits, currency);
      const newBalance = formatWalletAmount(newUnits, currency);
      const description = reasonDetail
        ? `${reasonLabel} — ${reasonDetail}`
        : reasonLabel;

      transaction.set(
        walletRef,
        {
          userId: uid,
          balances,
          createdAt: walletSnapshot.data()?.createdAt ?? FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      // Compensating debit record. The original funding record is never touched.
      transaction.create(transactionRef, {
        userId: uid,
        adminUid,
        adminEmail,
        type: "admin_debit",
        category: "administrative_adjustment",
        currency,
        amount: formattedAmount,
        amountUnits,
        previousBalance,
        previousBalanceUnits: previousUnits,
        newBalance,
        newBalanceUnits: newUnits,
        reason,
        reasonLabel,
        reasonDetail,
        originalFundingTransactionId: originalFundingTransactionId || null,
        reassignedTo: reassignTarget?.uid ?? null,
        status: "completed",
        description,
        idempotencyKey,
        createdAt: FieldValue.serverTimestamp(),
      });

      // User-facing history entry (rendered as a debit, never a credit).
      transaction.create(userTransactionRef, {
        direction: "debit",
        type: "admin_debit",
        asset: currency,
        symbol: currency,
        amount: formattedAmount,
        amountUnits,
        status: "completed",
        description,
        reference: transactionRef.id,
        createdAt: FieldValue.serverTimestamp(),
      });

      transaction.create(auditRef, {
        action: "admin_wallet_debit",
        adminUid,
        adminEmail,
        targetUserId: uid,
        currency,
        amount: formattedAmount,
        previousBalance,
        newBalance,
        reason,
        reasonDetail,
        originalFundingTransactionId: originalFundingTransactionId || null,
        reassignedTo: reassignTarget?.uid ?? null,
        transactionId: transactionRef.id,
        status: "completed",
        createdAt: FieldValue.serverTimestamp(),
      });

      transaction.create(notificationRef, {
        userId: uid,
        type: "wallet_debit",
        title: "Account adjustment",
        message: reasonDetail
          ? `${formattedAmount} ${currency} was debited from your wallet (${reasonLabel}). Admin note: ${reasonDetail}`
          : `${formattedAmount} ${currency} was debited from your wallet (${reasonLabel}).`,
        read: false,
        metadata: {
          transactionId: transactionRef.id,
          currency,
          amount: formattedAmount,
          reason,
          reasonDetail,
        },
        createdAt: FieldValue.serverTimestamp(),
      });

      if (fundingRef && reversalRef) {
        transaction.set(
          reversalRef,
          {
            fundingTransactionId: originalFundingTransactionId,
            userId: uid,
            currency,
            originalAmountUnits,
            reversedUnits: reversedUnitsBefore + amountUnits,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
      }

      if (reassignTarget && targetWalletRef && targetTransactionRef && targetNotificationRef && targetBalancesNext && reassignedUnits !== null) {
        transaction.set(
          targetWalletRef,
          {
            userId: reassignTarget.uid,
            balances: targetBalancesNext,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );

        transaction.create(targetTransactionRef, {
          userId: reassignTarget.uid,
          adminUid,
          adminEmail,
          type: "admin_funding",
          category: "administrative_adjustment",
          currency,
          amount: formattedAmount,
          amountUnits,
          newBalance: formatWalletAmount(reassignedUnits, currency),
          newBalanceUnits: reassignedUnits,
          note: `Wrong-account funding correction from ${uid}`,
          status: "completed",
          idempotencyKey,
          createdAt: FieldValue.serverTimestamp(),
        });

        transaction.create(targetNotificationRef, {
          userId: reassignTarget.uid,
          type: "wallet_funding",
          title: "Wallet funded",
          message: reasonDetail
            ? `${formattedAmount} ${currency} was credited to your wallet (funding correction). Admin note: ${reasonDetail}`
            : `${formattedAmount} ${currency} was credited to your wallet (funding correction).`,
          read: false,
          metadata: {
            currency,
            amount: formattedAmount,
            correctedFrom: uid,
            reasonDetail,
          },
          createdAt: FieldValue.serverTimestamp(),
        });
      }

      transaction.set(rateRef, {
        adminUid,
        windowStartedAt:
          currentCount > 0 ? previousWindow : Timestamp.fromMillis(now),
        count: currentCount + 1,
        updatedAt: FieldValue.serverTimestamp(),
      });

      return {
        duplicate: false,
        transactionId: transactionRef.id,
        amount: formattedAmount,
        currency,
        previousBalance,
        newBalance,
        reassignedTo: reassignTarget?.uid ?? null,
      } satisfies DebitResult;
    });

    return Response.json({
      success: true,
      message: result.duplicate
        ? "This debit request was already processed."
        : "The account was debited successfully.",
      ...result,
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";

    if (code === "USER_NOT_FOUND") {
      return Response.json({ error: "The selected user account does not exist." }, { status: 404 });
    }

    if (code === "IDEMPOTENCY_CONFLICT") {
      return Response.json(
        { error: "This request identifier was already used for a different debit operation." },
        { status: 409 },
      );
    }

    if (code === "INSUFFICIENT_AVAILABLE_BALANCE") {
      return Response.json(
        { error: "The debit exceeds the user's available balance. Reserved funds cannot be debited." },
        { status: 400 },
      );
    }

    if (code === "FUNDING_NOT_FOUND") {
      return Response.json(
        { error: "The referenced funding transaction could not be found." },
        { status: 404 },
      );
    }

    if (code === "FUNDING_MISMATCH") {
      return Response.json(
        { error: "The referenced funding transaction does not match this user and currency." },
        { status: 409 },
      );
    }

    if (code === "REVERSAL_EXCEEDED") {
      return Response.json(
        { error: "This debit exceeds the remaining reversible amount of the original funding." },
        { status: 409 },
      );
    }

    if (code === "INVALID_WALLET_BALANCE" || code === "TARGET_WALLET_INVALID" || code === "TARGET_BALANCE_LIMIT") {
      return Response.json(
        { error: "A wallet contains invalid balance data. The debit was not applied." },
        { status: 409 },
      );
    }

    if (code === "RATE_LIMIT") {
      return Response.json(
        { error: "Debit rate limit reached. Please wait one minute before trying again." },
        { status: 429, headers: { "Retry-After": "60" } },
      );
    }

    console.error("Admin wallet debit failed:", error);

    return Response.json(
      { error: "The debit could not be completed. No balance change was confirmed." },
      { status: 500 },
    );
  }
}

/** Recent administrative debits for a target user (admin-only). */
export async function GET(request: Request) {
  const access = await requireAdmin(request);

  if (!access.ok) {
    return Response.json({ error: access.message }, { status: access.status });
  }

  const url = new URL(request.url);
  const uid = (url.searchParams.get("uid") ?? "").trim();

  if (!uid || uid.length > 128) {
    return Response.json({ error: "A valid user UID is required." }, { status: 400 });
  }

  try {
    const userSnapshot = await access.db.collection("users").doc(uid).get();

    if (!userSnapshot.exists) {
      return Response.json({ error: "User account not found." }, { status: 404 });
    }

    const snapshot = await access.db
      .collection("walletTransactions")
      .where("userId", "==", uid)
      .where("type", "==", "admin_debit")
      .orderBy("createdAt", "desc")
      .limit(30)
      .get();

    const transactions = snapshot.docs.map((doc) => {
      const data = doc.data();

      return {
        id: doc.id,
        currency: data.currency,
        amount: data.amount,
        previousBalance: data.previousBalance,
        newBalance: data.newBalance,
        adminEmail: data.adminEmail ?? "",
        reasonLabel: data.reasonLabel ?? "",
        reasonDetail: data.reasonDetail ?? "",
        reassignedTo: data.reassignedTo ?? null,
        status: data.status,
        createdAt: data.createdAt?.toDate?.().toISOString() ?? null,
      };
    });

    return Response.json({ transactions });
  } catch (error) {
    console.error("Admin debit history failed:", error);

    return Response.json({ error: "Unable to load debit history." }, { status: 500 });
  }
}
