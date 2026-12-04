"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  LoaderCircle,
  LogOut,
  MailCheck,
  ShieldX,
} from "lucide-react";
import { getFirebaseClients } from "@/lib/firebase/client";

type Status =
  | "gate"
  | "verifying"
  | "success"
  | "invalid"
  | "expired"
  | "error";

const REDIRECT_SECONDS = 4;

export default function VerifyEmailPage() {
  const router = useRouter();
  const [status, setStatus] = useState<Status>("gate");
  const [countdown, setCountdown] = useState(REDIRECT_SECONDS);
  const started = useRef(false);

  // Verify the token from the email link as soon as the page mounts.
  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const token = new URLSearchParams(window.location.search).get("token");

    if (!token) {
      setStatus("gate");
      return;
    }

    setStatus("verifying");

    (async () => {
      try {
        const response = await fetch(
          `/api/auth/verify-email?token=${encodeURIComponent(token)}`,
          {
            headers: { Accept: "application/json" },
            cache: "no-store",
          },
        );

        const data = (await response.json().catch(() => null)) as
          | { status?: Status }
          | null;

        const result = data?.status;

        if (result === "success") {
          setStatus("success");
          return;
        }

        if (result === "expired") {
          setStatus("expired");
          return;
        }

        if (result === "invalid") {
          setStatus("invalid");
          return;
        }

        setStatus("error");
      } catch {
        setStatus("error");
      }
    })();
  }, []);

  // After a successful verification, redirect to sign-in with a countdown.
  useEffect(() => {
    if (status !== "success") return;

    const interval = window.setInterval(() => {
      setCountdown((value) => (value > 0 ? value - 1 : value));
    }, 1000);

    const timeout = window.setTimeout(() => {
      router.replace("/login");
    }, REDIRECT_SECONDS * 1000);

    return () => {
      window.clearInterval(interval);
      window.clearTimeout(timeout);
    };
  }, [status, router]);

  async function handleSignOut() {
    try {
      await signOut(getFirebaseClients().auth);
    } finally {
      router.replace("/login");
    }
  }

  const role =
    status === "verifying" || status === "success"
      ? "status"
      : status === "gate"
        ? undefined
        : "alert";

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#080d1c] px-5 py-10">
      <section
        className="animate-modal-in w-full max-w-md rounded-2xl border border-cyan-400/20 bg-[#101a30] p-7 text-center shadow-2xl sm:p-9"
        role={role}
      >
        {status === "verifying" && (
          <>
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-cyan-400/10 text-cyan-400">
              <LoaderCircle
                aria-hidden="true"
                className="animate-spin"
                size={32}
              />
            </div>

            <h1 className="mt-6 text-2xl font-black text-white">
              Verifying your email…
            </h1>

            <p className="mt-4 text-sm leading-7 text-slate-300">
              Please hold on while we confirm your email address. This only
              takes a moment.
            </p>

            <div
              aria-hidden="true"
              className="mx-auto mt-6 h-1.5 w-40 overflow-hidden rounded-full bg-cyan-400/10"
            >
              <div className="h-full w-1/2 animate-pulse rounded-full bg-cyan-400" />
            </div>
          </>
        )}

        {status === "success" && (
          <>
            <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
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

            <h1 className="mt-6 text-2xl font-black text-emerald-400">
              Email Verified!
            </h1>

            <p className="mt-4 text-sm leading-7 text-slate-300">
              Your email address has been successfully confirmed. Your
              Qfstier-4bwallet account is now fully activated.
            </p>

            <div className="mt-6 flex items-center justify-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/5 px-4 py-3 text-xs font-semibold text-emerald-200">
              <LoaderCircle
                aria-hidden="true"
                className="animate-spin text-emerald-300"
                size={14}
              />
              Redirecting to sign in in {countdown}s…
            </div>

            <Link
              className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-5 text-sm font-bold text-white transition hover:brightness-110"
              href="/login"
            >
              Go to Sign In
            </Link>
          </>
        )}

        {(status === "invalid" || status === "expired" || status === "error") && (
          <>
            <div
              className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${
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

            <h1 className="mt-6 text-2xl font-black text-white">
              {status === "expired"
                ? "Verification Link Expired"
                : status === "invalid"
                  ? "Invalid Verification Link"
                  : "Verification Failed"}
            </h1>

            <p className="mt-4 text-sm leading-7 text-slate-300">
              {status === "expired"
                ? "This verification link has expired. Sign in and request a new verification email to continue."
                : status === "invalid"
                  ? "This verification link is invalid or has already been used. Please sign in and request a new verification email."
                  : "We couldn't verify your email address. Please try again or request a new verification email."}
            </p>

            <Link
              className="mt-7 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 px-5 text-sm font-bold text-white transition hover:brightness-110"
              href="/login"
            >
              Back to Sign In
            </Link>
          </>
        )}

        {status === "gate" && (
          <>
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-cyan-400/10 text-cyan-400">
              <MailCheck aria-hidden="true" size={32} />
            </div>

            <h1 className="mt-6 text-2xl font-black text-white">
              Verify Your Email
            </h1>

            <p className="mt-4 text-sm leading-7 text-slate-300">
              Your Qfstier-4bwallet account requires email verification
              before you can access your dashboard.
            </p>

            <p className="mt-4 text-sm leading-7 text-slate-400">
              Please open the verification message sent to your registered
              email address and click the Verify Email Address button.
            </p>

            <div className="mt-6 rounded-xl border border-cyan-400/20 bg-cyan-400/5 p-4 text-xs leading-6 text-cyan-200">
              Your verification link expires after 24 hours.
              Check your spam or junk folder if you cannot find the message.
            </div>

            <button
              className="mt-7 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 px-5 text-sm font-bold text-white transition hover:brightness-110"
              onClick={handleSignOut}
              type="button"
            >
              <LogOut aria-hidden="true" size={16} />
              Return to Sign In
            </button>
          </>
        )}

        <p className="mt-6 text-[11px] text-slate-500">
          Qfstier-4bwallet · Account Security
        </p>
      </section>
    </main>
  );
}
