
"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Mail,
  UserRound,
} from "lucide-react";
import {
  signInWithCustomToken,
  signInWithEmailAndPassword,
  reload,
  signOut,
} from "firebase/auth";
import { getFirebaseClients } from "@/lib/firebase/client";
import { Brand } from "@/components/brand";

function firebaseMessage(error: unknown) {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String(error.code)
      : "";

  const messages: Record<string, string> = {
    "auth/invalid-credential":
      "The email or password is incorrect. Please try again.",
    "auth/user-not-found":
      "No account was found for this email address.",
    "auth/wrong-password":
      "The email or password is incorrect. Please try again.",
    "auth/email-already-in-use":
      "An account with this email already exists. Please sign in instead.",
    "auth/invalid-email":
      "Please enter a valid email address.",
    "auth/weak-password":
      "Choose a stronger password with at least 8 characters.",
    "auth/too-many-requests":
      "Too many attempts. Please wait a little while and try again.",
    "auth/network-request-failed":
      "We couldn't reach Firebase. Check your connection and try again.",
  };

  if (error instanceof Error && !code) return error.message;

  return messages[code] ??
    "We couldn't complete that request. Please try again.";
}

function isStaleBundleError(error: unknown) {
  return (
    error instanceof Error &&
    /has not been registered yet/i.test(error.message)
  );
}

function Field({
  label,
  icon,
  children,
  id,
  className = "",
}: {
  label: string;
  icon: ReactNode;
  children: ReactNode;
  id: string;
  className?: string;
}) {
  return (
    <div className={`block min-w-0 ${className}`}>
      <label
        className="mb-1.5 block text-[9px] font-extrabold tracking-[0.06em] text-slate-200 sm:text-[10px]"
        htmlFor={id}
      >
        {label}
      </label>

      <span className="relative block">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
        >
          {icon}
        </span>

        {children}
      </span>
    </div>
  );
}

