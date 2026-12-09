"use client";

import { useState } from "react";
import {
  MessageSquareMore,
  ChevronDown,
  ChevronLeft,
  CheckCircle2,
  AlertCircle,
  LoaderCircle,
  Send,
} from "lucide-react";
import { useUserCollection } from "@/lib/hooks/use-user-collection";
import { useTicketMessages } from "@/lib/hooks/use-ticket-messages";
import { useAuth } from "@/lib/hooks/use-auth";
import { RecordStatusBadge, formatRecordDate } from "@/components/dashboard/record-status";
import { postWalletAction } from "@/lib/firebase/wallet-api";

type TicketRecord = {
  id: string;
  subject?: string;
  priority?: string;
  message?: string;
  status?: string;
  createdAt?: unknown;
};

export default function TicketsPage() {
  const auth = useAuth();
  const uid = auth.status === "signed-in" ? auth.user.uid : null;

  const [subject, setSubject] = useState("");
  const [priority, setPriority] = useState("Normal");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [replyError, setReplyError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const { records, loading } = useUserCollection<TicketRecord>("tickets");
  const { messages, loading: threadLoading } = useTicketMessages(uid, selectedId);

  const selected = records.find((ticket) => ticket.id === selectedId) ?? null;

  async function handleSubmit() {
    if (submitting) return;
    setSuccess(false);
    if (!subject.trim()) {
      setError("Please enter a subject for your support ticket.");
      return;
    }
    if (!message.trim()) {
      setError("Please describe your issue in the message field.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await postWalletAction("/api/wallet/ticket", {
        subject: subject.trim(),
        priority,
        message: message.trim(),
      });
      setSuccess(true);
      setSubject("");
      setMessage("");
      setPriority("Normal");
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not submit your ticket. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReply() {
    if (!selected || sending) return;
    const body = reply.trim();
    if (!body) {
      setReplyError("Enter a message to send.");
      return;
    }
    setReplyError(null);
    setSending(true);
    try {
      await postWalletAction("/api/wallet/ticket/reply", {
        ticketId: selected.id,
        message: body,
      });
      setReply("");
    } catch (caught) {
      setReplyError(
        caught instanceof Error ? caught.message : "Could not send your reply. Please try again.",
      );
    } finally {
      setSending(false);
    }
  }

  const thread = selected
    ? [
        {
          id: "__initial__",
          author: "user",
          body: selected.message ?? "",
          createdAt: selected.createdAt,
        },
        ...messages.map((item) => ({
          id: item.id,
          author: item.author ?? "user",
          body: item.body ?? "",
          createdAt: item.createdAt,
        })),
      ]
    : [];

  return (
    <div className="mx-auto max-w-[1180px]">
      <div>
        <h2 className="text-[26px] font-bold tracking-tight text-slate-900">
          Support Center
        </h2>
        <p className="mt-1 text-[13.5px] text-slate-500">
          Get help with your account and investments
        </p>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-[420px_1fr]">
        {/* Create New Ticket */}
        <div className="dash-card p-6">
          <h3 className="text-[18px] font-bold text-slate-900">Create New Ticket</h3>

          <div className="mt-5 space-y-4">
            <div>
              <label className="mb-2 block text-[12px] font-semibold text-slate-700">
                Subject
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder=""
                className="dash-input w-full py-2.5 px-3.5 text-[13.5px]"
              />
            </div>

            <div>
              <label className="mb-2 block text-[12px] font-semibold text-slate-700">
                Priority
              </label>
              <div className="relative">
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="dash-input w-full appearance-none py-2.5 pl-3.5 pr-10 text-[13.5px] font-medium text-slate-800"
                >
                  <option>Low</option>
                  <option>Normal</option>
                  <option>High</option>
                  <option>Urgent</option>
                </select>
                <ChevronDown
                  size={16}
                  className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-[12px] font-semibold text-slate-700">
                Message
              </label>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe your issue in detail..."
                rows={8}
                className="dash-input w-full resize-y px-3.5 py-2.5 text-[13.5px]"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-[14px] font-bold text-white shadow-lg shadow-blue-500/25 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <>
                <LoaderCircle size={16} className="animate-spin" /> Submitting…
              </>
            ) : (
              "Submit Ticket"
            )}
          </button>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3">
              <AlertCircle size={16} className="mt-0.5 shrink-0 text-rose-500" />
              <p className="text-[12.5px] font-medium text-rose-700">{error}</p>
            </div>
          )}
          {success && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" />
              <p className="text-[12.5px] font-medium text-emerald-700">
                Your support ticket has been submitted. Our team will respond shortly.
              </p>
            </div>
          )}
        </div>

        {/* Your Support Tickets */}
        <div className="dash-card p-6">
          {selected ? (
            <div className="flex flex-col">
              <button
                type="button"
                onClick={() => {
                  setSelectedId(null);
                  setReply("");
                  setReplyError(null);
                }}
                className="mb-4 inline-flex w-fit items-center gap-1.5 text-[12px] font-semibold text-slate-500 transition hover:text-slate-800"
              >
                <ChevronLeft size={15} /> All tickets
              </button>

              <div className="flex flex-wrap items-center gap-2 border-b border-[#eef0f6] pb-4">
                <h3 className="text-[16px] font-bold text-slate-900">
                  {selected.subject || "Support ticket"}
                </h3>
                <RecordStatusBadge status={selected.status} />
                {selected.priority && (
                  <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-bold text-slate-600">
                    {selected.priority}
                  </span>
                )}
              </div>

              {/* Conversation history */}
              <div className="mt-5 space-y-4">
                {threadLoading && thread.length <= 1 ? (
                  <p className="py-6 text-center text-[12.5px] text-slate-500">
                    Loading conversation…
                  </p>
                ) : (
                  thread.map((item) => {
                    const isAdmin = item.author === "admin";
                    return (
                      <div
                        key={item.id}
                        className={`flex ${isAdmin ? "justify-start" : "justify-end"}`}
                      >
                        <div className="max-w-[85%]">
                          <p
                            className={`mb-1 text-[10.5px] font-semibold text-slate-400 ${
                              isAdmin ? "" : "text-right"
                            }`}
                          >
                            {isAdmin ? "Support team" : "You"} ·{" "}
                            {formatRecordDate(item.createdAt)}
                          </p>
                          <div
                            className={`whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-[12.5px] leading-relaxed ${
                              isAdmin
                                ? "bg-slate-100 text-slate-700"
                                : "bg-blue-600 text-white"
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
              <div className="mt-5 border-t border-[#eef0f6] pt-4">
                {replyError && (
                  <div className="mb-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5">
                    <AlertCircle size={15} className="mt-0.5 shrink-0 text-rose-500" />
                    <p className="text-[12px] font-medium text-rose-700">{replyError}</p>
                  </div>
                )}
                <textarea
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="Write a reply…"
                  rows={3}
                  className="dash-input w-full resize-y px-3.5 py-2.5 text-[13px]"
                />
                <button
                  type="button"
                  onClick={handleReply}
                  disabled={sending}
                  className="mt-3 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-[13px] font-bold text-white shadow-lg shadow-blue-500/25 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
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
          ) : (
            <>
              <h3 className="text-[18px] font-bold text-slate-900">Your Support Tickets</h3>

              {loading ? (
                <p className="mt-6 text-center text-[12.5px] text-slate-500">
                  Loading your tickets…
                </p>
              ) : records.length === 0 ? (
                <div className="mt-6 flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-16 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                    <MessageSquareMore size={26} className="text-slate-400" />
                  </div>
                  <p className="mt-4 text-[15px] font-bold text-slate-700">No support tickets</p>
                  <p className="mt-1.5 max-w-[360px] text-[12.5px] text-slate-500">
                    You haven&apos;t created any support tickets yet.
                  </p>
                </div>
              ) : (
                <div className="mt-6 divide-y divide-slate-100">
                  {records.map((ticket) => (
                    <button
                      key={ticket.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(ticket.id);
                        setReply("");
                        setReplyError(null);
                      }}
                      className="flex w-full items-start justify-between gap-3 py-4 text-left transition hover:bg-slate-50/60"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-semibold text-slate-800">
                          {ticket.subject || "Support ticket"}
                        </p>
                        <p className="mt-0.5 text-[11.5px] text-slate-400">
                          {ticket.priority ? `${ticket.priority} · ` : ""}
                          {formatRecordDate(ticket.createdAt)}
                        </p>
                        {ticket.message && (
                          <p className="mt-1 line-clamp-2 text-[12px] text-slate-500">
                            {ticket.message}
                          </p>
                        )}
                      </div>
                      <RecordStatusBadge status={ticket.status} />
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
