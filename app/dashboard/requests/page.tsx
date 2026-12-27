"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus, UserPlus, LoaderCircle } from "lucide-react";
import { useUserCollection } from "@/lib/hooks/use-user-collection";
import { RecordStatusBadge, formatRecordDate } from "@/components/dashboard/record-status";
import { RecordTable, RecordTableMessage } from "@/components/dashboard/record-table";
import { postWalletAction } from "@/lib/firebase/wallet-api";

type RequestRecord = {
  id: string;
  direction?: string;
  incoming?: boolean;
  type?: string;
  requesterId?: string;
  requesterEmail?: string;
  sourceId?: string;
  counterparty?: string;
  email?: string;
  recipient?: string;
  symbol?: string;
  asset?: string;
  amount?: string | number;
  usdAmount?: number;
  status?: string;
  createdAt?: unknown;
};

export default function AllRequestsPage() {
  const { records, loading, error } = useUserCollection<RequestRecord>("requests");
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function handleRespond(id: string, action: "approve" | "reject") {
    if (respondingId) return;

    setActionError(null);
    setRespondingId(id);

    try {
      await postWalletAction("/api/wallet/request/respond", { id, action });
    } catch (caught) {
      setActionError(
        caught instanceof Error
          ? caught.message
          : "Could not save your response. Please try again.",
      );
    } finally {
      setRespondingId(null);
    }
  }

  return (
    <div className="mx-auto max-w-[1180px]">
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-[20px] font-bold text-slate-900">Payment Requests</h2>
          <p className="mt-0.5 text-[12.5px] text-slate-500">
            Track all pending and completed incoming/outgoing money requests.
          </p>
        </div>
        <Link
          href="/dashboard/request/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2.5 text-[12.5px] font-bold text-white transition hover:bg-indigo-700"
        >
          <Plus size={15} /> New Request
        </Link>
      </div>

      {actionError && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[12.5px] font-medium text-rose-700">
          {actionError}
        </div>
      )}

      <div className="dash-card mt-5 p-6">
        {loading ? (
          <RecordTableMessage>Loading your requests…</RecordTableMessage>
        ) : error ? (
          <RecordTableMessage tone="error">{error}</RecordTableMessage>
        ) : records.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-14 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
              <UserPlus size={26} className="text-slate-400" />
            </div>
            <p className="mt-4 text-[15px] font-bold text-slate-700">No Payment Requests</p>
            <p className="mt-1.5 max-w-[340px] text-[12.5px] text-slate-500">
              You have no active payment requests. Request funds from any email or contact.
            </p>
            <Link
              href="/dashboard/request/new"
              className="dash-submit mt-5 inline-flex items-center gap-1.5 rounded-lg px-5 py-2.5 text-[12.5px] font-bold text-white"
            >
              Create Request
            </Link>
          </div>
        ) : (
          <RecordTable
            rows={records}
            columns={[
              {
                header: "Type",
                render: (row) => (
                  <span
                    className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      row.incoming === true
                        ? "bg-indigo-100 text-indigo-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {row.incoming === true ? "Received" : "Sent"}
                  </span>
                ),
              },
              {
                header: "Counterparty",
                render: (row) =>
                  row.counterparty ||
                  row.requesterEmail ||
                  row.recipient ||
                  row.email ||
                  "—",
              },
              {
                header: "Amount",
                render: (row) =>
                  row.amount !== undefined && row.amount !== null
                    ? `${row.amount} ${row.symbol || row.asset || ""}`.trim()
                    : `$${(row.usdAmount ?? 0).toFixed(2)}`,
              },
              { header: "Date", render: (row) => formatRecordDate(row.createdAt) },
              {
                header: "Status",
                align: "right",
                render: (row) =>
                  row.incoming === true && (row.status ?? "pending") === "pending" ? (
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleRespond(row.id, "approve")}
                        disabled={respondingId === row.id}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11.5px] font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {respondingId === row.id ? (
                          <LoaderCircle size={13} className="animate-spin" />
                        ) : null}
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRespond(row.id, "reject")}
                        disabled={respondingId === row.id}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11.5px] font-bold text-rose-600 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Reject
                      </button>
                    </div>
                  ) : (
                    <RecordStatusBadge status={row.status} />
                  ),
              },
            ]}
          />
        )}
      </div>

      <footer className="mt-10 pb-4 text-center text-[11.5px] text-slate-400">
        © 2026 Qfstier-4bwallet. All rights reserved.
      </footer>
    </div>
  );
}
