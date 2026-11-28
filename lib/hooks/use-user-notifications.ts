"use client";

import { useEffect, useMemo, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { getFirebaseClients } from "@/lib/firebase/client";
import { useAuth } from "@/lib/hooks/use-auth";

export type UserNotification = {
  id: string;
  type?: string;
  title?: string;
  message?: string;
  read?: boolean;
  metadata?: Record<string, unknown>;
  createdAt?: unknown;
};

/** Normalises the many shapes a Firestore timestamp can take into epoch ms. */
export function toMillis(value: unknown): number {
  if (!value) return 0;

  if (typeof value === "object") {
    const candidate = value as {
      toMillis?: () => number;
      toDate?: () => Date;
      seconds?: number;
    };

    if (typeof candidate.toMillis === "function") {
      try {
        return candidate.toMillis();
      } catch {
        return 0;
      }
    }

    if (typeof candidate.toDate === "function") {
      try {
        return candidate.toDate().getTime();
      } catch {
        return 0;
      }
    }

    if (typeof candidate.seconds === "number") {
      return candidate.seconds * 1000;
    }
  }

  if (value instanceof Date) return value.getTime();

  if (typeof value === "number") return value;

  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }

  return 0;
}

/** Human-friendly "time ago" label for a notification timestamp. */
export function formatNotificationTime(value: unknown): string {
  const ms = toMillis(value);
  if (!ms) return "";

  const minutes = Math.floor((Date.now() - ms) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;

  return new Date(ms).toLocaleDateString();
}

/**
 * Streams the signed-in user's notifications from the top-level
 * `userNotifications` collection (owned by the trusted server APIs) so the
 * dashboard bell updates in real time.
 */
export function useUserNotifications() {
  const auth = useAuth();
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (auth.status === "loading") return;

    if (auth.status === "error") {
      setError(auth.message);
      setLoading(false);
      return;
    }

    if (auth.status !== "signed-in") {
      setNotifications([]);
      setError(null);
      setLoading(false);
      return;
    }

    let db;
    try {
      db = getFirebaseClients().db;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Firebase is not configured.");
      setLoading(false);
      return;
    }

    const notificationsQuery = query(
      collection(db, "userNotifications"),
      where("userId", "==", auth.user.uid),
    );

    const unsubscribe = onSnapshot(
      notificationsQuery,
      (snapshot) => {
        const list = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        })) as UserNotification[];

        list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));

        setNotifications(list);
        setError(null);
        setLoading(false);
      },
      (caught) => {
        setError(caught.message);
        setLoading(false);
      },
    );

    return () => unsubscribe();
  }, [auth]);

  const unreadCount = useMemo(
    () => notifications.filter((notification) => notification.read !== true).length,
    [notifications],
  );

  return { notifications, unreadCount, loading, error };
}
