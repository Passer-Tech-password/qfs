"use client";

import { useCallback, useEffect, useState } from "react";
import {
  UserPlus,
  RefreshCw,
  Check,
  X,
  Eye,
  LoaderCircle,
  AlertCircle,
  Send,
  Search,
} from "lucide-react";
import {
  loadAccountRequests,
  loadAccountRequestDocument,
  approveAccountRequest,
  rejectAccountRequest,
  sendAccountInfo,
  type AccountRequest,
} from "@/lib/firebase/admin-account-requests";
import { formatRecordDate } from "@/components/dashboard/record-status";

const ID_TYPE_LABELS: Record<string, string> = {
  passport: "Passport",
  drivers: "Driver's License",
  national: "National ID",
  permit: "Government Permit",
};

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-sky-100 text-sky-700",
  approved: "bg-emerald-100 text-emerald-700",
  rejected: "bg-rose-100 text-rose-700",
};

const STATUS_LABELS: Record<string, string> = {
  pending: "Processing",
  approved: "Approved",
  rejected: "Rejected",
};

function StatusBadge({ status }: { status?: string }) {
  const key = (status ?? "pending").toLowerCase();
  const style = STATUS_STYLES[key] ?? "bg-slate-100 text-slate-600";
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${style}`}
    >
      {STATUS_LABELS[key] ?? key}
    </span>
  );
}

export default function AdminAccountRequestsPage() {
  const [requests, setRequests] = useState<AccountRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [filter, setFilter] = useState<"pending" | "approved" | "rejected" | "all">(
    "pending",
  );

  // Document viewer state.
  const [viewing, setViewing] = useState<AccountRequest | null>(null);
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);
  const [viewerLoading, setViewerLoading] = useState(false);
  const [viewerError, setViewerError] = useState<string | null>(null);

  // Rejection dialog state.
  const [rejecting, setRejecting] = useState<AccountRequest | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectError, setRejectError] = useState<string | null>(null);
  const [rejectBusy, setRejectBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRequests(await loadAccountRequests());
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Failed to load account requests.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!viewing) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") closeViewer();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [viewing]);

  useEffect(() => {
    if (!rejecting) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !rejectBusy) closeReject();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [rejecting, rejectBusy]);

  function showToast(message: string) {
    setToast(message);
    setTimeout(() => setToast(null), 3200);
  }

  async function createAccount(request: AccountRequest) {
    setActingId(request.id);
    try {
      const { username } = await approveAccountRequest(request);
      await load();
      showToast(
        username
          ? `Account created for ${request.email} — username ${username}.`
          : `Account created for ${request.email}.`,
      );
    } catch (caught) {
      showToast(
        caught instanceof Error
          ? caught.message
          : "Failed to create the account. Please try again.",
      );
    } finally {
      setActingId(null);
    }
  }

  function openReject(request: AccountRequest) {
    setRejecting(request);
    setRejectReason("");
    setRejectError(null);
  }

  function closeReject() {
    if (rejectBusy) return;
    setRejecting(null);
    setRejectReason("");
    setRejectError(null);
  }

  async function confirmReject() {
    if (!rejecting) return;

    const reason = rejectReason.trim();

    if (!reason) {
      setRejectError("Enter the reason for rejecting this account request.");
      return;
    }

    setRejectBusy(true);
    setRejectError(null);

    try {
      await rejectAccountRequest(rejecting, reason);
      setRequests((prev) =>
        prev.map((r) =>
          r.id === rejecting.id
            ? { ...r, status: "rejected", reviewNote: reason }
            : r,
        ),
      );
      showToast(`${rejecting.email} — request rejected and the applicant notified.`);
      setRejecting(null);
      setRejectReason("");
    } catch (caught) {
      setRejectError(
        caught instanceof Error
          ? caught.message
          : "Failed to reject the request. Please try again.",
      );
    } finally {
      setRejectBusy(false);
    }
  }

  async function sendLoginDetails(request: AccountRequest) {
    setActingId(request.id);
    try {
      const message = await sendAccountInfo(request);
      await load();
      showToast(message);
    } catch (caught) {
      showToast(
        caught instanceof Error
          ? caught.message
          : "Failed to send the login details. Please try again.",
      );
    } finally {
      setActingId(null);
    }
  }

  async function openViewer(request: AccountRequest) {
    setViewing(request);
    setViewerUrl(null);
    setViewerError(null);
    setViewerLoading(true);

    try {
      setViewerUrl(await loadAccountRequestDocument(request));
    } catch (caught) {
      setViewerError(
        caught instanceof Error
          ? caught.message
          : "Failed to load the ID document.",
      );
    } finally {
      setViewerLoading(false);
    }
  }

  function closeViewer() {
    setViewing(null);
    setViewerUrl(null);
    setViewerError(null);
    setViewerLoading(false);
  }

  const visible = requests.filter((r) => {
    if (filter === "all") return true;
    if (filter === "pending") return r.status === "pending" || r.status === "processing";
    return r.status === filter;
  });

  const pendingCount = requests.filter(
    (r) => r.status === "pending" || r.status === "processing",
  ).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-cyan-50 text-cyan-600">
            <UserPlus size={20} />
          </span>
          <div>
            <h2 className="text-[18px] font-bold text-slate-900">
              Account Requests
            </h2>
            <p className="text-[12px] text-slate-500">
              {pendingCount} pending request{pendingCount === 1 ? "" : "s"} from
              the Find Your QFS Account form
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
        {(["pending", "approved", "rejected", "all"] as const).map((key) => (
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
            {key === "pending" ? "Processing" : key}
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
          <table className="w-full min-w-[880px] text-left">
            <thead className="border-b border-[#eef0f6] bg-slate-50/60">
              <tr>
                <th className="px-5 py-3 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Applicant
                </th>
                <th className="px-5 py-3 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Government ID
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
                  <td
                    colSpan={5}
                    className="px-5 py-10 text-center text-sm text-slate-500"
                  >
                    <span className="inline-flex items-center gap-2">
                      <LoaderCircle size={16} className="animate-spin" /> Loading
                      requests…
                    </span>
                  </td>
                </tr>
              ) : visible.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-10 text-center text-sm text-slate-500"
                  >
                    No account requests to show.
                  </td>
                </tr>
              ) : (
                visible.map((request) => {
                  const busy = actingId === request.id;
                  const isPending =
                    request.status === "pending" || request.status === "processing";
                  const isApproved = request.status === "approved";

                  return (
                    <tr
                      key={request.id}
                      className="transition hover:bg-slate-50/40"
                    >
                      <td className="px-5 py-3.5 align-top">
                        {request.governmentName && (
                          <p className="text-[13px] font-bold text-slate-900">
                            {request.governmentName}
                          </p>
                        )}
                        <p className="text-[13px] font-semibold text-slate-800">
                          {request.email}
                        </p>
                        <p className="text-[11.5px] text-slate-500">
                          {request.phone || "—"}
                        </p>
                        {isApproved && request.generatedUsername && (
                          <p className="mt-1 inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10.5px] font-bold text-emerald-700">
                            Username: {request.generatedUsername}
                          </p>
                        )}
                        {isApproved && request.infoSentAt && (
                          <p className="mt-1 text-[10.5px] font-semibold text-slate-400">
                            Login details sent{" "}
                            {formatRecordDate(request.infoSentAt)}
                          </p>
                        )}
                        {request.status === "rejected" && request.reviewNote && (
                          <p className="mt-1 rounded-md bg-rose-50 px-1.5 py-0.5 text-[10.5px] text-rose-600">
                            Reason: {request.reviewNote}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3.5 align-top">
                        <p className="text-[12.5px] font-semibold text-slate-700">
                          {ID_TYPE_LABELS[request.idType] ??
                            (request.idType || "—")}
                        </p>
                        <p className="text-[11.5px] text-slate-500">
                          {request.idNumber || "—"}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 align-top text-[11.5px] text-slate-500">
                        {formatRecordDate(request.createdAt)}
                      </td>
                      <td className="px-5 py-3.5 align-top">
                        <StatusBadge status={request.status} />
                      </td>
                      <td className="px-5 py-3.5 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            onClick={() => openViewer(request)}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-200"
                          >
                            <Eye size={12} />
                            View ID
                          </button>

                          {isApproved ? (
                            <button
                              onClick={() => sendLoginDetails(request)}
                              disabled={busy}
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-3 py-1.5 text-[11px] font-semibold text-indigo-600 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {busy ? (
                                <LoaderCircle size={12} className="animate-spin" />
                              ) : (
                                <Send size={12} />
                              )}
                              {request.infoSentAt ? "Resend Login" : "Send Login"}
                            </button>
                          ) : (
                            <>
                              <button
                                onClick={() => createAccount(request)}
                                disabled={busy || !isPending}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-600 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {busy ? (
                                  <LoaderCircle
                                    size={12}
                                    className="animate-spin"
                                  />
                                ) : (
                                  <Check size={12} />
                                )}
                                Create Account
                              </button>
                              <button
                                onClick={() => openReject(request)}
                                disabled={busy || !isPending}
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-3 py-1.5 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <X size={12} />
                                Reject
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ID document viewer */}
      {viewing && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/60 p-4 sm:p-6"
          onClick={closeViewer}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`ID document for ${viewing.email}`}
            className="my-4 w-full max-w-3xl rounded-2xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#eef0f6] px-5 py-4">
              <div>
                <h3 className="text-[15px] font-bold text-slate-900">
                  {viewing.email}
                </h3>
                <p className="text-[11.5px] text-slate-500">
                  {ID_TYPE_LABELS[viewing.idType] ?? (viewing.idType || "—")} ·{" "}
                  {viewing.idNumber || "—"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={viewing.status} />
                <button
                  onClick={closeViewer}
                  aria-label="Close"
                  className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="px-5 py-4">
              {viewerLoading ? (
                <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
                  <LoaderCircle size={16} className="animate-spin" /> Loading
                  document…
                </div>
              ) : viewerError ? (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3">
                  <AlertCircle
                    size={16}
                    className="mt-0.5 shrink-0 text-rose-500"
                  />
                  <p className="text-[12.5px] text-rose-700">{viewerError}</p>
                </div>
              ) : viewerUrl ? (
                <figure className="overflow-hidden rounded-xl border border-[#eef0f6]">
                  <figcaption className="flex items-center justify-between border-b border-[#eef0f6] bg-slate-50/60 px-3 py-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Government ID
                    <a
                      href={viewerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold normal-case tracking-normal text-cyan-600 hover:underline"
                    >
                      Open
                    </a>
                  </figcaption>
                  <a
                    href={viewerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block bg-slate-100"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={viewerUrl}
                      alt="Government ID document"
                      className="mx-auto max-h-[60vh] w-full object-contain"
                    />
                  </a>
                </figure>
              ) : (
                <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
                  <Search size={16} /> No document is attached to this request.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Rejection reason dialog */}
      {rejecting && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={closeReject}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Reject account request for ${rejecting.email}`}
            className="w-full max-w-lg rounded-2xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#eef0f6] px-5 py-4">
              <div>
                <h3 className="text-[15px] font-bold text-slate-900">
                  Reject account request
                </h3>
                <p className="text-[11.5px] text-slate-500">
                  {rejecting.governmentName
                    ? `${rejecting.governmentName} · `
                    : ""}
                  {rejecting.email}
                </p>
              </div>
              <button
                onClick={closeReject}
                aria-label="Close"
                className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
              >
                <X size={16} />
              </button>
            </div>

            <div className="px-5 py-4">
              <label
                htmlFor="reject-reason"
                className="text-[12px] font-bold text-slate-700"
              >
                Reason for rejection
              </label>
              <p className="mt-0.5 text-[11.5px] text-slate-500">
                This reason is emailed to the applicant, so explain clearly why
                the request was rejected or could not be found.
              </p>
              <textarea
                id="reject-reason"
                value={rejectReason}
                onChange={(event) => setRejectReason(event.target.value)}
                rows={4}
                maxLength={500}
                autoFocus
                placeholder="e.g. We could not verify the government-issued ID provided, so your account could not be created."
                className="mt-2 w-full resize-none rounded-xl border border-slate-200 px-3.5 py-2.5 text-[13px] text-slate-800 outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100"
              />
              <p className="mt-1 text-right text-[11px] text-slate-400">
                {rejectReason.length}/500
              </p>

              {rejectError && (
                <div className="mt-1 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2">
                  <AlertCircle
                    size={14}
                    className="mt-0.5 shrink-0 text-rose-500"
                  />
                  <p className="text-[12px] text-rose-700">{rejectError}</p>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-[#eef0f6] px-5 py-3.5">
              <button
                onClick={closeReject}
                disabled={rejectBusy}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-[12px] font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={confirmReject}
                disabled={rejectBusy || !rejectReason.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-[12px] font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {rejectBusy ? (
                  <LoaderCircle size={13} className="animate-spin" />
                ) : (
                  <X size={13} />
                )}
                Reject &amp; email applicant
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-6 right-6 z-50 max-w-sm rounded-xl bg-slate-900 px-5 py-3 text-[13px] font-semibold text-white shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
