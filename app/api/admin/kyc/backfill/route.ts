import { FieldValue } from "firebase-admin/firestore";
import type { QueryDocumentSnapshot } from "firebase-admin/firestore";
import { requireAdmin } from "@/lib/server/admin-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PAGE_SIZE = 300;
const MAX_SCAN = 5000;

function toMillis(value: unknown): number {
  const timestamp = value as { toMillis?: () => number; toDate?: () => Date } | null;
  if (timestamp && typeof timestamp.toMillis === "function") return timestamp.toMillis();
  if (timestamp && typeof timestamp.toDate === "function") return timestamp.toDate().getTime();
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value;
  return 0;
}

/**
 * Repairs member profiles that submitted KYC before the profile `kycStatus`
 * field existed. For every member with a `kyc` submission but no `kycStatus`,
 * the latest submission's status is mirrored onto their profile so the app
 * shows "Under Review" instead of "Not Verified". Safe to run repeatedly.
 */
export async function POST(request: Request) {
  const access = await requireAdmin(request);

  if (!access.ok) {
    return Response.json({ error: access.message }, { status: access.status });
  }

  const { db } = access;

  try {
    let scanned = 0;
    let updated = 0;
    let skipped = 0;
    let lastDoc: QueryDocumentSnapshot | null = null;

    while (scanned < MAX_SCAN) {
      let pageQuery = db.collection("users").limit(PAGE_SIZE);

      if (lastDoc) {
        pageQuery = pageQuery.startAfter(lastDoc);
      }

      const page = await pageQuery.get();

      if (page.empty) break;

      lastDoc = page.docs[page.docs.length - 1];
      scanned += page.docs.length;

      for (const userDoc of page.docs) {
        if (userDoc.data().kycStatus) {
          skipped += 1;
          continue;
        }

        const kycSnap = await userDoc.ref.collection("kyc").get();

        if (kycSnap.empty) {
          skipped += 1;
          continue;
        }

        let latestStatus = "";
        let latestAt = -1;

        kycSnap.docs.forEach((doc) => {
          const at = toMillis(doc.data().createdAt);
          if (latestStatus === "" || at >= latestAt) {
            latestStatus = String(doc.data().status ?? "pending");
            latestAt = at;
          }
        });

        if (!latestStatus) {
          skipped += 1;
          continue;
        }

        await userDoc.ref.set(
          {
            kycStatus: latestStatus,
            kycSyncedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );

        updated += 1;
      }

      if (page.docs.length < PAGE_SIZE) break;
    }

    return Response.json({
      success: true,
      scanned,
      updated,
      skipped,
      message:
        updated > 0
          ? `${updated} member KYC status${updated === 1 ? "" : "es"} synced from submitted documents.`
          : "All member KYC statuses are already in sync.",
    });
  } catch (error) {
    console.error("KYC status backfill failed:", error);

    return Response.json(
      { error: "Unable to sync KYC statuses." },
      { status: 500 },
    );
  }
}
