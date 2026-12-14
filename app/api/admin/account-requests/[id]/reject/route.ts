import { NextResponse } from "next/server";
import { Resend } from "resend";
import { FieldValue } from "firebase-admin/firestore";
import { requireAdmin } from "@/lib/server/admin-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const resend = new Resend(process.env.RESEND_API_KEY);

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[char];
  });
}

/**
 * Rejects an account request. A written reason is mandatory — it is recorded on
 * the request for the audit trail and emailed to the applicant so they know why
 * their request was declined. The submitted ID document is kept on file.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const access = await requireAdmin(request);

  if (!access.ok) {
    return NextResponse.json(
      { error: access.message },
      { status: access.status },
    );
  }

  const { id } = await params;

  if (!id || typeof id !== "string" || id.length > 128) {
    return NextResponse.json(
      { error: "A valid account request identifier is required." },
      { status: 400 },
    );
  }

  let body: { reviewNote?: unknown } = {};

  try {
    const parsed = await request.json();
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      body = parsed;
    }
  } catch {
    // A body is required so the body is validated below.
  }

  const reviewNote =
    typeof body.reviewNote === "string"
      ? body.reviewNote.trim().slice(0, 500)
      : "";

  // A reason is mandatory so the applicant always receives an explanation.
  if (!reviewNote) {
    return NextResponse.json(
      { error: "Enter the reason for rejecting this account request." },
      { status: 400 },
    );
  }

  if (
    !process.env.RESEND_API_KEY ||
    !process.env.EMAIL_FROM ||
    !process.env.APP_URL
  ) {
    return NextResponse.json(
      { error: "Email service is not configured." },
      { status: 500 },
    );
  }

  try {
    const ref = access.db.collection("accountRequests").doc(id);
    const snap = await ref.get();

    if (!snap.exists) {
      return NextResponse.json(
        { error: "The account request could not be found." },
        { status: 404 },
      );
    }

    const data = snap.data() ?? {};

    if (typeof data.status === "string" && data.status === "approved") {
      return NextResponse.json(
        { error: "An approved request cannot be rejected." },
        { status: 409 },
      );
    }

    const email = typeof data.email === "string" ? data.email.trim() : "";

    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return NextResponse.json(
        { error: "The account request does not contain a valid email." },
        { status: 400 },
      );
    }

    const governmentName =
      typeof data.governmentName === "string" ? data.governmentName.trim() : "";

    // Notify the applicant before flipping the status, so a request is only
    // rejected once the reason has actually been delivered.
    const loginUrl = new URL("/", process.env.APP_URL).toString();
    const logoUrl = new URL(
      "/apple-touch-icon.png",
      process.env.APP_URL,
    ).toString();

    const greeting = governmentName
      ? `Dear ${escapeHtml(governmentName)},`
      : "Hello,";
    const safeReason = escapeHtml(reviewNote);

    const { error } = await resend.emails.send({
      from: process.env.EMAIL_FROM,
      to: [email],
      subject: "Update on your QFS Account Request - Qfstier-4bwallet",
      html: `
        <!DOCTYPE html>
        <html>
        <body style="margin:0;padding:30px 12px;background:#080d1c;font-family:Arial,sans-serif;color:#ffffff;">
          <div style="max-width:620px;margin:auto;background:#101a30;border:1px solid #263858;border-radius:14px;overflow:hidden;">
            <div style="padding:30px 24px;text-align:center;background:#101a30;">
              <img
                src="${logoUrl}"
                alt="Qfstier-4bwallet"
                width="72"
                height="72"
                style="display:inline-block;width:72px;height:72px;border-radius:16px;"
              />
              <h1 style="color:#40d9ee;letter-spacing:3px;font-size:25px;margin:16px 0 0;">
                QFSTIER-4BWALLET
              </h1>
              <p style="color:#a5b4cc;letter-spacing:4px;font-size:12px;margin:6px 0 0;">
                ACCOUNT REQUEST UPDATE
              </p>
            </div>

            <div style="padding:28px 25px;">
              <h2 style="font-size:22px;margin:0 0 14px;">Your account request was not approved</h2>

              <p style="color:#cbd5e1;line-height:1.8;">${greeting}</p>

              <p style="color:#cbd5e1;line-height:1.8;">
                Thank you for your interest in Qfstier-4bwallet. After reviewing the
                details you submitted through our "Find Your QFS Account" form, we
                are unable to approve your account request at this time.
              </p>

              <div style="padding:16px 18px;background:#182641;border-radius:9px;margin:22px 0;border-left:3px solid #f06a6a;">
                <p style="margin:0 0 6px;color:#a5b4cc;font-size:12px;letter-spacing:1px;text-transform:uppercase;">
                  Reason
                </p>
                <p style="margin:0;color:#f4f7fb;line-height:1.7;">${safeReason}</p>
              </div>

              <p style="color:#a5b4cc;font-size:13px;line-height:1.7;">
                If you believe this was a mistake, you are welcome to submit a new
                request with corrected information, or contact our support desk.
              </p>

              <div style="text-align:center;margin:28px 0;">
                <a href="${loginUrl}"
                   style="display:inline-block;background:#06c9df;color:#07111f;text-decoration:none;padding:14px 28px;border-radius:8px;font-weight:bold;">
                  Visit Qfstier-4bwallet
                </a>
              </div>

              <p style="color:#a5b4cc;font-size:13px;line-height:1.7;">
                Need help? Reach our 24/7 support desk at
                <a href="mailto:tickets@qfstier-4bwallet.p.tawk.email" style="color:#40d9ee;">
                  tickets@qfstier-4bwallet.p.tawk.email
                </a>.
              </p>
            </div>

            <div style="padding:24px;text-align:center;background:#0b1426;border-top:1px solid #263858;">
              <strong style="color:#40d9ee;">Qfstier-4bwallet</strong>
              <p style="color:#a5b4cc;font-size:12px;line-height:1.7;">
                Quantum Cryptographic Asset Management &amp; Institutional Banking System<br/>
                End-to-End 256-Bit Cryptographic Security
              </p>
              <p style="color:#8290a8;font-size:11px;">
                © 2026 Qfstier-4bwallet. All rights reserved.
              </p>
            </div>
          </div>
        </body>
        </html>
      `,
    });

    if (error) {
      console.error("Resend delivery error:", error);

      return NextResponse.json(
        { error: "We couldn't email the rejection notice. Please try again." },
        { status: 502 },
      );
    }

    await ref.set(
      {
        status: "rejected",
        reviewNote,
        rejectedAt: FieldValue.serverTimestamp(),
        rejectionNotifiedAt: FieldValue.serverTimestamp(),
        reviewedBy: access.adminUid,
      },
      { merge: true },
    );

    await access.db.collection("adminAuditLogs").add({
      action: "admin_account_request_reject",
      adminUid: access.adminUid,
      targetRequestId: id,
      targetEmail: email,
      reviewNote,
      createdAt: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({
      success: true,
      message: `Request rejected and ${email} was notified.`,
    });
  } catch (error) {
    console.error("Failed to reject account request:", error);

    return NextResponse.json(
      { error: "We couldn't reject the account request." },
      { status: 500 },
    );
  }
}
