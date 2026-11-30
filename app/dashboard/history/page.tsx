"use client";

import { Clock } from "lucide-react";
import {
  useActivityHistory,
  type ActivityEntry,
  type ActivityFlow,
} from "@/lib/hooks/use-activity-history";
import { RecordStatusBadge, formatRecordDate } from "@/components/dashboard/record-status";
import { RecordTable, RecordTableMessage } from "@/components/dashboard/record-table";

const HISTORY_FLOWS: ActivityFlow[] = [
  { key: "deposits", label: "Deposit" },
];

function text(value: unknown): string {
  if (value === undefined || value === null) return "";
  return typeof value === "string" ? value : String(value);
}

type Summary = {
  title: string;
  amount: string;
  direction: "in" | "out" | "neutral";
  detail?: string;
  usd?: string;
};

function summarise(entry: ActivityEntry): Summary {
  const d = entry.data;

  switch (entry.flow) {
    case "transactions":
      return {
        title: text(d.description || d.type) || "Transaction",
        amount: `${text(d.amount)} ${text(d.symbol || d.asset)}`.trim(),
        direction: d.direction === "debit" ? "out" : "in",
      };
    case "transfers": {
      const inbound = d.direction === "in";
      return {
        title: inbound ? "Transfer received" : "Transfer sent",
        amount: `${text(d.amount ?? d.coinAmount)} ${text(d.symbol || d.asset)}`.trim(),
        direction: inbound ? "in" : "out",
      };
    }
    case "deposits": {
      const symbol = text(d.asset || d.symbol);
      const network = text(d.network);
      const usd = Number(d.usdAmount);

      return {
        title: symbol || "Deposit",
        amount: `${text(d.cryptoAmount ?? d.amount)} ${symbol}`.trim(),
        direction: "in",
        detail: network || undefined,
        usd: Number.isFinite(usd) && usd > 0 ? `$${usd.toFixed(2)}` : undefined,
      };
    }
    case "payouts":
      return {
        title: "Payout request",
        amount: `${text(d.amount)} ${text(d.asset || d.symbol)}`.trim(),
        direction: "out",
      };
    case "swaps":
      return {
        title: `Swap ${text(d.paySymbol)} → ${text(d.receiveSymbol)}`,
        amount: `${text(d.payAmount)} ${text(d.paySymbol)}`.trim(),
        direction: "neutral",
      };
    case "fixedDeposits":
      return {
        title: text(d.planName) || "Fixed deposit",
        amount: text(d.amount),
        direction: "neutral",
      };
    case "escrows":
      return {
        title: text(d.title) || "Escrow contract",
        amount: `${text(d.amount)} ${text(d.currencySymbol)}`.trim(),
        direction: "neutral",
      };
    case "disputes":
      return { title: text(d.subject) || "Dispute claim", amount: "", direction: "neutral" };
    case "requests":
      return {
        title: "Payment request",
        amount: `${text(d.amount)} ${text(d.symbol || d.currency)}`.trim(),
        direction: "in",
      };
    case "invoices":
      return {
        title: `Invoice · ${text(d.clientName || d.clientEmail)}`.trim(),
        amount: `${text(d.amount)} ${text(d.currency)}`.trim(),
        direction: "in",
      };
    case "bills":
      return {
        title: `Bill · ${text(d.biller)}`.trim(),
        amount: `${text(d.amount)} ${text(d.currency)}`.trim(),
        direction: "out",
      };
    case "tickets":
      return { title: text(d.subject) || "Support ticket", amount: "", direction: "neutral" };
    default:
      return { title: entry.flowLabel, amount: "", direction: "neutral" };
  }
}

export default function HistoryPage() {
  const { entries, loading, error } = useActivityHistory(HISTORY_FLOWS);

  return (
    <div className="mx-auto max-w-[1180px]">
      <div>
        <h2 className="text-[20px] font-bold text-slate-900">Transaction History</h2>
        <p className="mt-0.5 text-[12.5px] text-slate-500">
          Every transfer, deposit, swap, request, and settlement in one place.
        </p>
      </div>

      <div className="dash-card mt-5 p-6">
        {loading ? (
          <RecordTableMessage>Loading your history…</RecordTableMessage>
        ) : error ? (
          <RecordTableMessage tone="error">{error}</RecordTableMessage>
        ) : entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-14 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
              <Clock size={26} className="text-slate-400" />
            </div>
            <p className="mt-4 text-[15px] font-bold text-slate-700">No activity yet</p>
            <p className="mt-1.5 max-w-[380px] text-[12.5px] text-slate-500">
              Once you transfer, deposit, swap, or submit a request, it will appear here.
            </p>
          </div>
        ) : (
          <RecordTable
            rows={entries}
            columns={[
              {
                header: "Type",
                render: (row) => (
                  <span className="font-semibold text-slate-800">{row.flowLabel}</span>
                ),
              },
              {
                header: "Details",
                render: (row) => {
                  const summary = summarise(row);

                  return (
                    <div className="leading-tight">
                      <p className="font-semibold text-slate-800">{summary.title}</p>
                      {summary.detail ? (
                        <p className="mt-0.5 text-[11.5px] text-slate-400">{summary.detail}</p>
                      ) : null}
                    </div>
                  );
                },
              },
              {
                header: "Amount",
                render: (row) => {
                  const summary = summarise(row);

                  if (!summary.amount && !summary.usd) return "—";

                  const sign =
                    summary.direction === "out" ? "−" : summary.direction === "in" ? "+" : "";
                  const color =
                    summary.direction === "out"
                      ? "text-rose-600"
                      : summary.direction === "in"
                        ? "text-emerald-600"
                        : "text-slate-700";

                  return (
                    <div className="leading-tight">
                      {summary.amount ? (
                        <p className={`font-bold ${color}`}>
                          {sign}
                          {summary.amount}
                        </p>
                      ) : null}
                      {summary.usd ? (
                        <p className="mt-0.5 text-[11.5px] text-slate-400">{summary.usd} USD</p>
                      ) : null}
                    </div>
                  );
                },
              },
              { header: "Date", render: (row) => formatRecordDate(row.createdAt) },
              {
                header: "Status",
                align: "right",
                render: (row) => <RecordStatusBadge status={row.status} />,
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
