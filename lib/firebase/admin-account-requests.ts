"use client";

import { getFirebaseClients } from "@/lib/firebase/client";

/** A single "Find Your QFS Account" request as returned by the admin API. */
export type AccountRequest = {
  id: string;
  governmentName: string | null;
  email: string;
  phone: string;
  idType: string;
  idNumber: string;
  status: string;
  createdAt: number | null;
  approvedAt: number | null;
  rejectedAt: number | null;
  infoSentAt: number | null;
  generatedUsername: string | null;
  generatedPassword: string | null;
  createdUid: string | null;
  reviewNote: string | null;
};

type RawAccountRequest = Omit<
  AccountRequest,
  "createdAt" | "approvedAt" | "rejectedAt" | "infoSentAt"
> & {
  createdAt: unknown;
  approvedAt: unknown;
  rejectedAt: unknown;
  infoSentAt: unknown;
};

/**
 * Normalizes a Firestore timestamp that has been serialized to JSON by an API
 * route (which may arrive as `{ seconds, nanoseconds }`, `{ _seconds, ... }`,
 * an ISO string, or a number) into epoch milliseconds.
 */
function toMillis(value: unknown): number | null {
  if (value === null || value === undefined) return null;

  const direct = value as { toMillis?: () => number; toDate?: () => Date };
  if (typeof direct.toMillis === "function") return direct.toMillis();
  if (typeof direct.toDate === "function") return direct.toDate().getTime();

  if (value instanceof Date) return value.getTime();

  if (typeof value === "number") return value;

  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : parsed;
  }

  if (typeof value === "object") {
    const seconds =
      (value as { seconds?: number }).seconds ??
      (value as { _seconds?: number })._seconds;
    if (typeof seconds === "number") return seconds * 1000;
  }

  return null;
}

function normalize(raw: RawAccountRequest): AccountRequest {
  return {
    ...raw,
    createdAt: toMillis(raw.createdAt),
    approvedAt: toMillis(raw.approvedAt),
    rejectedAt: toMillis(raw.rejectedAt),
    infoSentAt: toMillis(raw.infoSentAt),
  };
}

async function authHeader(): Promise<HeadersInit> {
  const { auth } = getFirebaseClients();
  const user = auth.currentUser;

  if (!user) {
    throw new Error("Authentication required.");
  }

  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

/** Loads every account request, newest first. */
export async function loadAccountRequests(): Promise<AccountRequest[]> {
  const response = await fetch("/api/admin/account-requests", {
    headers: await authHeader(),
    cache: "no-store",
  });

  const result = (await response.json().catch(() => ({}))) as {
    error?: string;
    requests?: RawAccountRequest[];
  };

  if (!response.ok || !result.requests) {
    throw new Error(result.error || "Failed to load account requests.");
  }

  return result.requests.map(normalize);
}

/**
 * Creates the Firebase account and member profile for a request. A username
 * and password are generated server-side and stored so they can be emailed to
 * the member via `sendAccountInfo`.
 */
export async function approveAccountRequest(
  request: AccountRequest,
): Promise<{ username: string; message: string }> {
  const response = await fetch(
    `/api/admin/account-requests/${request.id}/approve`,
    {
      method: "POST",
      headers: await authHeader(),
    },
  );

  const result = (await response.json().catch(() => ({}))) as {
    error?: string;
    message?: string;
    username?: string;
  };

  if (!response.ok) {
    throw new Error(result.error || "Failed to create the account.");
  }

  return {
    username: result.username ?? "",
    message: result.message || "The QFS account has been created.",
  };
}

/**
 * Rejects an account request with a mandatory review note. The note is stored
 * on the request and emailed to the applicant as the reason for the rejection.
 */
export async function rejectAccountRequest(
  request: AccountRequest,
  reviewNote: string,
): Promise<void> {
  const response = await fetch(
    `/api/admin/account-requests/${request.id}/reject`,
    {
      method: "POST",
      headers: {
        ...(await authHeader()),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ reviewNote }),
    },
  );

  const result = (await response.json().catch(() => ({}))) as { error?: string };

  if (!response.ok) {
    throw new Error(result.error || "Failed to reject the account request.");
  }
}

/** Emails the generated login credentials to the member. */
export async function sendAccountInfo(
  request: AccountRequest,
): Promise<string> {
  const response = await fetch(
    `/api/admin/account-requests/${request.id}/send-info`,
    {
      method: "POST",
      headers: await authHeader(),
    },
  );

  const result = (await response.json().catch(() => ({}))) as {
    error?: string;
    message?: string;
  };

  if (!response.ok) {
    throw new Error(result.error || "Failed to send the login details.");
  }

  return result.message || "Login details sent.";
}

/** Resolves a signed, time-limited URL for the attached ID document. */
export async function loadAccountRequestDocument(
  request: AccountRequest,
): Promise<string> {
  const response = await fetch(
    `/api/admin/account-requests/${request.id}/document`,
    { headers: await authHeader() },
  );

  const result = (await response.json().catch(() => ({}))) as {
    error?: string;
    url?: string;
  };

  if (!response.ok || !result.url) {
    throw new Error(result.error || "Failed to load the ID document.");
  }

  return result.url;
}
