"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  MessageSquareMore,
  RefreshCw,
  LoaderCircle,
  AlertCircle,
  Send,
  LifeBuoy,
} from "lucide-react";
import {
  loadSupportTickets,
  replyToTicket,
  type SupportTicket,
} from "@/lib/firebase/admin-tickets";
import { useTicketMessages } from "@/lib/hooks/use-ticket-messages";
import { RecordStatusBadge, formatRecordDate } from "@/components/dashboard/record-status";

const PRIORITY_STYLES: Record<string, string> = {
  low: "bg-slate-100 text-slate-600",
  normal: "bg-blue-50 text-blue-600",
  high: "bg-amber-100 text-amber-700",
  urgent: "bg-rose-100 text-rose-700",
};

function PriorityBadge({ priority }: { priority: string }) {
  const key = (priority || "Normal").toLowerCase();
  const style = PRIORITY_STYLES[key] ?? PRIORITY_STYLES.normal;
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-bold ${style}`}>
      {priority || "Normal"}
    </span>
  );
}

type Filter = "pending" | "processing" | "all";

export default function AdminTicketsPage() {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("pending");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [replyError, setReplyError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setTickets(await loadSupportTickets());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Failed to load tickets.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(
    () =>
      tickets.filter((ticket) => {
        if (filter === "all") return true;
        if (filter === "pending") return ticket.status === "pending";
        return ticket.status === "processing";
      }),
    [tickets, filter],
  );

  const selected = useMemo(
    () => tickets.find((ticket) => `${ticket.uid}-${ticket.id}` === selectedKey) ?? null,
    [tickets, selectedKey],
  );

  const { messages, loading: threadLoading } = useTicketMessages(
    selected?.uid ?? null,
    selected?.id ?? null,
  );

  const thread = useMemo(() => {
    if (!selected) return [];
    return [
      {
        id: "__initial__",
        author: "user",
        authorName: "",
        body: selected.message,
        createdAt: selected.createdAt,
      },
      ...messages.map((message) => ({
        id: message.id,
        author: message.author ?? "user",
        authorName: message.authorName ?? "",
        body: message.body ?? "",
        createdAt: message.createdAt,
      })),
    ];
  }, [selected, messages]);

  const pendingCount = tickets.filter((ticket) => ticket.status === "pending").length;

  function showToast(message: string) {
    setToast(message);
    setTimeout(() => setToast(null), 3000);
  }

  async function handleReply() {
    if (!selected || sending) return;
    const message = reply.trim();
    if (!message) {
      setReplyError("Enter a message to send.");
      return;
    }
    setReplyError(null);
    setSending(true);
    try {
      await replyToTicket(selected, message);
      setReply("");
      setTickets((prev) =>
        prev.map((ticket) =>
          ticket.id === selected.id && ticket.uid === selected.uid
            ? { ...ticket, status: "processing", lastMessage: message.slice(0, 160), lastAuthor: "admin" }
            : ticket,
        ),
      );
      showToast(`Reply sent to ${selected.userLabel}.`);
    } catch (caught) {
      setReplyError(caught instanceof Error ? caught.message : "Failed to send the reply.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-sky-50 text-sky-600">
            <LifeBuoy size={20} />
          </span>
          <div>
            <h2 className="text-[18px] font-bold text-slate-900">Support Tickets</h2>
            <p className="text-[12px] text-slate-500">
              {pendingCount} awaiting a first response across all members
            </p>
          </div>
        </div>
        <button
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-[12px] font-semibold text-slate-600 transition hover:bg-slate-50"
        >
          <RefreshCw size={13} /> Refresh
        </button>
      </div>

      {/* Status filter */}
      <div className="flex flex-wrap gap-2">
        {(["pending", "processing", "all"] as const).map((key) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            aria-pressed={filter === key}
            className={`rounded-full px-3 py-1.5 text-[11px] font-bold capitalize transition ${
              filter === key
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-500 hover:bg-slate-200"
            }`}
          >
            {key}
          </button>
        ))}
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3">
          <AlertCircle size={16} className="mt-0.5 shrink-0 text-rose-500" />
          <p className="text-[12.5px] text-rose-700">{error}</p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,380px)_1fr]">
        {/* Ticket list */}
        <div className="dash-card overflow-hidden">
          <div className="max-h-[640px] overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center gap-2 px-5 py-10 text-sm text-slate-500">
                <LoaderCircle size={16} className="animate-spin" /> Loading tickets…
              </div>
            ) : visible.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                  <MessageSquareMore size={26} className="text-slate-400" />
                </div>
                <p className="mt-4 text-[15px] font-bold text-slate-700">No tickets</p>
                <p className="mt-1.5 text-[12.5px] text-slate-500">
                  Nothing matches this filter.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[#f1f3f8]">
                {visible.map((ticket) => {
                  const key = `${ticket.uid}-${ticket.id}`;
                  const active = key === selectedKey;
                  return (
                    <li key={key}>
                      <button
                        onClick={() => {
                          setSelectedKey(key);
                          setReply("");
                          setReplyError(null);
                        }}
                        className={`flex w-full flex-col gap-1.5 px-5 py-3.5 text-left transition ${
                          active ? "bg-sky-50/70" : "hover:bg-slate-50/50"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate text-[13px] font-semibold text-slate-800">
                            {ticket.subject}
                          </p>
                          <RecordStatusBadge status={ticket.status} />
                        </div>
                        <p className="truncate text-[11.5px] text-slate-500">
                          {ticket.userLabel}
                        </p>
                        <div className="flex items-center justify-between gap-2">
                          <PriorityBadge priority={ticket.priority} />
                          <span className="text-[10.5px] text-slate-400">
                            {formatRecordDate(ticket.updatedAt)}
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Conversation */}
        <div className="dash-card flex min-h-[420px] flex-col p-0">
          {!selected ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                <LifeBuoy size={26} className="text-slate-400" />
              </div>
              <p className="mt-4 text-[15px] font-bold text-slate-700">Select a ticket</p>
              <p className="mt-1.5 text-[12.5px] text-slate-500">
                Choose a ticket from the list to read the conversation and reply.
              </p>
            </div>
          ) : (
            <>
              {/* Ticket header */}
              <div className="border-b border-[#eef0f6] px-5 py-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[15px] font-bold text-slate-900">{selected.subject}</h3>
                  <RecordStatusBadge status={selected.status} />
                  <PriorityBadge priority={selected.priority} />
                </div>
                <p className="mt-1 text-[11.5px] text-slate-500">
                  {selected.userLabel} · {selected.uid.slice(0, 10)}… · opened{" "}
                  {formatRecordDate(selected.createdAt)}
                </p>
              </div>

              {/* Thread */}
              <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
                {threadLoading && thread.length <= 1 ? (
                  <div className="flex items-center justify-center gap-2 py-6 text-sm text-slate-500">
                    <LoaderCircle size={16} className="animate-spin" /> Loading conversation…
                  </div>
                ) : (
                  thread.map((item) => {
                    const isAdmin = item.author === "admin";
                    return (
                      <div
                        key={item.id}
                        className={`flex ${isAdmin ? "justify-end" : "justify-start"}`}
                      >
                        <div className="max-w-[80%]">
                          <p
                            className={`mb-1 text-[10.5px] font-semibold text-slate-400 ${
                              isAdmin ? "text-right" : ""
                            }`}
                          >
                            {isAdmin ? "Support team" : selected.userLabel} ·{" "}
                            {formatRecordDate(item.createdAt)}
                          </p>
                          <div
                            className={`whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-[12.5px] leading-relaxed ${
                              isAdmin
                                ? "bg-blue-600 text-white"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {item.body || "—"}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Reply composer */}
              <div className="border-t border-[#eef0f6] px-5 py-4">
                {replyError && (
                  <div className="mb-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5">
                    <AlertCircle size={15} className="mt-0.5 shrink-0 text-rose-500" />
                    <p className="text-[12px] font-medium text-rose-700">{replyError}</p>
                  </div>
                )}
                <div className="flex items-end gap-2">
                  <textarea
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder="Write a reply to the member…"
                    rows={3}
                    className="dash-input w-full resize-y px-3.5 py-2.5 text-[13px]"
                  />
                  <button
                    type="button"
                    onClick={handleReply}
                    disabled={sending}
                    className="inline-flex h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 text-[13px] font-bold text-white shadow-lg shadow-blue-500/25 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {sending ? (
                      <LoaderCircle size={15} className="animate-spin" />
                    ) : (
                      <Send size={15} />
                    )}
                    Send
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {toast && (
        <div className="fixed bottom-6 right-6 z-50 rounded-xl bg-slate-900 px-5 py-3 text-[13px] font-semibold text-white shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
