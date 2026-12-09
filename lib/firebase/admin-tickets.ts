"use client";

import { collection, getDocs, type Firestore } from "firebase/firestore";
import { getFirebaseClients } from "@/lib/firebase/client";

export type SupportTicket = {
  id: string;
  uid: string;
  userLabel: string;
  subject: string;
  priority: string;
  status: string;
  message: string;
  lastMessage?: string;
  lastAuthor?: string;
  createdAt: unknown;
  updatedAt: unknown;
};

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
 * Collects every support ticket across all users. Tickets live in per-user
 * subcollections, so the admin console fans out over the `users` index rather
 * than relying on a collection-group index.
 */
export async function loadSupportTickets(): Promise<SupportTicket[]> {
  const { db } = getFirebaseClients();
  const users = await loadUserIndex(db);
  const results: SupportTicket[] = [];

  await Promise.all(
    users.map(async (user) => {
      try {
        const snap = await getDocs(collection(db, "users", user.uid, "tickets"));
        snap.docs.forEach((d) => {
          const data = d.data() as Record<string, unknown>;
          results.push({
            id: d.id,
            uid: user.uid,
            userLabel: user.label,
            subject: String(data.subject ?? "Support ticket"),
            priority: String(data.priority ?? "Normal"),
            status: String(data.status ?? "pending"),
            message: String(data.message ?? ""),
            lastMessage:
              typeof data.lastMessage === "string" ? data.lastMessage : undefined,
            lastAuthor:
              typeof data.lastAuthor === "string" ? data.lastAuthor : undefined,
            createdAt: data.createdAt,
            updatedAt: data.updatedAt ?? data.createdAt,
          });
        });
      } catch {
        // Users without tickets simply contribute nothing.
      }
    }),
  );

  return results.sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
}

/**
 * Sends an administrator reply. The message is appended server-side so the
 * conversation thread stays immutable from the client.
 */
export async function replyToTicket(
  ticket: Pick<SupportTicket, "uid" | "id">,
  message: string,
): Promise<void> {
  const { auth } = getFirebaseClients();
  const user = auth.currentUser;

  if (!user) {
    throw new Error("Authentication required.");
  }

  const token = await user.getIdToken();
  const response = await fetch("/api/admin/tickets/reply", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ uid: ticket.uid, ticketId: ticket.id, message }),
  });

  const result = (await response.json().catch(() => ({}))) as { error?: string };

  if (!response.ok) {
    throw new Error(result.error || "Failed to send the reply.");
  }
}
