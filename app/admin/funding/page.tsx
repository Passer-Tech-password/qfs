
"use client";

import { useEffect, useState } from "react";
import {
  Search,
  Wallet,
  RefreshCw,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  UserRound,
  Loader2,
  MinusCircle,
  History,
  Zap,
  Save,
  Check,
  X,
} from "lucide-react";
import { getFirebaseClients } from "@/lib/firebase/client";

type User = {
  uid: string;
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  role: string;
  status: string;
};

type Currency = "USDT" | "BTC" | "XLM" | "XRP";

const CURRENCIES: Currency[] = ["USDT", "BTC", "XLM", "XRP"];

const DECIMALS: Record<Currency, number> = {
  USDT: 6,
  BTC: 8,
  XLM: 7,
  XRP: 6,
};

const DEBIT_REASONS: { value: string; label: string }[] = [
  { value: "incorrect_funding_amount", label: "Incorrect funding amount" },
  { value: "accidental_overfunding", label: "Accidental overfunding" },
  { value: "duplicate_funding_correction", label: "Duplicate funding correction" },
  { value: "incorrect_admin_credit", label: "Incorrect administrative credit" },
  { value: "wrong_account_funding_correction", label: "Wrong account funding correction" },
  { value: "other", label: "Other administrative correction" },
];

type DebitHistoryRow = {
  id: string;
  currency: string;
  amount: string;
  previousBalance: string;
  newBalance: string;
  adminEmail: string;
  reasonLabel: string;
  reasonDetail: string;
  reassignedTo: string | null;
  status: string;
  createdAt: string | null;
};

type ActivationRequest = {
  id: string;
  xrpAmount: string;
  status: string;
  address: string;
  createdAt: string | null;
};

function formatBalance(value: number, currency: Currency) {
  return (value / 10 ** DECIMALS[currency]).toFixed(DECIMALS[currency]);
}

