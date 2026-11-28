"use client";

import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from "firebase/auth";
import { addDoc, collection, doc, serverTimestamp, setDoc } from "firebase/firestore";
import { getFirebaseClients } from "@/lib/firebase/client";

export type NotificationPreferences = {
  email: boolean;
  transactions: boolean;
  news: boolean;
};

export type AccountPreferences = {
  twoFactorEnabled: boolean;
  notifications: NotificationPreferences;
};

export const DEFAULT_ACCOUNT_PREFERENCES: AccountPreferences = {
  twoFactorEnabled: false,
  notifications: { email: true, transactions: true, news: true },
};

/** Reads persisted preferences off a user profile document, filling defaults. */
export function normalizeAccountPreferences(value: unknown): AccountPreferences {
  const source = (value ?? {}) as {
    twoFactorEnabled?: unknown;
    notifications?: { email?: unknown; transactions?: unknown; news?: unknown };
  };
  const notifications = source.notifications ?? {};
  const fallback = DEFAULT_ACCOUNT_PREFERENCES.notifications;

  return {
    twoFactorEnabled: source.twoFactorEnabled === true,
    notifications: {
      email:
        typeof notifications.email === "boolean" ? notifications.email : fallback.email,
      transactions:
        typeof notifications.transactions === "boolean"
          ? notifications.transactions
          : fallback.transactions,
      news: typeof notifications.news === "boolean" ? notifications.news : fallback.news,
    },
  };
}

function requireUid(): string {
  const { auth } = getFirebaseClients();
  const uid = auth.currentUser?.uid;

  if (!uid) {
    throw new Error("You must be signed in to continue.");
  }

  return uid;
}

/**
 * Persists the account's 2FA toggle and notification preferences on the user's
 * own record. The security rules only allow an owner to change the
 * `preferences` field, so role/status can never be modified this way.
 */
export async function saveAccountPreferences(
  preferences: AccountPreferences,
): Promise<void> {
  const uid = requireUid();
  const { db } = getFirebaseClients();

  await setDoc(doc(db, "users", uid), { preferences }, { merge: true });
}

/** Re-authenticates with the current password, then sets the new one. */
export async function changeAccountPassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const { auth } = getFirebaseClients();
  const user = auth.currentUser;

  if (!user || !user.email) {
    throw new Error("You must be signed in to continue.");
  }

  const credential = EmailAuthProvider.credential(user.email, currentPassword);

  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, newPassword);
}

/**
 * Records a pending account-deletion request for operator review. Nothing is
 * deleted here — settlement stays with the trusted admin workflow.
 */
export async function requestAccountDeletion(): Promise<string> {
  const uid = requireUid();
  const { db } = getFirebaseClients();

  const ref = await addDoc(collection(db, "users", uid, "deletionRequests"), {
    status: "pending",
    requestedAt: Date.now(),
    createdAt: serverTimestamp(),
  });

  return ref.id;
}
