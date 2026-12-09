"use client";

import { useEffect, useState } from "react";
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { getFirebaseClients } from "@/lib/firebase/client";

export type TicketMessage = {
  id: string;
  author?: string;
  authorName?: string;
  body?: string;
  createdAt?: unknown;
};

/**
 * Streams the conversation for a single support ticket in ascending order.
 * Works for the ticket owner and for administrators, who may read any user's
 * thread per the security rules.
 */
export function useTicketMessages(uid: string | null, ticketId: string | null) {
  const [messages, setMessages] = useState<TicketMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!uid || !ticketId) {
      setMessages([]);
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

    setLoading(true);

    const messagesQuery = query(
      collection(db, "users", uid, "tickets", ticketId, "messages"),
      orderBy("createdAt", "asc"),
    );

    const unsubscribe = onSnapshot(
      messagesQuery,
      (snapshot) => {
        setMessages(snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })));
        setError(null);
        setLoading(false);
      },
      (caught) => {
        setError(caught.message);
        setLoading(false);
      },
    );

    return () => unsubscribe();
  }, [uid, ticketId]);

  return { messages, loading, error };
}