export default function AdminFundingPage() {
  const [term, setTerm] = useState("");
  const [users, setUsers] = useState<User[]>([]);
  const [selected, setSelected] = useState<User | null>(null);

  const [balances, setBalances] = useState<Record<Currency, number>>({
    USDT: 0,
    BTC: 0,
    XLM: 0,
    XRP: 0,
  });

  const [currency, setCurrency] = useState<Currency>("USDT");
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");

  const [loadingSearch, setLoadingSearch] = useState(false);
  const [loadingWallet, setLoadingWallet] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [confirming, setConfirming] = useState(false);

  // Preserve the same idempotency key when retrying an uncertain request.
  const [pendingIdempotencyKey, setPendingIdempotencyKey] = useState("");

  // ==========================================
  // DEBIT ACCOUNT STATE
  // ==========================================

  const [debitCurrency, setDebitCurrency] = useState<Currency>("USDT");
  const [debitAmount, setDebitAmount] = useState("");
  const [debitReason, setDebitReason] = useState(DEBIT_REASONS[0].value);
  const [debitReasonDetail, setDebitReasonDetail] = useState("");
  const [originalFundingTransactionId, setOriginalFundingTransactionId] =
    useState("");
  const [reassignToUid, setReassignToUid] = useState("");

  const [debitSubmitting, setDebitSubmitting] = useState(false);
  const [debitConfirming, setDebitConfirming] = useState(false);
  const [debitError, setDebitError] = useState("");
  const [debitSuccess, setDebitSuccess] = useState("");
  const [pendingDebitIdempotencyKey, setPendingDebitIdempotencyKey] =
    useState("");

  const [debitHistory, setDebitHistory] = useState<DebitHistoryRow[]>([]);
  const [loadingDebitHistory, setLoadingDebitHistory] = useState(false);

  const [repairing, setRepairing] = useState(false);
  const [repairMessage, setRepairMessage] = useState("");
  const [repairError, setRepairError] = useState("");

  // ==========================================
  // ACTIVATION STATE
  // ==========================================

  const [activationAmount, setActivationAmount] = useState("");
  const [activationStatus, setActivationStatus] = useState("inactive");
  const [activationRequests, setActivationRequests] = useState<
    ActivationRequest[]
  >([]);
  const [loadingActivation, setLoadingActivation] = useState(false);
  const [savingActivation, setSavingActivation] = useState(false);
  const [actingRequestId, setActingRequestId] = useState<string | null>(null);
  const [activationError, setActivationError] = useState("");
  const [activationSuccess, setActivationSuccess] = useState("");

  // Deep-link support: /admin/funding?uid=<uid> preselects an account so the
  // Debit Account action can be launched from the user management drawer.
  useEffect(() => {
    const uid = new URLSearchParams(window.location.search).get("uid")?.trim();

    if (!uid) return;

    let cancelled = false;

    (async () => {
      try {
        const token = await getToken();

        const response = await fetch(
          `/api/admin/funding/search?q=${encodeURIComponent(uid)}`,
          {
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store",
          }
        );

        const data = await response.json().catch(() => ({}));

        const match =
          data.users?.find((u: User) => u.uid === uid) ?? data.users?.[0];

        if (!cancelled && response.ok && match) {
          await selectUser(match);
        }
      } catch {
        // Ignore deep-link failures; the admin can still search manually.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  async function getToken() {
    const { auth } = getFirebaseClients();
    const user = auth.currentUser;

    if (!user) {
      throw new Error("Please sign in again.");
    }

    return user.getIdToken();
  }

  // ==========================================
  // SEARCH USERS
  // ==========================================

  async function searchUsers() {
    const query = term.trim();

    setError("");
    setSuccess("");
    setSelected(null);
    setUsers([]);

    if (query.length < 2) {
      setError("Enter at least two characters to search.");
      return;
    }

    setLoadingSearch(true);

    try {
      const token = await getToken();

      const response = await fetch(
        `/api/admin/funding/search?q=${encodeURIComponent(query)}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        }
      );

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "User search failed.");
      }

      setUsers(data.users ?? []);

      if (!data.users?.length) {
        setError("No matching users found.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "User search failed.");
    } finally {
      setLoadingSearch(false);
    }
  }

  // ==========================================
  // LOAD DEBIT HISTORY
  // ==========================================

  async function loadDebitHistory(uid: string) {
    setLoadingDebitHistory(true);

    try {
      const token = await getToken();

      const response = await fetch(
        `/api/admin/wallet/debit?uid=${encodeURIComponent(uid)}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        }
      );

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Unable to load debit history.");
      }

      setDebitHistory(data.transactions ?? []);
    } catch {
      setDebitHistory([]);
    } finally {
      setLoadingDebitHistory(false);
    }
  }

  // ==========================================
  // ACTIVATION: LOAD / SAVE / SETTLE
  // ==========================================

  async function loadActivation(uid: string) {
    setLoadingActivation(true);

    try {
      const token = await getToken();

      const response = await fetch(
        `/api/admin/funding/activation?uid=${encodeURIComponent(uid)}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        }
      );

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Unable to load activation settings.");
      }

      setActivationAmount(data.xrpRedeemAmount ?? "");
      setActivationStatus(data.activationStatus ?? "inactive");
      setActivationRequests(data.requests ?? []);
    } catch (e) {
      setActivationError(
        e instanceof Error ? e.message : "Unable to load activation settings."
      );
      setActivationAmount("");
      setActivationStatus("inactive");
      setActivationRequests([]);
    } finally {
      setLoadingActivation(false);
    }
  }

  async function saveActivation() {
    if (!selected || savingActivation) return;

    setSavingActivation(true);
    setActivationError("");
    setActivationSuccess("");

    try {
      const token = await getToken();

      const response = await fetch("/api/admin/funding/activation", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          uid: selected.uid,
          amount: activationAmount.trim(),
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Unable to save activation settings.");
      }

      setActivationAmount(data.xrpRedeemAmount ?? activationAmount.trim());
      setActivationSuccess(data.message || "Activation requirement saved.");
    } catch (e) {
      setActivationError(
        e instanceof Error ? e.message : "Unable to save activation settings."
      );
    } finally {
      setSavingActivation(false);
    }
  }

  async function settleActivation(
    request: ActivationRequest,
    status: "completed" | "rejected"
  ) {
    if (!selected || actingRequestId) return;

    setActingRequestId(request.id);
    setActivationError("");
    setActivationSuccess("");

    try {
      const token = await getToken();

      const response = await fetch("/api/admin/funding/activation/settle", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          uid: selected.uid,
          id: request.id,
          status,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Unable to settle the activation request.");
      }

      setActivationSuccess(
        data.message ||
          (status === "completed"
            ? "Account activated."
            : "Activation request rejected.")
      );

      await loadActivation(selected.uid);
    } catch (e) {
      setActivationError(
        e instanceof Error ? e.message : "Unable to settle the activation request."
      );
    } finally {
      setActingRequestId(null);
    }
  }

  // ==========================================
  // REPAIR DEPOSIT HISTORY
  // ==========================================

  async function backfillDeposits() {
    if (repairing) return;

    setRepairing(true);
    setRepairMessage("");
    setRepairError("");

    try {
      const token = await getToken();

      const response = await fetch("/api/admin/funding/backfill", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Deposit history repair failed.");
      }

      setRepairMessage(
        data.message ||
          `Repair complete: ${data.created ?? 0} added, ${data.skipped ?? 0} already present.`
      );
    } catch (e) {
      setRepairError(
        e instanceof Error ? e.message : "Deposit history repair failed."
      );
    } finally {
      setRepairing(false);
    }
  }

  // ==========================================
  // SELECT USER AND LOAD WALLET
  // ==========================================

  async function selectUser(user: User) {
    setSelected(user);
    setUsers([]);
    setError("");
    setSuccess("");
    setDebitError("");
    setDebitSuccess("");
    setActivationError("");
    setActivationSuccess("");
    setLoadingWallet(true);

    loadDebitHistory(user.uid);
    loadActivation(user.uid);

    try {
      const token = await getToken();

      const response = await fetch(
        `/api/admin/funding/wallet?uid=${encodeURIComponent(user.uid)}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        }
      );

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Unable to load wallet.");
      }

      setBalances(data.balances);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load wallet.");

      setBalances({
        USDT: 0,
        BTC: 0,
        XLM: 0,
        XRP: 0,
      });
    } finally {
      setLoadingWallet(false);
    }
  }

  // ==========================================
  // SUBMIT FUNDING
  // ==========================================

  async function submitFunding() {
    if (!selected || submitting) return;

    setSubmitting(true);
    setError("");
    setSuccess("");

    try {
      const token = await getToken();

      // Reuse the existing key when retrying.
      // Generate a new key only when no pending key exists.
      const idempotencyKey =
        pendingIdempotencyKey || crypto.randomUUID();

      setPendingIdempotencyKey(idempotencyKey);

      const response = await fetch("/api/admin/funding", {
        method: "POST",

        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          uid: selected.uid,
          currency,
          amount: amount.trim(),
          note: notes.trim(),
          idempotencyKey,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Funding failed.");
      }

      // The server confirmed success.
      // Clear the pending key only after successful confirmation.
      setPendingIdempotencyKey("");

      setSuccess(
        `${data.amount} ${data.currency} successfully credited. Reference: ${data.transactionId}`
      );

      setAmount("");
      setNotes("");
      setConfirming(false);

      // Refresh the selected wallet after successful funding.
      await selectUser(selected);

    } catch (e) {
      // IMPORTANT:
      // Do not clear pendingIdempotencyKey here.
      // If the server committed the transaction but the browser
      // lost the response, the next retry must reuse the same key.
      setError(e instanceof Error ? e.message : "Funding failed.");

    } finally {
      setSubmitting(false);
    }
  }

  // ==========================================
  // SUBMIT DEBIT
  // ==========================================

  async function submitDebit() {
    if (!selected || debitSubmitting) return;

    setDebitSubmitting(true);
    setDebitError("");
    setDebitSuccess("");

    try {
      const token = await getToken();

      // Reuse the pending key on retry so an uncertain request is not
      // applied twice.
      const idempotencyKey =
        pendingDebitIdempotencyKey || crypto.randomUUID();

      setPendingDebitIdempotencyKey(idempotencyKey);

      const response = await fetch("/api/admin/wallet/debit", {
        method: "POST",

        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          uid: selected.uid,
          currency: debitCurrency,
          amount: debitAmount.trim(),
          reason: debitReason,
          reasonDetail: debitReasonDetail.trim(),
          originalFundingTransactionId:
            originalFundingTransactionId.trim(),
          reassignToUid: reassignToUid.trim(),
          idempotencyKey,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Debit failed.");
      }

      // Confirmed by the server — clear the pending key.
      setPendingDebitIdempotencyKey("");

      setDebitSuccess(
        `${data.amount} ${data.currency} debited. Reference: ${data.transactionId}`
      );

      setDebitAmount("");
      setDebitReasonDetail("");
      setOriginalFundingTransactionId("");
      setReassignToUid("");
      setDebitConfirming(false);

      // Refresh the wallet and the debit history after success.
      await selectUser(selected);

    } catch (e) {
      // Keep pendingDebitIdempotencyKey for safe retries.
      setDebitError(e instanceof Error ? e.message : "Debit failed.");

    } finally {
      setDebitSubmitting(false);
    }
  }

  // ==========================================
  // AMOUNT VALIDATION
  // ==========================================

  const parsedAmount = Number(amount);

  const validAmount =
    amount.trim() !== "" &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    amount.split(".")[1]?.length <= DECIMALS[currency];

  const parsedDebitAmount = Number(debitAmount);

  const validDebitAmount =
    debitAmount.trim() !== "" &&
    Number.isFinite(parsedDebitAmount) &&
    parsedDebitAmount > 0 &&
    debitAmount.split(".")[1]?.length <= DECIMALS[debitCurrency] &&
    parsedDebitAmount <=
      balances[debitCurrency] / 10 ** DECIMALS[debitCurrency];

  const debitReasonNeedsDetail = debitReason === "other";

  const parsedActivationAmount = Number(activationAmount);

  const validActivationAmount =
    activationAmount.trim() !== "" &&
    Number.isFinite(parsedActivationAmount) &&
    parsedActivationAmount > 0 &&
    (activationAmount.split(".")[1]?.length ?? 0) <= DECIMALS.XRP;

  // ==========================================
  // PAGE UI
  // ==========================================

  return (
    <div className="mx-auto max-w-[1050px] space-y-5">

      {/* Page Header */}
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-indigo-50 text-indigo-600">
          <Wallet size={21} />
        </span>

        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Account Funding
          </h2>

          <p className="text-sm text-slate-500">
            Credit a user's internal wallet balance.
          </p>
        </div>
      </div>

      {/* Security Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
        <ShieldCheck size={19} className="mt-0.5 shrink-0" />

        <p>
          Administrator-only operation. Funding credits the application's
          internal ledger; it does not send cryptocurrency on-chain.
        </p>
      </div>

      {/* Deposit history repair */}
      <section className="dash-card space-y-3 p-5">
        <div className="flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-slate-100 text-slate-600">
            <History size={18} />
          </span>

          <div>
            <h3 className="font-bold text-slate-900">
              Deposit history repair
            </h3>

            <p className="text-xs text-slate-500">
              Copy every past administrative funding into the member's
              Transaction History and Deposit History. Safe to run repeatedly.
            </p>
          </div>
        </div>

        {repairMessage && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
          >
            <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
            {repairMessage}
          </div>
        )}

        {repairError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
          >
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            {repairError}
          </div>
        )}

        <button
          onClick={backfillDeposits}
          disabled={repairing}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 px-5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {repairing ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <RefreshCw size={16} />
          )}

          {repairing ? "Repairing…" : "Repair deposit history"}
        </button>
      </section>

      {/* Find User */}
      <section className="dash-card space-y-4 p-5">
        <h3 className="font-bold text-slate-900">
          Find a user
        </h3>

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search
              size={17}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && searchUsers()}
              placeholder="Search by email, username or Firebase UID"
              className="dash-input h-11 w-full pl-10 pr-4 text-sm"
            />
          </div>

          <button
            onClick={searchUsers}
            disabled={loadingSearch}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {loadingSearch ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Search size={16} />
            )}

            Search
          </button>
        </div>

        {/* Search Results */}
        {users.length > 0 && (
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {users.map((user) => (
              <button
                key={user.uid}
                onClick={() => selectUser(user)}
                className="flex w-full items-center gap-3 p-3 text-left transition hover:bg-slate-50"
              >
                <span className="grid h-10 w-10 place-items-center rounded-full bg-indigo-50 text-indigo-600">
                  <UserRound size={18} />
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-slate-800">
                    {user.firstName} {user.lastName}
                  </span>

                  <span className="block truncate text-xs text-slate-500">
                    @{user.username} · {user.email}
                  </span>
                </span>

                <span className="text-xs font-semibold text-indigo-600">
                  Select
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Selected User */}
      {selected && (
        <>
          <section className="dash-card space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-slate-900">
                Selected account
              </h3>

              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  selected.status === "suspended"
                    ? "bg-rose-50 text-rose-600"
                    : "bg-emerald-50 text-emerald-700"
                }`}
              >
                {selected.status}
              </span>
            </div>

            <div>
              <p className="font-bold text-slate-900">
                {selected.firstName} {selected.lastName}
              </p>

              <p className="text-sm text-slate-500">
                {selected.email}
              </p>

              <p className="text-xs text-slate-400">
                @{selected.username} · UID: {selected.uid}
              </p>
            </div>

            {/* Wallet Balances */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {CURRENCIES.map((code) => (
                <div key={code} className="rounded-xl bg-slate-50 p-3">
                  <p className="text-xs font-bold text-slate-500">
                    {code}
                  </p>

                  <p className="mt-1 break-all text-base font-black text-slate-900">
                    {loadingWallet
                      ? "Loading…"
                      : formatBalance(balances[code], code)}
                  </p>
                </div>
              ))}
            </div>

            <button
              onClick={() => selected && selectUser(selected)}
              disabled={loadingWallet}
              className="inline-flex items-center gap-2 text-xs font-semibold text-indigo-600"
            >
              <RefreshCw size={13} />
              Refresh balances
            </button>
          </section>

          {/* Activation */}
          <section className="dash-card space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-amber-50 text-amber-600">
                  <Zap size={18} />
                </span>

                <div>
                  <h3 className="font-bold text-slate-900">Activation</h3>
                  <p className="text-xs text-slate-500">
                    Set the XRP amount this user redeems to activate their
                    funded balance.
                  </p>
                </div>
              </div>

              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  activationStatus === "activated"
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-amber-50 text-amber-700"
                }`}
              >
                {activationStatus === "activated" ? "Activated" : "Not activated"}
              </span>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                XRP required to redeem
              </label>

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  inputMode="decimal"
                  value={activationAmount}
                  onChange={(e) => setActivationAmount(e.target.value)}
                  placeholder="Enter XRP amount"
                  className="dash-input h-11 w-full px-3 text-sm sm:flex-1"
                />

                <button
                  onClick={saveActivation}
                  disabled={!validActivationAmount || savingActivation}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-bold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {savingActivation ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Save size={16} />
                  )}
                  Save
                </button>
              </div>

              <p className="mt-1 text-xs text-slate-400">
                Maximum decimal places: {DECIMALS.XRP}. Leave blank to keep the
                current requirement.
              </p>
            </div>

            {activationError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
              >
                <AlertCircle size={16} className="mt-0.5 shrink-0" />
                {activationError}
              </div>
            )}

            {activationSuccess && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
              >
                <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
                {activationSuccess}
              </div>
            )}

            <div className="space-y-2">
              <h4 className="text-sm font-bold text-slate-800">
                Redemption requests
              </h4>

              {loadingActivation ? (
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  <Loader2 size={15} className="animate-spin" />
                  Loading requests…
                </div>
              ) : activationRequests.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-4 text-sm text-slate-500">
                  No activation redemption requests for this account.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {activationRequests.map((request) => (
                    <div
                      key={request.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-800">
                          {request.xrpAmount} XRP
                        </p>
                        <p className="text-xs text-slate-400">
                          {request.createdAt
                            ? new Date(request.createdAt).toLocaleString()
                            : "—"}
                          {request.address ? ` · ${request.address}` : ""}
                        </p>
                      </div>

                      {request.status === "pending" ? (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => settleActivation(request, "completed")}
                            disabled={actingRequestId === request.id}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-600 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {actingRequestId === request.id ? (
                              <Loader2 size={13} className="animate-spin" />
                            ) : (
                              <Check size={13} />
                            )}
                            Approve
                          </button>

                          <button
                            onClick={() => settleActivation(request, "rejected")}
                            disabled={actingRequestId === request.id}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <X size={13} />
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-bold ${
                            request.status === "completed"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-rose-50 text-rose-600"
                          }`}
                        >
                          {request.status}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Add Funds */}
          <section className="dash-card space-y-4 p-5">
            <h3 className="font-bold text-slate-900">
              Add funds
            </h3>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Currency
              </label>

              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as Currency)}
                className="dash-input h-11 w-full px-3 text-sm"
              >
                {CURRENCIES.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Funding amount
              </label>

              <input
                type="text"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={`Enter ${currency} amount`}
                className="dash-input h-11 w-full px-3 text-sm"
              />

              <p className="mt-1 text-xs text-slate-400">
                Maximum decimal places: {DECIMALS[currency]}
              </p>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Admin notes (optional)
              </label>

              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={300}
                rows={3}
                placeholder="Record the reason for this funding"
                className="dash-input w-full resize-y px-3 py-2.5 text-sm"
              />
            </div>

            <button
              onClick={() => setConfirming(true)}
              disabled={
                !validAmount ||
                loadingWallet ||
                selected.status === "suspended" ||
                submitting
              }
              className="dash-submit w-full rounded-xl py-3.5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50"
            >
              Review funding
            </button>

            {selected.status === "suspended" && (
              <p className="text-sm text-rose-600">
                Funding is disabled for suspended accounts.
              </p>
            )}
          </section>

          {/* Debit Account */}
          <section className="dash-card space-y-4 p-5">
            <div className="flex items-center gap-2">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-rose-50 text-rose-600">
                <MinusCircle size={18} />
              </span>

              <div>
                <h3 className="font-bold text-slate-900">
                  Debit account
                </h3>

                <p className="text-xs text-slate-500">
                  Reverse an accidental or incorrect funding credit.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />

              <p>
                Administrative correction only. This deducts from the user's
                spendable balance. Funds reserved in holds are never touched,
                and the original funding record is preserved.
              </p>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Currency
              </label>

              <select
                value={debitCurrency}
                onChange={(e) =>
                  setDebitCurrency(e.target.value as Currency)
                }
                className="dash-input h-11 w-full px-3 text-sm"
              >
                {CURRENCIES.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Debit amount
              </label>

              <input
                type="text"
                inputMode="decimal"
                value={debitAmount}
                onChange={(e) => setDebitAmount(e.target.value)}
                placeholder={`Enter ${debitCurrency} amount`}
                className="dash-input h-11 w-full px-3 text-sm"
              />

              <p className="mt-1 text-xs text-slate-400">
                Available: {formatBalance(balances[debitCurrency], debitCurrency)}{" "}
                {debitCurrency} · Maximum decimal places: {DECIMALS[debitCurrency]}
              </p>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Reason
              </label>

              <select
                value={debitReason}
                onChange={(e) => setDebitReason(e.target.value)}
                className="dash-input h-11 w-full px-3 text-sm"
              >
                {DEBIT_REASONS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Explanation{debitReasonNeedsDetail ? "" : " (optional)"}
              </label>

              <textarea
                value={debitReasonDetail}
                onChange={(e) => setDebitReasonDetail(e.target.value)}
                maxLength={300}
                rows={3}
                placeholder="Describe this administrative correction"
                className="dash-input w-full resize-y px-3 py-2.5 text-sm"
              />

              <p className="mt-1 text-xs text-slate-400">
                {debitReasonNeedsDetail
                  ? "An explanation is required for an “Other” correction."
                  : "Up to 300 characters."}
              </p>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Original funding reference (optional)
              </label>

              <input
                type="text"
                value={originalFundingTransactionId}
                onChange={(e) =>
                  setOriginalFundingTransactionId(e.target.value)
                }
                placeholder="Funding transaction ID (e.g. fund_…)"
                className="dash-input h-11 w-full px-3 text-sm"
              />

              <p className="mt-1 text-xs text-slate-400">
                When provided, the debit is capped to the un-reversed portion
                of that funding and cannot be reversed twice.
              </p>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Reassign recovered funds to (optional)
              </label>

              <input
                type="text"
                value={reassignToUid}
                onChange={(e) => setReassignToUid(e.target.value)}
                placeholder="Recipient UID, email or username"
                className="dash-input h-11 w-full px-3 text-sm"
              />

              <p className="mt-1 text-xs text-slate-400">
                For wrong-account corrections. The recipient is verified
                server-side; leave blank to debit without reassigning.
              </p>
            </div>

            <button
              onClick={() => setDebitConfirming(true)}
              disabled={
                !validDebitAmount ||
                loadingWallet ||
                debitSubmitting ||
                (debitReasonNeedsDetail &&
                  debitReasonDetail.trim().length === 0)
              }
              className="w-full rounded-xl bg-rose-600 py-3.5 text-sm font-bold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Review debit
            </button>

            {debitError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
              >
                <AlertCircle size={16} className="mt-0.5 shrink-0" />
                {debitError}
              </div>
            )}

            {debitSuccess && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
              >
                <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
                {debitSuccess}
              </div>
            )}
          </section>

          {/* Debit History */}
          <section className="dash-card space-y-4 p-5">
            <div className="flex items-center gap-2">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-slate-100 text-slate-600">
                <History size={18} />
              </span>

              <h3 className="font-bold text-slate-900">
                Debit history
              </h3>
            </div>

            {loadingDebitHistory ? (
              <div className="flex items-center gap-2 text-sm text-slate-500">
                <Loader2 size={15} className="animate-spin" />
                Loading debit records…
              </div>
            ) : debitHistory.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-4 text-sm text-slate-500">
                No administrative debits recorded for this account.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {debitHistory.map((row) => (
                  <div key={row.id} className="space-y-1 p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-rose-600">
                        −{row.amount} {row.currency}
                      </span>

                      <span className="text-xs text-slate-400">
                        {row.createdAt
                          ? new Date(row.createdAt).toLocaleString()
                          : "—"}
                      </span>
                    </div>

                    <p className="text-slate-700">
                      {row.reasonLabel || row.reasonDetail || "Administrative adjustment"}
                    </p>

                    <p className="text-xs text-slate-500">
                      Balance {row.previousBalance} → {row.newBalance}{" "}
                      {row.currency}
                      {row.adminEmail ? ` · by ${row.adminEmail}` : ""}
                    </p>

                    {row.reassignedTo && (
                      <p className="break-all text-xs text-slate-400">
                        Reassigned to: {row.reassignedTo}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* Funding Confirmation Modal */}
      {confirming && selected && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900">
              Confirm funding
            </h3>

            <p className="mt-2 text-sm text-slate-600">
              You are about to credit:
            </p>

            <div className="my-4 rounded-xl bg-slate-50 p-4 text-sm">
              <p>
                <strong>User:</strong> {selected.email}
              </p>

              <p className="mt-2">
                <strong>Amount:</strong> {amount} {currency}
              </p>

              <p className="mt-2">
                <strong>Current balance:</strong>{" "}
                {formatBalance(balances[currency], currency)} {currency}
              </p>

              {notes && (
                <p className="mt-2 break-words">
                  <strong>Notes:</strong> {notes}
                </p>
              )}
            </div>

            <p className="text-xs text-amber-700">
              This operation changes the internal wallet ledger and creates
              a permanent transaction record.
            </p>

            <div className="mt-5 flex gap-3">
              <button
                onClick={() => setConfirming(false)}
                disabled={submitting}
                className="flex-1 rounded-xl border border-slate-200 py-3 text-sm font-bold text-slate-600"
              >
                Cancel
              </button>

              <button
                onClick={submitFunding}
                disabled={submitting}
                className="flex-1 rounded-xl bg-indigo-600 py-3 text-sm font-bold text-white disabled:opacity-50"
              >
                {submitting ? "Processing…" : "Confirm funding"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Debit Confirmation Modal */}
      {debitConfirming && selected && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900">
              Confirm debit
            </h3>

            <p className="mt-2 text-sm text-slate-600">
              You are about to debit the user's available balance:
            </p>

            <div className="my-4 rounded-xl bg-slate-50 p-4 text-sm">
              <p>
                <strong>User:</strong> {selected.email}
              </p>

              <p className="mt-2">
                <strong>Amount:</strong> {debitAmount} {debitCurrency}
              </p>

              <p className="mt-2">
                <strong>Current balance:</strong>{" "}
                {formatBalance(balances[debitCurrency], debitCurrency)}{" "}
                {debitCurrency}
              </p>

              <p className="mt-2">
                <strong>Balance after:</strong>{" "}
                {formatBalance(
                  Math.max(
                    0,
                    balances[debitCurrency] -
                      Math.round(
                        parsedDebitAmount * 10 ** DECIMALS[debitCurrency]
                      )
                  ),
                  debitCurrency
                )}{" "}
                {debitCurrency}
              </p>

              <p className="mt-2">
                <strong>Reason:</strong>{" "}
                {DEBIT_REASONS.find((r) => r.value === debitReason)?.label}
              </p>

              {debitReasonDetail && (
                <p className="mt-2 break-words">
                  <strong>Explanation:</strong> {debitReasonDetail}
                </p>
              )}

              {originalFundingTransactionId && (
                <p className="mt-2 break-all">
                  <strong>Funding reference:</strong>{" "}
                  {originalFundingTransactionId}
                </p>
              )}

              {reassignToUid && (
                <p className="mt-2 break-all">
                  <strong>Reassign to:</strong> {reassignToUid}
                </p>
              )}
            </div>

            <p className="text-xs text-rose-700">
              Reserved funds in holds are never affected. The original funding
              record is preserved and a permanent debit record is created.
            </p>

            <div className="mt-5 flex gap-3">
              <button
                onClick={() => setDebitConfirming(false)}
                disabled={debitSubmitting}
                className="flex-1 rounded-xl border border-slate-200 py-3 text-sm font-bold text-slate-600"
              >
                Cancel
              </button>

              <button
                onClick={submitDebit}
                disabled={debitSubmitting}
                className="flex-1 rounded-xl bg-rose-600 py-3 text-sm font-bold text-white disabled:opacity-50"
              >
                {debitSubmitting ? "Processing…" : "Confirm debit"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
        >
          <AlertCircle size={17} className="mt-0.5 shrink-0" />
          {error}
        </div>
      )}

      {/* Success Message */}
      {success && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
        >
          <CheckCircle2 size={17} className="mt-0.5 shrink-0" />
          {success}
        </div>
      )}
    </div>
  );
}