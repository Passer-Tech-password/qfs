
import { FieldValue } from "firebase-admin/firestore";
import type {
  DocumentReference,
  QueryDocumentSnapshot,
} from "firebase-admin/firestore";
import { requireAdmin } from "@/lib/server/admin-api";
import {
  formatWalletAmount,
  isWalletCurrency,
} from "@/lib/server/wallet-currency";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PAGE_SIZE = 300;
const WRITE_BATCH = 400;
const MAX_SCAN = 5000;

/**
 * Copies every existing administrative funding into the target user's own
 * deposit history. New fundings mirror themselves at funding time; this
 * endpoint repairs accounts that were credited before that mirror existed so
 * the credit also appears on the member's Transaction History page.
 */
export async function POST(request: Request) {
  const access = await requireAdmin(request);

  if (!access.ok) {
    return Response.json(
      { error: access.message },
      { status: access.status },
    );
  }

  const { db } = access;

  try {
    let scanned = 0;
    let created = 0;
    let skipped = 0;
    let lastDoc: QueryDocumentSnapshot | null = null;

    // walletTransactions is ordered by document id by default, so pagination
    // via startAfter is stable across pages.
    while (scanned < MAX_SCAN) {
      let pageQuery = db
        .collection("walletTransactions")
        .where("type", "==", "admin_funding")
        .limit(PAGE_SIZE);

      if (lastDoc) {
        pageQuery = pageQuery.startAfter(lastDoc);
      }

      const page = await pageQuery.get();

      if (page.empty) break;

      lastDoc = page.docs[page.docs.length - 1];
      scanned += page.docs.length;

      type Candidate = {
        ref: DocumentReference;
        record: Record<string, unknown>;
      };

      const candidates: Candidate[] = [];

      for (const doc of page.docs) {
        const data = doc.data();
        const uid = typeof data.userId === "string" ? data.userId : "";
        const currency = data.currency;
        const idempotencyKey =
          typeof data.idempotencyKey === "string" && data.idempotencyKey
            ? data.idempotencyKey
            : doc.id.startsWith("fund_")
              ? doc.id.slice("fund_".length)
              : "";

        if (!uid || !idempotencyKey || !isWalletCurrency(currency)) {
          skipped += 1;
          continue;
        }

        const cryptoAmount =
          typeof data.amount === "string"
            ? Number(data.amount)
            : typeof data.amount === "number"
              ? data.amount
              : typeof data.amountUnits === "number"
                ? Number(formatWalletAmount(data.amountUnits, currency))
                : Number.NaN;

        const record: Record<string, unknown> = {
          asset: currency,
          symbol: currency,
          network: "Admin credit",
          cryptoAmount: Number.isFinite(cryptoAmount) ? cryptoAmount : 0,
          status: "completed",
          source: "admin",
          adminUid: typeof data.adminUid === "string" ? data.adminUid : "",
          note: typeof data.note === "string" ? data.note : "",
          createdAt: data.createdAt ?? FieldValue.serverTimestamp(),
        };

        // USDT is pegged 1:1 to USD; other assets have no server-side price.
        if (currency === "USDT") {
          record.usdAmount = record.cryptoAmount;
        }

        candidates.push({
          ref: db
            .collection("users")
            .doc(uid)
            .collection("deposits")
            .doc(`admin_deposit_${idempotencyKey}`),
          record,
        });
      }

      // Check which deposit documents already exist so the repair is
      // idempotent and never duplicates an entry.
      const missing: Candidate[] = [];

      for (let i = 0; i < candidates.length; i += PAGE_SIZE) {
        const chunk = candidates.slice(i, i + PAGE_SIZE);
        const snapshots = await db.getAll(...chunk.map((c) => c.ref));

        snapshots.forEach((snapshot, index) => {
          if (snapshot.exists) {
            skipped += 1;
          } else {
            missing.push(chunk[index]);
          }
        });
      }

      for (let i = 0; i < missing.length; i += WRITE_BATCH) {
        const batch = db.batch();

        for (const candidate of missing.slice(i, i + WRITE_BATCH)) {
          batch.set(candidate.ref, candidate.record);
        }

        await batch.commit();
      }

      created += missing.length;

      if (page.docs.length < PAGE_SIZE) break;
    }

    return Response.json({
      success: true,
      scanned,
      created,
      skipped,
      message:
        created > 0
          ? `${created} administrative deposit${created === 1 ? "" : "s"} added to member histories.`
          : "All administrative fundings are already visible in member histories.",
    });
  } catch (error) {
    console.error("Admin deposit history backfill failed:", error);

    return Response.json(
      { error: "Unable to repair deposit history." },
      { status: 500 },
    );
  }
}
