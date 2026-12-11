"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  Mail,
  Phone,
  IdCard,
  FileUp,
  Search,
  UserRound,
} from "lucide-react";
import { Brand } from "@/components/brand";

const ID_TYPES = [
  { value: "passport", label: "Passport" },
  { value: "national", label: "National ID" },
  { value: "drivers", label: "Driver's License" },
  { value: "permit", label: "Government Permit" },
];

function Field({
  label,
  icon,
  children,
  id,
  hint,
}: {
  label: string;
  icon: ReactNode;
  children: ReactNode;
  id: string;
  hint?: string;
}) {
  return (
    <div className="block min-w-0">
      <label
        className="mb-1.5 block text-[10px] font-extrabold tracking-[0.06em] text-slate-200 sm:text-[11px]"
        htmlFor={id}
      >
        {label}
      </label>

      <span className="relative block">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
        >
          {icon}
        </span>

        {children}
      </span>

      {hint ? (
        <span className="mt-1.5 block text-[10px] font-medium leading-relaxed text-slate-400">
          {hint}
        </span>
      ) : null}
    </div>
  );
}

export function FindAccountForm() {
  const inputClass =
    "auth-input min-h-12 w-full rounded-xl pl-11 pr-4 text-[14px]";

  const [pending, setPending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [message, setMessage] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);
  const [fileName, setFileName] = useState<string>("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) return;

    setPending(true);
    setMessage(null);

    const formElement = event.currentTarget;
    const formData = new FormData(formElement);

    const governmentName = String(formData.get("governmentName") ?? "").trim();
    const email = String(formData.get("email") ?? "")
      .trim()
      .toLowerCase();
    const phone = String(formData.get("phone") ?? "").trim();
    const idType = String(formData.get("idType") ?? "").trim();
    const idNumber = String(formData.get("idNumber") ?? "").trim();
    const idDocument = formData.get("idDocument");

    if (!governmentName || !email || !phone || !idType || !idNumber) {
      setMessage({
        type: "error",
        text: "Please enter your government-issued name, email, phone number, and government ID details.",
      });
      setPending(false);
      return;
    }

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      setMessage({
        type: "error",
        text: "Please enter a valid email address.",
      });
      setPending(false);
      return;
    }

    if (!idDocument || !(idDocument instanceof File) || idDocument.size === 0) {
      setMessage({
        type: "error",
        text: "Please upload a clear photo of your government ID document.",
      });
      setPending(false);
      return;
    }

    if (idDocument.size > 5 * 1024 * 1024) {
      setMessage({
        type: "error",
        text: "The ID document must be smaller than 5MB.",
      });
      setPending(false);
      return;
    }

    try {
      const response = await fetch("/api/account-requests", {
        method: "POST",
        body: formData,
      });

      const result = (await response.json().catch(() => null)) as {
        error?: string;
        message?: string;
      } | null;

      if (!response.ok) {
        throw new Error(
          result?.error ||
            "We couldn't submit your request. Please try again.",
        );
      }

      setSubmitted(true);
      setMessage({
        type: "success",
        text:
          result?.message ||
          "Your account request has been received and is being reviewed.",
      });
      formElement.reset();
      setFileName("");
    } catch (error) {
      setMessage({
        type: "error",
        text:
          error instanceof Error
            ? error.message
            : "We couldn't submit your request. Please try again.",
      });
    } finally {
      setPending(false);
    }
  }

  if (submitted && message?.type === "success") {
    return (
      <main className="auth-page flex min-h-screen flex-col px-4 py-6 sm:px-6 sm:py-8">
        <div className="mx-auto flex w-full max-w-[980px] items-center justify-between gap-4 text-[11px] sm:text-[12px]">
          <Link
            className="shrink-0 font-bold text-slate-300 transition hover:text-white"
            href="/"
          >
            ← &nbsp;Back to Home
          </Link>
          <span className="text-right font-semibold text-slate-300">
            Already have an account?{" "}
            <Link
              className="bg-gradient-to-r from-cyan-300 to-violet-300 bg-clip-text font-extrabold text-transparent"
              href="/login"
            >
              Sign in →
            </Link>
          </span>
        </div>

        <section className="auth-register-card mx-auto my-auto w-full max-w-[720px] rounded-2xl px-5 py-9 text-center sm:rounded-3xl sm:px-9 sm:py-12">
          <div className="flex justify-center">
            <Brand />
          </div>

          <div className="mx-auto mt-6 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-400/10 text-emerald-400">
            <CheckCircle2 aria-hidden="true" size={32} />
          </div>

          <h1 className="mt-5 text-[26px] font-black tracking-tight text-white sm:text-[30px]">
            Request Received
          </h1>

          <p className="mx-auto mt-3 max-w-md text-[13px] font-medium leading-relaxed text-slate-300 sm:text-[14px]">
            {message.text}
          </p>

          <p className="mx-auto mt-4 max-w-md text-[12px] leading-relaxed text-slate-400">
            Our team will verify your information and government ID. Once
            approved, your QFS account will be created and your login details
            will be sent to the email address you provided.
          </p>

          <div className="mt-8 space-y-3">
            <Link
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 px-5 text-sm font-bold text-white transition hover:brightness-110"
              href="/login"
            >
              Go to Sign In
            </Link>

            <Link
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-cyan-400/25 px-5 text-sm font-bold text-slate-200 transition hover:bg-white/5"
              href="/"
            >
              Back to Home
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="auth-page flex min-h-screen flex-col px-4 py-6 sm:px-6 sm:py-8">
      <div className="mx-auto flex w-full max-w-[980px] items-center justify-between gap-4 text-[11px] sm:text-[12px]">
        <Link
          className="shrink-0 font-bold text-slate-300 transition hover:text-white"
          href="/"
        >
          ← &nbsp;Back to Home
        </Link>
        <span className="text-right font-semibold text-slate-300">
          Already have an account?{" "}
          <Link
            className="bg-gradient-to-r from-cyan-300 to-violet-300 bg-clip-text font-extrabold text-transparent"
            href="/login"
          >
            Sign in →
          </Link>
        </span>
      </div>

      <section className="auth-register-card mx-auto my-auto w-full max-w-[720px] rounded-2xl px-5 py-6 sm:rounded-3xl sm:px-9 sm:py-9">
        <div className="flex justify-center">
          <Brand />
        </div>

        <h1 className="mt-5 text-center text-[26px] font-black tracking-tight text-white sm:text-[30px]">
          Find Your QFS Account
        </h1>

        <p className="mt-2 text-center text-[13px] font-medium leading-relaxed text-slate-300 sm:text-[14px]">
          Submit your details and a government-issued ID. Our team will review
          your information and create your QFS account.
        </p>

        <form
          className="auth-register-form mt-7 space-y-5"
          onSubmit={handleSubmit}
        >
          <div className="rounded-2xl border border-cyan-400/15 bg-white/[0.03] p-4 sm:p-5">
            <p className="mb-3 text-[10px] font-extrabold uppercase tracking-[0.08em] text-cyan-200 sm:text-[11px]">
              Government-Issued Name
            </p>

            <Field
              id="governmentName"
              label="FULL NAME ON YOUR ID"
              icon={<UserRound size={15} />}
              hint="Enter your name exactly as it appears on your government ID. This name becomes your account username."
            >
              <input
                autoComplete="name"
                className={inputClass}
                id="governmentName"
                maxLength={120}
                name="governmentName"
                placeholder="Enter your name as shown on your ID"
                required
                type="text"
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
            <Field
              id="email"
              label="EMAIL ADDRESS"
              icon={<Mail size={15} />}
            >
              <input
                autoComplete="email"
                className={inputClass}
                id="email"
                name="email"
                placeholder="Enter your email"
                required
                type="email"
              />
            </Field>

            <Field
              id="phone"
              label="PHONE NUMBER"
              icon={<Phone size={15} />}
            >
              <input
                autoComplete="tel"
                className={inputClass}
                id="phone"
                maxLength={24}
                name="phone"
                placeholder="Enter your phone number"
                required
                type="tel"
              />
            </Field>

            <Field
              id="idType"
              label="GOVERNMENT ID TYPE"
              icon={<IdCard size={15} />}
            >
              <select
                className={inputClass}
                id="idType"
                name="idType"
                required
              >
                <option value="">Select ID type…</option>
                {ID_TYPES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </Field>

            <Field
              id="idNumber"
              label="GOVERNMENT ID NUMBER"
              icon={<IdCard size={15} />}
            >
              <input
                className={inputClass}
                id="idNumber"
                maxLength={60}
                name="idNumber"
                placeholder="Enter your ID number"
                required
              />
            </Field>
          </div>

          <div className="block min-w-0">
            <label
              className="mb-1.5 block text-[10px] font-extrabold tracking-[0.06em] text-slate-200 sm:text-[11px]"
              htmlFor="idDocument"
            >
              GOVERNMENT ID DOCUMENT
            </label>

            <label
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-dashed border-cyan-400/30 bg-cyan-400/5 px-4 text-[13px] text-slate-300 transition hover:bg-cyan-400/10"
              htmlFor="idDocument"
            >
              <FileUp size={18} className="shrink-0 text-cyan-300" />
              <span className="min-w-0 flex-1 truncate">
                {fileName || "Upload a clear photo of your ID (JPG or PNG, max 5MB)"}
              </span>
            </label>

            <input
              id="idDocument"
              name="idDocument"
              accept="image/jpeg,image/png"
              required
              type="file"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                setFileName(file ? file.name : "");
              }}
            />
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
              {message.type === "error" ? (
                <AlertCircle size={14} className="mt-0.5 shrink-0" />
              ) : (
                <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
              )}
              <span>{message.text}</span>
            </p>
          )}

          <button
            className="auth-submit inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-5 text-[14px] font-extrabold text-white disabled:cursor-wait disabled:opacity-70"
            disabled={pending}
            type="submit"
          >
            {pending ? (
              <LoaderCircle
                aria-hidden="true"
                className="animate-spin"
                size={16}
              />
            ) : (
              <Search size={16} aria-hidden="true" />
            )}

            {pending ? "Processing…" : "Find"}
          </button>

          <p className="text-center text-[11px] font-medium text-slate-400">
            By submitting, you confirm that the information and document
            provided are accurate and belong to you.
          </p>
        </form>
      </section>
    </main>
  );
}