export function AuthForm() {
  const inputClass =
    "auth-input min-h-10 w-full rounded-lg pl-9 pr-3 text-[11px] sm:text-[12px]";

  const router = useRouter();

  const [pending, setPending] = useState(false);

  const [message, setMessage] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  const [showPassword, setShowPassword] = useState(false);

  // Forgot-password panel state.
  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetPending, setResetPending] = useState(false);
  const [resetMessage, setResetMessage] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  const [verificationNotice, setVerificationNotice] = useState<{
    type: "success" | "error";
    title: string;
    text: string;
  } | null>(null);

  // Surface the outcome of the email-verification redirect (?verification=...).
  // Kept in its own state so it never conflicts with form submit messages.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("verification");

    if (!status) return;

    const notices: Record<
      string,
      { type: "success" | "error"; title: string; text: string }
    > = {
      success: {
        type: "success",
        title: "Email verified successfully",
        text: "Your email address has been confirmed. You can now sign in to your account.",
      },
      expired: {
        type: "error",
        title: "Verification link expired",
        text: "This verification link has expired. Please sign in and request a new verification email.",
      },
      invalid: {
        type: "error",
        title: "Invalid verification link",
        text: "This verification link is invalid or has already been used.",
      },
      error: {
        type: "error",
        title: "Verification failed",
        text: "We couldn't verify your email address. Please try again.",
      },
    };

    const notice = notices[status];

    if (notice) {
      setVerificationNotice(notice);
    }

    // Remove the parameter so the notice isn't repeated on refresh.
    params.delete("verification");
    const query = params.toString();

    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${query ? `?${query}` : ""}`
    );
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setPending(true);
    setMessage(null);
    setVerificationNotice(null);

    const form = new FormData(event.currentTarget);

    const identifier = String(form.get("identifier") ?? "").trim();

    try {
      const { auth } = getFirebaseClients();

      // ==========================================
      // LOGIN PROCESS
      // ==========================================

      const password = String(form.get("password") ?? "");

      if (identifier.includes("@")) {
        await signInWithEmailAndPassword(
          auth,
          identifier.toLowerCase(),
          password
        );
      } else {
        if (!/^[A-Za-z0-9_]{3,30}$/.test(identifier)) {
          setMessage({
            type: "error",
            text: "Enter a valid username (3–30 letters, numbers, or underscores) or email address.",
          });
          return;
        }

        const response = await fetch("/api/auth/username-login", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            identifier,
            password,
          }),
        });

        const result = (await response.json().catch(() => null)) as
          | {
              customToken?: string;
              email?: string;
              error?: string;
              reason?: string;
            }
          | null;

        if (
          !response.ok ||
          (!result?.customToken && !result?.email)
        ) {
          const detail = result?.reason
            ? ` (${result.reason})`
            : "";

          setMessage({
            type: "error",
            text: `${
              result?.error ??
              "The username or password is incorrect. Please try again."
            }${detail}`,
          });

          return;
        }

        if (result.customToken) {
          await signInWithCustomToken(
            auth,
            result.customToken
          );
        } else if (result.email) {
          await signInWithEmailAndPassword(
            auth,
            result.email,
            password
          );
        }
      }

      // ==========================================
      // EMAIL VERIFICATION CHECK
      // ==========================================

      const signedInUser = auth.currentUser;

      if (!signedInUser) {
        setMessage({
          type: "error",
          text: "Unable to confirm your account. Please try again.",
        });

        return;
      }

      await reload(signedInUser);

      if (!signedInUser.emailVerified) {
        await signOut(auth);

        setMessage({
          type: "error",
          text: "Please verify your email address before accessing your QFS dashboard. Check your inbox for the verification email.",
        });

        return;
      }

      // ==========================================
      // REDIRECT AFTER SUCCESSFUL VERIFICATION
      // ==========================================

      const next = new URLSearchParams(
        window.location.search
      ).get("next");

      router.push(
        next === "/dashboard/security"
          ? next
          : "/dashboard"
      );

      return;
    } catch (error) {
      if (
        isStaleBundleError(error) &&
        sessionStorage.getItem("qfs-stale-bundle-reload") !== "1"
      ) {
        sessionStorage.setItem(
          "qfs-stale-bundle-reload",
          "1"
        );

        setMessage({
          type: "error",
          text: "Secure services didn't finish loading on this page. Refreshing to load the latest version…",
        });

        window.location.reload();
        return;
      }

      setMessage({
        type: "error",
        text: firebaseMessage(error),
      });
    } finally {
      setPending(false);
    }
  }

  // Requests a branded password-reset email for the provided address.
  async function handleResetRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (resetPending) return;

    const email = resetEmail.trim().toLowerCase();

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      setResetMessage({
        type: "error",
        text: "Please enter a valid email address.",
      });
      return;
    }

    setResetPending(true);
    setResetMessage(null);

    try {
      const response = await fetch("/api/auth/request-password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      const result = (await response.json().catch(() => null)) as
        | { message?: string; error?: string }
        | null;

      if (!response.ok) {
        throw new Error(
          result?.error ||
            "We couldn't send the reset link. Please try again.",
        );
      }

      setResetMessage({
        type: "success",
        text:
          result?.message ||
          "If an account exists for that email, a password reset link is on its way.",
      });
      setResetEmail("");
    } catch (error) {
      setResetMessage({
        type: "error",
        text:
          error instanceof Error
            ? error.message
            : "Something went wrong. Please try again.",
      });
    } finally {
      setResetPending(false);
    }
  }

  // Forgot-password view: replaces the sign-in form with a compact reset
  // request form, keeping the user inside the existing auth card.
  if (forgotMode) {
    return (
      <form className="mt-5 space-y-3.5" onSubmit={handleResetRequest}>
        <div className="rounded-xl border border-cyan-300/20 bg-cyan-300/5 px-4 py-3">
          <p className="text-[12px] font-extrabold text-cyan-100">
            Reset your password
          </p>
          <p className="mt-1 text-[10px] leading-relaxed text-cyan-200/80">
            Enter the email address linked to your account and we&apos;ll send
            you a secure reset link.
          </p>
        </div>

        <Field id="resetEmail" label="EMAIL ADDRESS" icon={<Mail size={14} />}>
          <input
            autoComplete="email"
            className={inputClass}
            id="resetEmail"
            name="resetEmail"
            onChange={(event) => setResetEmail(event.target.value)}
            placeholder="Enter your account email"
            required
            type="email"
            value={resetEmail}
          />
        </Field>

        {resetMessage && (
          <p
            aria-live="polite"
            className={`rounded-lg border px-3 py-2.5 text-[10px] leading-relaxed ${
              resetMessage.type === "error"
                ? "border-rose-300/25 bg-rose-300/10 text-rose-100"
                : "border-emerald-300/25 bg-emerald-300/10 text-emerald-100"
            }`}
            role={resetMessage.type === "error" ? "alert" : "status"}
          >
            {resetMessage.text}
          </p>
        )}

        <button
          className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-500 px-4 text-[11px] font-extrabold text-white shadow-lg shadow-cyan-500/25 transition hover:brightness-110 disabled:cursor-wait disabled:opacity-70"
          disabled={resetPending}
          type="submit"
        >
          {resetPending ? (
            <LoaderCircle aria-hidden="true" className="animate-spin" size={15} />
          ) : null}
          {resetPending ? "Sending…" : "Send reset link"}
        </button>

        <button
          className="block w-full text-center text-[10px] font-bold text-slate-300 transition hover:text-white"
          onClick={() => {
            setForgotMode(false);
            setResetMessage(null);
          }}
          type="button"
        >
          ← Back to sign in
        </button>
      </form>
    );
  }

  return (
    <>
      {verificationNotice && (
        <div
          aria-live="polite"
          className={`mt-5 flex items-start gap-3 rounded-xl border p-4 text-left ${
            verificationNotice.type === "success"
              ? "border-emerald-400/30 bg-emerald-400/10"
              : "border-rose-400/30 bg-rose-400/10"
          }`}
          role={verificationNotice.type === "success" ? "status" : "alert"}
        >
          {verificationNotice.type === "success" ? (
            <CheckCircle2
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-emerald-300"
              size={20}
            />
          ) : (
            <AlertCircle
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-rose-300"
              size={20}
            />
          )}

          <div className="min-w-0">
            <p
              className={`text-[12px] font-extrabold leading-snug sm:text-[13px] ${
                verificationNotice.type === "success"
                  ? "text-emerald-100"
                  : "text-rose-100"
              }`}
            >
              {verificationNotice.title}
            </p>

            <p
              className={`mt-1 text-[10px] leading-relaxed sm:text-[11px] ${
                verificationNotice.type === "success"
                  ? "text-emerald-200/90"
                  : "text-rose-200/90"
              }`}
            >
              {verificationNotice.text}
            </p>
          </div>
        </div>
      )}

      <form className="mt-5 space-y-3.5" onSubmit={handleSubmit}>
      <Field
        id="loginIdentifier"
        label="USERNAME OR EMAIL"
        icon={<UserRound size={14} />}
      >
        <input
          autoComplete="username"
          className={inputClass}
          id="loginIdentifier"
          name="identifier"
          placeholder="Enter your username or email"
          required
          type="text"
        />
      </Field>

      <Field
        id="loginPassword"
        label="PASSWORD"
        icon={<LockKeyhole size={14} />}
      >
        <input
          autoComplete="current-password"
          className={`${inputClass} pr-11`}
          id="loginPassword"
          name="password"
          placeholder="Enter your password"
          required
          type={showPassword ? "text" : "password"}
        />

        <button
          type="button"
          aria-label={showPassword ? "Hide password" : "Show password"}
          aria-pressed={showPassword}
          onClick={() => setShowPassword((visible) => !visible)}
          className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-all duration-200 hover:bg-white/10 hover:text-white active:scale-95 active:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
        >
          {showPassword ? (
            <EyeOff aria-hidden="true" size={17} />
          ) : (
            <Eye aria-hidden="true" size={17} />
          )}
        </button>
      </Field>

      <div className="-mt-1 flex justify-end">
        <button
          className="text-[10px] font-bold text-cyan-300 transition hover:text-cyan-200"
          onClick={() => {
            setForgotMode(true);
            setResetMessage(null);
            setResetEmail("");
          }}
          type="button"
        >
          Forgot password?
        </button>
      </div>

      {message && (
        <p
          aria-live="polite"
          className={`rounded-lg border px-3 py-2.5 text-[10px] leading-relaxed ${
            message.type === "error"
              ? "border-rose-300/25 bg-rose-300/10 text-rose-100"
              : "border-emerald-300/25 bg-emerald-300/10 text-emerald-100"
          }`}
          role={message.type === "error" ? "alert" : "status"}
        >
          {message.text}
        </p>
      )}

      <button
        className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-violet-600 to-indigo-500 px-4 text-[11px] font-extrabold text-white shadow-lg shadow-violet-600/30 transition hover:brightness-110 disabled:cursor-wait disabled:opacity-70"
        disabled={pending}
        type="submit"
      >
        {pending ? (
          <LoaderCircle
            aria-hidden="true"
            className="animate-spin"
            size={15}
          />
        ) : null}

        {pending ? "Please wait..." : "Sign In"}

        {!pending && (
          <span aria-hidden="true">→</span>
        )}
      </button>

      <p className="text-center text-[10px] text-slate-300">
        Don&apos;t have an account?{" "}
        <Link
          className="bg-gradient-to-r from-[#05dce9] to-[#43a8ff] bg-clip-text font-extrabold text-transparent"
          href="/register"
        >
          Find your account
        </Link>
      </p>
      </form>
    </>
  );
}

export function AuthCard() {
  return (
    <main className="auth-page flex min-h-screen flex-col px-4 py-6 sm:px-6 sm:py-8">
      <div className="mx-auto flex w-full max-w-[980px] items-center justify-between gap-4 text-[11px] text-slate-500 sm:text-[12px]">
        <Link
          className="shrink-0 font-semibold transition hover:text-slate-800"
          href="/"
        >
          ← &nbsp;Back to Home
        </Link>

        <span className="text-right font-semibold">
          New to QFS?{" "}

          <Link
            className="bg-gradient-to-r from-[#05dce9] to-[#43a8ff] bg-clip-text font-extrabold text-transparent"
            href="/register"
          >
            Find your account →
          </Link>
        </span>
      </div>

      <section
        aria-labelledby="auth-title"
        className="auth-card mx-auto my-auto w-full max-w-[440px] rounded-[20px] px-6 py-7 sm:px-8 sm:py-8"
      >
        <div className="flex justify-center">
          <Brand />
        </div>

        <h1
          className="mt-5 text-center text-[21px] font-black tracking-tight text-white sm:text-[24px]"
          id="auth-title"
        >
          Sign in to your QFS account
        </h1>

        <p className="mt-2 text-center text-[10px] text-slate-300 sm:text-[11px]">
          Access your crypto balances, institutional vault & transactions
        </p>

        <AuthForm />
      </section>

      <p className="mx-auto mt-6 max-w-[600px] text-center text-[9px] leading-relaxed text-slate-500">
        Wallet connections and transfers are not active on this preview.
      </p>
    </main>
  );
}
