"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  ShieldX,
} from "lucide-react";
import { Brand } from "@/components/brand";

type Status =
  | "form"
  | "submitting"
  | "success"
  | "invalid"
  | "expired"
  | "error";

type Message = { type: "error" | "success"; text: string } | null;

export default function ResetPasswordPage() {
  const [status, setStatus] = useState<Status>("form");
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  // Read the single-use token from the email link on mount.
  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("token");

    if (!value) {
      setStatus("invalid");
      return;
    }

    setToken(value);
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (status === "submitting") return;

    setMessage(null);

    if (password.length < 8) {
      setMessage({
        type: "error",
        text: "Choose a password with at least 8 characters.",
      });
      return;
    }

    if (password !== confirmation) {
      setMessage({
        type: "error",
        text: "Your passwords don't match. Please check and try again.",
      });
      return;
    }

    setStatus("submitting");

    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });

      const result = (await response.json().catch(() => null)) as
        | { status?: Status; error?: string }
        | null;

      if (response.ok && result?.status === "success") {
        setStatus("success");
        return;
      }

      if (result?.status === "expired") {
        setStatus("expired");
        return;
      }

      if (result?.status === "invalid") {
        setStatus("invalid");
        return;
      }

      setStatus("form");
      setMessage({
        type: "error",
        text: result?.error || "Unable to reset your password. Please try again.",
      });
    } catch {
      setStatus("form");
      setMessage({
        type: "error",
        text: "We couldn't reach the server. Check your connection and try again.",
      });
    }
  }

  const stillValid = status === "form" || status === "submitting";

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#080d1c] px-5 py-10">
      <section className="animate-modal-in w-full max-w-md rounded-2xl border border-cyan-400/20 bg-[#101a30] p-7 shadow-2xl sm:p-9">
        <div className="flex justify-center">
          <Brand />
        </div>

        {stillValid && (
          <>
            <div className="mx-auto mt-6 flex h-16 w-16 items-center justify-center rounded-full bg-cyan-400/10 text-cyan-400">
              <KeyRound aria-hidden="true" size={30} />
            </div>

            <h1 className="mt-5 text-center text-2xl font-black text-white">
              Set a new password
            </h1>

            <p className="mt-3 text-center text-sm leading-7 text-slate-300">
              Choose a new password for your Qfstier-4bwallet account.
            </p>

            <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
              <div>
                <label
                  className="mb-1.5 block text-[10px] font-extrabold tracking-[0.08em] text-slate-200"
                  htmlFor="newPassword"
                >
                  NEW PASSWORD
                </label>
                <span className="relative block">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                  >
                    <LockKeyhole size={15} />
                  </span>
                  <input
                    autoComplete="new-password"
                    className="auth-input min-h-12 w-full rounded-xl pl-10 pr-11 text-[14px]"
                    id="newPassword"
                    minLength={8}
                    name="newPassword"
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Enter new password"
                    required
                    type={showPassword ? "text" : "password"}
                    value={password}
                  />
                  <button
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white"
                    onClick={() => setShowPassword((visible) => !visible)}
                    type="button"
                  >
                    {showPassword ? <Eye size={17} /> : <EyeOff size={17} />}
                  </button>
                </span>
                <span className="mt-1.5 block text-[10px] font-medium text-slate-400">
                  Use at least 8 characters.
                </span>
              </div>

              <div>
                <label
                  className="mb-1.5 block text-[10px] font-extrabold tracking-[0.08em] text-slate-200"
                  htmlFor="confirmPassword"
                >
                  CONFIRM PASSWORD
                </label>
                <span className="relative block">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                  >
                    <LockKeyhole size={15} />
                  </span>
                  <input
                    autoComplete="new-password"
                    className="auth-input min-h-12 w-full rounded-xl pl-10 pr-4 text-[14px]"
                    id="confirmPassword"
                    minLength={8}
                    name="confirmPassword"
                    onChange={(event) => setConfirmation(event.target.value)}
                    placeholder="Re-enter new password"
                    required
                    type={showPassword ? "text" : "password"}
                    value={confirmation}
                  />
                </span>
              </div>

              {message && (
                <p
                  aria-live="polite"
                  className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-[11px] leading-relaxed ${
                    message.type === "error"
                      ? "border-rose-300/25 bg-rose-300/10 text-rose-100"
                      : "border-emerald-300/25 bg-emerald-300/10 text-emerald-100"
                  }`}
                  role={message.type === "error" ? "alert" : "status"}
                >
                  <AlertTriangle
                    aria-hidden="true"
                    className="mt-0.5 shrink-0"
                    size={14}
                  />
                  {message.text}
                </p>
              )}

              <button
                className="auth-submit inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-5 text-[14px] font-extrabold disabled:opacity-70"
                disabled={status === "submitting"}
                type="submit"
              >
                {status === "submitting" ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="animate-spin"
                    size={16}
                  />
                ) : null}
                {status === "submitting" ? "Updating…" : "Update password"}
              </button>
            </form>
          </>
        )}

        {status === "success" && (
          <>
            <div className="relative mx-auto mt-6 flex h-20 w-20 items-center justify-center">
              <span
                aria-hidden="true"
                className="absolute inset-0 animate-ping rounded-full bg-emerald-400/20"
              />
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full bg-emerald-400/10 ring-1 ring-emerald-400/30"
              />
              <CheckCircle2
                aria-hidden="true"
                className="relative text-emerald-400"
                size={44}
              />
            </div>

            <h1 className="mt-6 text-center text-2xl font-black text-emerald-400">
              Password updated
            </h1>

            <p className="mt-4 text-center text-sm leading-7 text-slate-300">
              Your password has been changed successfully. You can now sign in
              with your new password.
            </p>

            <Link
              className="mt-7 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-5 text-sm font-bold text-white transition hover:brightness-110"
              href="/login"
            >
              Go to Sign In
            </Link>
          </>
        )}

        {(status === "invalid" || status === "expired" || status === "error") && (
          <>
            <div
              className={`mx-auto mt-6 flex h-16 w-16 items-center justify-center rounded-full ${
                status === "expired"
                  ? "bg-amber-400/10 text-amber-400"
                  : "bg-rose-400/10 text-rose-400"
              }`}
            >
              {status === "expired" ? (
                <Clock aria-hidden="true" size={32} />
              ) : status === "invalid" ? (
                <ShieldX aria-hidden="true" size={32} />
              ) : (
                <AlertTriangle aria-hidden="true" size={32} />
              )}
            </div>

            <h1 className="mt-6 text-center text-2xl font-black text-white">
              {status === "expired"
                ? "Reset Link Expired"
                : status === "invalid"
                  ? "Invalid Reset Link"
                  : "Something Went Wrong"}
            </h1>

            <p className="mt-4 text-center text-sm leading-7 text-slate-300">
              {status === "expired"
                ? "This password reset link has expired. Please request a new one from the sign-in page."
                : status === "invalid"
                  ? "This password reset link is invalid or has already been used. Please request a new one from the sign-in page."
                  : "We couldn't reset your password. Please request a new reset link and try again."}
            </p>

            <Link
              className="mt-7 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 px-5 text-sm font-bold text-white transition hover:brightness-110"
              href="/login"
            >
              Back to Sign In
            </Link>
          </>
        )}

        <p className="mt-6 text-center text-[11px] text-slate-500">
          Qfstier-4bwallet · Account Security
        </p>
      </section>
    </main>
  );
}
