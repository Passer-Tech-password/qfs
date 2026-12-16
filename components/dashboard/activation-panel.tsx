"use client";

import { useMemo, useState } from "react";
import {
  Zap,
  X,
  Wallet,
  LoaderCircle,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
} from "lucide-react";
import { ConnectWalletModal } from "@/components/dashboard/connect-wallet-modal";
import { useDepositAddresses } from "@/lib/firebase/deposit-addresses";
import { useUserProfile } from "@/lib/hooks/use-user-profile";
import { getFirebaseClients } from "@/lib/firebase/client";

/**
 * Dashboard activation entry point for every member. The button opens a popup
 * offering two paths: connect a Web3 wallet, or redeem the administrator-
 * configured XRP amount to activate the account.
 */
export function ActivationPanel() {
  const { profile } = useUserProfile();
  const { addresses } = useDepositAddresses();

  const [open, setOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [copied, setCopied] = useState(false);

  const activated = profile?.activationStatus === "activated";
  const xrpAmount = profile?.xrpRedeemAmount?.trim() ?? "";

  const xrpAddress = useMemo(
    () => addresses.find((a) => a.symbol?.toUpperCase() === "XRP") ?? null,
    [addresses],
  );

  function close() {
    setOpen(false);
    setError(null);
    setSubmitted(false);
  }

  async function submitRedemption() {
    if (submitting) return;

    setSubmitting(true);
    setError(null);

    try {
      const { auth } = getFirebaseClients();
      const user = auth.currentUser;

      if (!user) throw new Error("Please sign in again.");

      const token = await user.getIdToken();

      const response = await fetch("/api/wallet/activation", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ address: xrpAddress?.address ?? "" }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(
          data.error || "Could not submit your activation request.",
        );
      }

      setSubmitted(true);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not submit your activation request.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function copyAddress() {
    if (!xrpAddress) return;

    try {
      await navigator.clipboard.writeText(xrpAddress.address);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access may be unavailable; the address is still shown.
    }
  }

  return (
    <>
      <section className="dash-card mt-5 flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-amber-50 text-amber-600">
            <Zap size={21} />
          </span>
          <div>
            <p className="font-bold text-slate-900">Account Activation</p>
            <p className="text-[12.5px] text-slate-500">
              {activated
                ? "Your account is activated."
                : "Activate your account to redeem your Birth Certificate bonds/payouts"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span
            className={`rounded-full px-3 py-1 text-[11px] font-bold ${
              activated
                ? "bg-emerald-50 text-emerald-700"
                : "bg-amber-50 text-amber-700"
            }`}
          >
            {activated ? "Activated" : "Not activated"}
          </span>

          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-[12.5px] font-bold text-white transition hover:bg-indigo-700"
          >
            <Zap size={15} /> Activation
          </button>
        </div>
      </section>

      {open && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center p-0 sm:items-center sm:p-4">
          <div
            className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm"
            onClick={close}
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-label="Account activation"
            className="relative w-full max-w-[480px] overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-amber-50 text-amber-600">
                  <Zap size={19} />
                </span>
                <div>
                  <h3 className="text-[16px] font-bold text-slate-900">
                    Activate your account
                  </h3>
                  <p className="text-[11.5px] text-slate-500">
                    Connect a wallet or redeem with XRP to activate.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Close"
                className="grid h-9 w-9 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 px-5 py-5">
              {activated ? (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-[12.5px] text-emerald-700">
                  <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
                  Your account is already activated. No further action is
                  required.
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      Redeem amount
                    </p>
                    <p className="mt-1 text-[20px] font-black text-slate-900">
                      {xrpAmount ? `${xrpAmount} XRP` : "Not configured"}
                    </p>
                    {xrpAddress && (
                      <div className="mt-3">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                          XRP deposit address
                        </p>
                        <div className="mt-1 flex items-center gap-2">
                          <code className="min-w-0 flex-1 truncate rounded-lg bg-white px-2.5 py-1.5 text-[12px] text-slate-700 ring-1 ring-slate-200">
                            {xrpAddress.address}
                          </code>
                          <button
                            type="button"
                            onClick={copyAddress}
                            aria-label="Copy XRP deposit address"
                            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200 transition hover:text-indigo-600"
                          >
                            {copied ? <Check size={14} /> : <Copy size={14} />}
                          </button>
                        </div>
                        {xrpAddress.memo && (
                          <p className="mt-1.5 text-[11.5px] text-slate-500">
                            Destination tag:{" "}
                            <span className="font-semibold text-slate-700">
                              {xrpAddress.memo}
                            </span>
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-[12.5px] text-rose-700"
                    >
                      <AlertCircle size={16} className="mt-0.5 shrink-0" />
                      {error}
                    </div>
                  )}

                  {submitted && (
                    <div
                      role="status"
                      className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-[12.5px] text-emerald-700"
                    >
                      <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
                      Activation request submitted. An administrator will review
                      it shortly.
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 border-t border-slate-100 px-5 py-4 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setWalletOpen(true);
                }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-3 text-[13px] font-bold text-slate-700 transition hover:bg-slate-50"
              >
                <Wallet size={16} /> Connect Wallet
              </button>

              <button
                type="button"
                onClick={submitRedemption}
                disabled={
                  activated ||
                  submitted ||
                  submitting ||
                  !xrpAmount ||
                  Boolean(error)
                }
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-3 text-[13px] font-bold text-white transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? (
                  <LoaderCircle size={16} className="animate-spin" />
                ) : (
                  <Zap size={16} />
                )}
                Redeem with your XRP
              </button>
            </div>
          </div>
        </div>
      )}

      <ConnectWalletModal
        open={walletOpen}
        onClose={() => setWalletOpen(false)}
      />
    </>
  );
}
