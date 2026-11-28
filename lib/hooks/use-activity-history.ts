"use client";

import { useEffect, useState } from "react";
import {
  collection,
  onSnapshot,
  orderBy,
  query,
  type Unsubscribe,
} from "firebase/firestore";
import { getFirebaseClients } from "@/lib/firebase/client";
import { useAuth } from "@/lib/hooks/use-auth";

export type ActivityFlow = {
  key: string;
  label: string;
};

export type ActivityEntry = {
  id: string;
  flow: string;
  flowLabel: string;
  status?: string;
  createdAt?: unknown;
  data: Record<string, unknown>;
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

/**
 * Streams several per-user subcollections and merges them into a single
 * newest-first activity feed. Each flow keeps its own snapshot listener so a
 * failure in one stream never blanks the whole history.
 */
export function useActivityHistory(flows: ActivityFlow[]) {
  const auth = useAuth();
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (auth.status === "loading") return;

    if (auth.status === "error") {
      setError(auth.message);
      setLoading(false);
      return;
    }

    if (auth.status === "signed-out") {
      setEntries([]);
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

    const byFlow = new Map<string, ActivityEntry[]>();
    const pending = new Set(flows.map((flow) => flow.key));

    const publish = () => {
      setEntries(
        Array.from(byFlow.values())
          .flat()
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)),
      );
    };

    const unsubscribes: Unsubscribe[] = flows.map((flow) =>
      onSnapshot(
        query(
          collection(db, "users", auth.user.uid, flow.key),
          orderBy("createdAt", "desc"),
        ),
        (snapshot) => {
          byFlow.set(
            flow.key,
            snapshot.docs.map((doc) => ({
              id: `${flow.key}:${doc.id}`,
              flow: flow.key,
              flowLabel: flow.label,
              status: (doc.data() as { status?: string }).status,
              createdAt: (doc.data() as { createdAt?: unknown }).createdAt,
              data: doc.data() as Record<string, unknown>,
            })),
          );
          setError(null);
          pending.delete(flow.key);
          if (pending.size === 0) setLoading(false);
          publish();
        },
        (caught) => {
          pending.delete(flow.key);
          setError(caught.message);
          if (pending.size === 0) setLoading(false);
        },
      ),
    );

    return () => {
      unsubscribes.forEach((unsubscribe) => unsubscribe());
    };
  }, [auth, flows]);

  return { entries, loading, error };
}
