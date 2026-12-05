"use client";

import { collection, getDocs, type Firestore } from "firebase/firestore";
import { getFirebaseClients } from "@/lib/firebase/client";

/** Cloudinary reference to one uploaded KYC document. */
export type KycDocumentRef = {
  publicId: string;
  format: string;
  resourceType: string;
  deliveryType: string;
};

/** A single KYC submission collected from a member's `kyc` subcollection. */
export type KycSubmission = {
  id: string;
  uid: string;
  userLabel: string;
  idType: string;
  idNumber: string;
  status: string;
  createdAt: unknown;
  frontDocument: KycDocumentRef | null;
  backDocument: KycDocumentRef | null;
};

/** Signed URLs for the documents attached to a submission. */
export type KycDocuments = {
  front: string | null;
  back: string | null;
};

function toDocumentRef(value: unknown): KycDocumentRef | null {
  if (!value || typeof value !== "object") return null;
  const data = value as Record<string, unknown>;
  const publicId = typeof data.publicId === "string" ? data.publicId : "";
  if (!publicId) return null;
  return {
    publicId,
    format: typeof data.format === "string" ? data.format : "",
    resourceType: typeof data.resourceType === "string" ? data.resourceType : "image",
    deliveryType: typeof data.deliveryType === "string" ? data.deliveryType : "authenticated",
  };
}

function toMillis(value: unknown): number {
  const timestamp = value as { toMillis?: () => number; toDate?: () => Date } | null;
  if (timestamp && typeof timestamp.toMillis === "function") return timestamp.toMillis();
  if (timestamp && typeof timestamp.toDate === "function") return timestamp.toDate().getTime();
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

async function loadUserIndex(db: Firestore) {
  const snap = await getDocs(collection(db, "users"));
  return snap.docs.map((d) => {
    const data = d.data() as {
      firstName?: string;
      lastName?: string;
      username?: string;
      email?: string;
    };
    const name = `${data.firstName ?? ""} ${data.lastName ?? ""}`.trim();
    return { uid: d.id, label: name || data.username || data.email || d.id };
  });
}

/**
 * Collects every KYC submission across all members. Submissions live in
 * per-user subcollections, so the admin console fans out over the `users`
 * index rather than relying on a collection-group index.
 */
export async function loadKycSubmissions(): Promise<KycSubmission[]> {
  const { db } = getFirebaseClients();
  const users = await loadUserIndex(db);
  const results: KycSubmission[] = [];

  await Promise.all(
    users.map(async (user) => {
      try {
        const snap = await getDocs(collection(db, "users", user.uid, "kyc"));
        snap.docs.forEach((d) => {
          const data = d.data() as Record<string, unknown>;
          results.push({
            id: d.id,
            uid: user.uid,
            userLabel: user.label,
            idType: String(data.idType ?? ""),
            idNumber: String(data.idNumber ?? ""),
            status: String(data.status ?? "pending"),
            createdAt: data.createdAt,
            frontDocument: toDocumentRef(data.frontDocument),
            backDocument: toDocumentRef(data.backDocument),
          });
        });
      } catch {
        // Members without submissions simply contribute nothing.
      }
    }),
  );

  return results.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
}

/**
 * Reviews a KYC submission. The server verifies the admin session, flips the
 * submission record, and mirrors the outcome onto the member's profile.
 */
export async function settleKycSubmission(
  submission: KycSubmission,
  status: "verified" | "rejected",
): Promise<void> {
  const { auth } = getFirebaseClients();
  const user = auth.currentUser;

  if (!user) {
    throw new Error("Authentication required.");
  }

  const token = await user.getIdToken();
  const response = await fetch("/api/admin/kyc/settle", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ uid: submission.uid, id: submission.id, status }),
  });

  const result = (await response.json().catch(() => ({}))) as { error?: string };

  if (!response.ok) {
    throw new Error(result.error || "Failed to review the KYC submission.");
  }
}

/**
 * Resolves signed, time-limited URLs for the documents attached to a KYC
 * submission. Uploaded documents are stored as private Cloudinary assets, so
 * the server signs each URL on the admin's behalf before it can be displayed.
 */
export async function loadKycDocuments(
  submission: KycSubmission,
): Promise<KycDocuments> {
  const { auth } = getFirebaseClients();
  const user = auth.currentUser;

  if (!user) {
    throw new Error("Authentication required.");
  }

  const token = await user.getIdToken();
  const params = new URLSearchParams({ uid: submission.uid, id: submission.id });
  const response = await fetch(`/api/admin/kyc/document?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  const result = (await response.json().catch(() => ({}))) as {
    error?: string;
    documents?: KycDocuments;
  };

  if (!response.ok || !result.documents) {
    throw new Error(result.error || "Failed to load the KYC documents.");
  }

  return result.documents;
}

/**
 * Repairs member profiles that submitted KYC before the profile `kycStatus`
 * field existed, copying each member's latest submission status onto their
 * profile. Safe to run repeatedly.
 */
export async function syncKycStatuses(): Promise<{
  updated: number;
  skipped: number;
  message: string;
}> {
  const { auth } = getFirebaseClients();
  const user = auth.currentUser;

  if (!user) {
    throw new Error("Authentication required.");
  }

  const token = await user.getIdToken();
  const response = await fetch("/api/admin/kyc/backfill", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });

  const result = (await response.json().catch(() => ({}))) as {
    error?: string;
    updated?: number;
    skipped?: number;
    message?: string;
  };

  if (!response.ok) {
    throw new Error(result.error || "Failed to sync KYC statuses.");
  }

  return {
    updated: result.updated ?? 0,
    skipped: result.skipped ?? 0,
    message: result.message || "KYC statuses synced.",
  };
}
