"use client";

import { useCallback, useEffect, useState } from "react";
import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
} from "firebase/firestore";
import { ScrollText, RefreshCw, MinusCircle, PlusCircle } from "lucide-react";
import { getFirebaseClients } from "@/lib/firebase/client";

type AuditLog = {
  id: string;
  action?: string;
  adminUid?: string;
  adminEmail?: string;
  targetUserId?: string;
  currency?: string;
  amount?: string;
  note?: string;
  reason?: string;
  reasonDetail?: string;
  reassignedTo?: string | null;
  transactionId?: string;
  createdAt?: { seconds?: number } | null;
};

const ACTION_META: Record<string, { label: string; className: string; icon: typeof ScrollText }> = {
  admin_wallet_funding: {
    label: "Wallet Funding",
    className: "bg-emerald-50 text-emerald-600",
    icon: PlusCircle,
  },
  admin_wallet_debit: {
    label: "Wallet Debit",
    className: "bg-rose-50 text-rose-600",
    icon: MinusCircle,
  },
};

const FILTERS = [
  { key: "all", label: "All" },
  { key: "admin_wallet_debit", label: "Debits" },
  { key: "admin_wallet_funding", label: "Funding" },
] as const;

type FilterKey = (typeof FILTERS)[number]["key"];

function actionMeta(action?: string) {
  return (
    ACTION_META[action ?? ""] ?? {
      label: action ?? "Audit entry",
      className: "bg-slate-100 text-slate-600",
      icon: ScrollText,
    }
  );
}

export default function AdminAuditPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterKey>("all");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { db } = getFirebaseClients();
      const snapshot = await getDocs(
        query(
          collection(db, "adminAuditLogs"),
          orderBy("createdAt", "desc"),
          limit(100),
        ),
      );
      setLogs(snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as AuditLog));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Failed to load audit logs.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visible = logs.filter((log) => filter === "all" || log.action === filter);
  const debitCount = logs.filter((log) => log.action === "admin_wallet_debit").length;
  const fundingCount = logs.filter((log) => log.action === "admin_wallet_funding").length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-slate-600">
            <ScrollText size={20} />
          </span>
          <div>
            <h2 className="text-[18px] font-bold text-slate-900">Wallet Audit Trail</h2>
            <p className="text-[12px] text-slate-500">
              Administrative funding and debit actions across all members.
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

      {/* Summary */}
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Audit Entries", value: logs.length, color: "text-slate-900" },
          { label: "Debits", value: debitCount, color: "text-rose-600" },
          { label: "Funding", value: fundingCount, color: "text-emerald-600" },
        ].map((item) => (
          <div key={item.label} className="dash-card p-4">
            <p className={`text-[24px] font-black ${item.color}`}>{item.value}</p>
            <p className="text-[12px] font-semibold text-slate-500">{item.label}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <button
            key={item.key}
            onClick={() => setFilter(item.key)}
            className={`rounded-lg px-4 py-2 text-[12px] font-bold transition ${
              filter === item.key
                ? "bg-indigo-600 text-white"
                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="dash-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left">
            <thead className="border-b border-[#eef0f6] bg-slate-50/60">
              <tr>
                {["Action", "Administrator", "Target user", "Details", "Date"].map((header) => (
                  <th
                    key={header}
                    className="px-5 py-3 text-[11px] font-bold uppercase tracking-wide text-slate-500"
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f3f8]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-500">
                    Loading audit logs…
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-rose-600">
                    {error}
                  </td>
                </tr>
              ) : visible.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-500">
                    No audit entries found.
                  </td>
                </tr>
              ) : (
                visible.map((log) => {
                  const meta = actionMeta(log.action);
                  const Icon = meta.icon;

                  return (
                    <tr key={log.id} className="transition hover:bg-slate-50/40">
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold ${meta.className}`}
                        >
                          <Icon size={11} /> {meta.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-[12px] text-slate-600">
                        {log.adminEmail || log.adminUid || "—"}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="break-all text-[11px] text-slate-500">
                          {log.targetUserId || "—"}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-[12px] text-slate-700">
                        <span className="font-semibold">
                          {log.amount ? `${log.amount} ${log.currency ?? ""}`.trim() : "—"}
                        </span>
                        {log.reasonDetail || log.note ? (
                          <span className="mt-0.5 block text-[11px] text-slate-400">
                            {log.reasonDetail || log.note}
                          </span>
                        ) : null}
                        {log.reassignedTo ? (
                          <span className="mt-0.5 block break-all text-[11px] text-slate-400">
                            Reassigned → {log.reassignedTo}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-5 py-3.5 text-[11px] text-slate-500">
                        {log.createdAt?.seconds
                          ? new Date(log.createdAt.seconds * 1000).toLocaleString()
                          : "—"}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
