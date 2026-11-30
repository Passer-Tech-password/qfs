"use client";

import Link from "next/link";
import { Boxes, ArrowUpRight, ListChecks } from "lucide-react";
import {
  useActivityHistory,
  type ActivityEntry,
  type ActivityFlow,
} from "@/lib/hooks/use-activity-history";
import { formatRecordDate } from "@/components/dashboard/record-status";

export function RunningInvestments() {
  return (
    <div className="dash-card flex flex-col p-6">
      <div className="flex items-center justify-between">
        <h3 className="text-[17px] font-bold text-slate-900">Running Investments</h3>
        <Link href="/dashboard/fixed-deposits" className="text-[13px] font-semibold text-indigo-600 hover:text-indigo-700">View All</Link>
      </div>

      <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-10 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
          <Boxes size={26} className="text-slate-400" />
        </div>
        <p className="mt-4 text-[14px] font-bold text-slate-700">No active investments found</p>
        <p className="mt-1 max-w-[280px] text-[12px] text-slate-500">
          Start a new Fixed Deposit to begin earning daily returns.
        </p>
        <Link
          href="/dashboard/fixed-deposit/new"
          className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-5 py-2.5 text-[12.5px] font-bold text-white transition hover:bg-indigo-700"
        >
          Start Investing
        </Link>
      </div>
    </div>
  );
}

const RECENT_FLOWS: ActivityFlow[] = [
  { key: "transactions", label: "Transaction" },
  { key: "deposits", label: "Deposit" },
];

function str(value: unknown): string {
  if (value === undefined || value === null) return "";
  return typeof value === "string" ? value : String(value);
}

type RecentRow = {
  id: string;
  title: string;
  amount: string;
  symbol: string;
  isDebit: boolean;
};

function toRecentRow(entry: ActivityEntry): RecentRow {
  const data = entry.data;

  if (entry.flow === "deposits") {
    const symbol = str(data.symbol || data.asset);
    return {
      id: entry.id,
      title: symbol ? `Deposit · ${symbol}` : "Deposit",
      amount: str(data.cryptoAmount ?? data.amount),
      symbol,
      isDebit: false,
    };
  }

  return {
    id: entry.id,
    title: str(data.description || data.type) || "Transaction",
    amount: str(data.amount),
    symbol: str(data.symbol || data.asset),
    isDebit: data.direction === "debit",
  };
}

export function RecentTransactions() {
  const { entries, loading } = useActivityHistory(RECENT_FLOWS);
  const recent = entries.slice(0, 5);

  return (
    <div className="dash-card p-6">
      <div className="flex items-center justify-between">
        <h3 className="text-[17px] font-bold text-slate-900">Recent Transactions</h3>
        <Link href="/dashboard/history" className="inline-flex items-center gap-1 text-[13px] font-semibold text-indigo-600 hover:text-indigo-700">
          Full History <ArrowUpRight size={14} />
        </Link>
      </div>

      {loading ? (
        <div className="mt-5 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-12 text-center">
          <p className="text-[13px] text-slate-400">Loading your transactions…</p>
        </div>
      ) : recent.length === 0 ? (
        <div className="mt-5 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-12 text-center">
          <ListChecks size={28} className="text-slate-300" />
          <p className="mt-3 text-[13px] text-slate-400">No recent transactions to display.</p>
        </div>
      ) : (
        <div className="mt-5 divide-y divide-slate-100">
          {recent.map((entry) => {
            const row = toRecentRow(entry);

            return (
              <div key={row.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold text-slate-800">
                    {row.title}
                  </p>
                  <p className="text-[11.5px] text-slate-400">
                    {formatRecordDate(entry.createdAt)}
                  </p>
                </div>

                <span
                  className={`shrink-0 text-[13px] font-bold ${
                    row.isDebit ? "text-rose-600" : "text-emerald-600"
                  }`}
                >
                  {row.isDebit ? "−" : "+"}
                  {row.amount} {row.symbol}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
