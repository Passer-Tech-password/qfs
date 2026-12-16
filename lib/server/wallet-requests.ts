import { FieldValue } from "firebase-admin/firestore";
import type { Firestore } from "firebase-admin/firestore";

/**
 * Per-user request subcollections that are created exclusively by trusted
 * server APIs. Clients may read their own records but never create them.
 */
export type WalletRequestFlow =
  | "requests"
  | "invoices"
  | "bills"
  | "tickets"
  | "swaps"
  | "escrows"
  | "disputes"
  | "deposits"
  | "fixedDeposits"
  | "activations";

/** Signals a client input problem, mapped to HTTP 400 by route handlers. */
export class RequestInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RequestInputError";
  }
}

/** Reads a JSON object body, rejecting anything that is not a plain object. */
export async function readObjectBody(
  request: Request,
): Promise<Record<string, unknown>> {
  let parsed: unknown;

  try {
    parsed = await request.json();
  } catch {
    throw new RequestInputError("Invalid JSON request.");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new RequestInputError("Invalid request body.");
  }

  return parsed as Record<string, unknown>;
}

/** Reads a trimmed string field with a hard length cap. */
export function readText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Reads a finite, non-negative number field, or null when invalid. */
export function readAmountNumber(value: unknown): number | null {
  const parsed =
    typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));

  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }

  return parsed;
}

/**
 * Creates a `pending` record in a per-user request subcollection. The record
 * identity is always derived server-side; clients can only ever produce
 * pending entries that an operator later settles.
 */
export async function createPendingRecord(
  db: Firestore,
  uid: string,
  flow: WalletRequestFlow,
  data: Record<string, unknown>,
): Promise<string> {
  const ref = db.collection("users").doc(uid).collection(flow).doc();

  await ref.set({
    ...data,
    status: "pending",
    createdAt: FieldValue.serverTimestamp(),
  });

  return ref.id;
}
