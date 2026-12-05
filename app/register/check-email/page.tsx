import Link from "next/link";
import { MailCheck } from "lucide-react";

export default async function CheckEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string | string[] }>;
}) {
  const params = await searchParams;

  const email =
    typeof params.email === "string" ? params.email.trim() : "";

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#080d1c] px-5 py-10">
      <section
        className="animate-modal-in w-full max-w-md rounded-2xl border border-cyan-400/20 bg-[#101a30] p-7 text-center shadow-2xl sm:p-9"
        role="status"
      >
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-cyan-400/10 text-cyan-400">
          <MailCheck aria-hidden="true" size={32} />
        </div>

        <h1 className="mt-6 text-2xl font-black text-white">
          Check your email
        </h1>

        <p className="mt-4 text-sm leading-7 text-slate-300">
          Your Qfstier-4bwallet account has been created. We&apos;ve sent a
          verification link{" "}
          {email ? (
            <>
              to <span className="break-all font-semibold text-white">{email}</span>
            </>
          ) : (
            "to your registered email address"
          )}
          . Open the email and click the verification button to activate your
          account.
        </p>

        <div className="mt-6 rounded-xl border border-cyan-400/20 bg-cyan-400/5 p-4 text-xs leading-6 text-cyan-200">
          Can&apos;t find the email? Check your spam or junk folder. The
          verification link expires in 24 hours.
        </div>

        <div className="mt-7 space-y-3">
          <Link
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 px-5 text-sm font-bold text-white transition hover:brightness-110"
            href="/login"
          >
            Go to Sign In
          </Link>

          <Link
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-cyan-400/25 px-5 text-sm font-bold text-slate-200 transition hover:bg-white/5"
            href="/register"
          >
            Back to Registration
          </Link>
        </div>

        <p className="mt-6 text-[11px] text-slate-500">
          Qfstier-4bwallet · Account Verification
        </p>
      </section>
    </main>
  );
}
