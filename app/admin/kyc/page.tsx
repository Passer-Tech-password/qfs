"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ShieldCheck,
  RefreshCw,
  Check,
  X,
  LoaderCircle,
  AlertCircle,
  History,
  CheckCircle2,
} from "lucide-react";
import {
  loadKycSubmissions,
  settleKycSubmission,
  syncKycStatuses,
  type KycSubmission,
} from "@/lib/firebase/admin-kyc";
import { formatRecordDate } from "@/components/dashboard/record-status";

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-100 text-amber-700",
  verified: "bg-emerald-100 text-emerald-700",
  rejected: "bg-rose-100 text-rose-700",
};

const STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  verified: "Verified",
  rejected: "Rejected",
};

const ID_TYPE_LABELS: Record<string, string> = {
  passport: "Passport",
  drivers: "Driver's License",
  national: "National ID",
  permit: "Permit",
};

function KycStatusBadge({ status }: { status?: string }) {
  const key = (status ?? "pending").toLowerCase();
  const style = STATUS_STYLES[key] ?? "bg-slate-100 text-slate-600";
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${style}`}>
      {STATUS_LABELS[key] ?? key}
    </span>
  );
}

export default function AdminKycPage() {
  const [submissions, setSubmissions] = useState<KycSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [filter, setFilter] = useState<"pending" | "reviewed" | "all">("pending");

  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState("");
  const [syncError, setSyncError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setSubmissions(await loadKycSubmissions());
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Failed to load submissions.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function showToast(message: string) {
    setToast(message);
    setTimeout(() => setToast(null), 3000);
  }

  async function review(submission: KycSubmission, status: "verified" | "rejected") {
    setActingId(submission.id);
    try {
      await settleKycSubmission(submission, status);
      setSubmissions((prev) =>
        prev.map((s) => (s.id === submission.id ? { ...s, status } : s)),
      );
      showToast(
        status === "verified"
          ? `${submission.userLabel} — identity verified.`
          : `${submission.userLabel} — identity rejected.`,
      );
    } catch {
      showToast("Failed to review the submission. Please try again.");
    } finally {
      setActingId(null);
    }
  }

  async function runSync() {
    if (syncing) return;
    setSyncing(true);
    setSyncMessage("");
    setSyncError("");
    try {
      const result = await syncKycStatuses();
      setSyncMessage(result.message);
      await load();
    } catch (caught) {
      setSyncError(
        caught instanceof Error ? caught.message : "Failed to sync KYC statuses.",
      );
    } finally {
      setSyncing(false);
    }
  }

  const visible = submissions.filter((s) => {
    if (filter === "pending") return s.status === "pending" || s.status === "processing";
    if (filter === "reviewed") return s.status === "verified" || s.status === "rejected";
    return true;
  });

  const pendingCount = submissions.filter(
    (s) => s.status === "pending" || s.status === "processing",
  ).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-violet-50 text-violet-600">
            <ShieldCheck size={20} />
          </span>
          <div>
            <h2 className="text-[18px] font-bold text-slate-900">KYC Verification</h2>
            <p className="text-[12px] text-slate-500">
              {pendingCount} submission{pendingCount === 1 ? "" : "s"} awaiting review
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
        {(["pending", "reviewed", "all"] as const).map((key) => (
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

      {/* Table */}
      <div className="dash-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left">
            <thead className="border-b border-[#eef0f6] bg-slate-50/60">
              <tr>
                <th className="px-5 py-3 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Member
                </th>
                <th className="px-5 py-3 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  ID Document
                </th>
                <th className="px-5 py-3 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Submitted
                </th>
                <th className="px-5 py-3 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Status
                </th>
                <th className="px-5 py-3 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f3f8]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-500">
                    <span className="inline-flex items-center gap-2">
                      <LoaderCircle size={16} className="animate-spin" /> Loading submissions…
                    </span>
                  </td>
                </tr>
              ) : visible.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-500">
                    No submissions to show.
                  </td>
                </tr>
              ) : (
                visible.map((submission) => (
                  <tr key={`${submission.uid}-${submission.id}`} className="transition hover:bg-slate-50/40">
                    <td className="px-5 py-3.5 align-top">
                      <p className="text-[13px] font-semibold text-slate-800">
                        {submission.userLabel}
                      </p>
                      <p className="text-[10.5px] text-slate-400">{submission.uid.slice(0, 10)}…</p>
                    </td>
                    <td className="px-5 py-3.5 align-top">
                      <p className="text-[12.5px] font-semibold text-slate-700">
                        {ID_TYPE_LABELS[submission.idType] ?? (submission.idType || "—")}
                      </p>
                      <p className="text-[11.5px] text-slate-500">{submission.idNumber || "—"}</p>
                    </td>
                    <td className="px-5 py-3.5 align-top text-[11.5px] text-slate-500">
                      {formatRecordDate(submission.createdAt)}
                    </td>
                    <td className="px-5 py-3.5 align-top">
                      <KycStatusBadge status={submission.status} />
                    </td>
                    <td className="px-5 py-3.5 align-top">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => review(submission, "verified")}
                          disabled={actingId === submission.id || submission.status === "verified"}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-600 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {actingId === submission.id ? (
                            <LoaderCircle size={12} className="animate-spin" />
                          ) : (
                            <Check size={12} />
                          )}
                          Approve
                        </button>
                        <button
                          onClick={() => review(submission, "rejected")}
                          disabled={actingId === submission.id || submission.status === "rejected"}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-3 py-1.5 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <X size={12} />
                          Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Status repair */}
      <section className="dash-card space-y-3 p-5">
        <div className="flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-slate-100 text-slate-600">
            <History size={18} />
          </span>
          <div>
            <h3 className="font-bold text-slate-900">KYC status repair</h3>
            <p className="text-xs text-slate-500">
              Sync the profile status of members who submitted KYC before the status field existed.
              Safe to run repeatedly.
            </p>
          </div>
        </div>

        {syncMessage && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
          >
            <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
            {syncMessage}
          </div>
        )}

        {syncError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
          >
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            {syncError}
          </div>
        )}

        <button
          onClick={runSync}
          disabled={syncing}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 px-5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {syncing ? (
            <LoaderCircle size={16} className="animate-spin" />
          ) : (
            <RefreshCw size={16} />
          )}
          {syncing ? "Syncing…" : "Sync KYC statuses"}
        </button>
      </section>

      {toast && (
        <div className="fixed bottom-6 right-6 z-50 rounded-xl bg-slate-900 px-5 py-3 text-[13px] font-semibold text-white shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
