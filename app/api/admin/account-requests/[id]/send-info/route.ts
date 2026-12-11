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
 * Emails the generated login credentials for an approved account request to
 * the member's address. The username and password are generated when the
 * administrator creates the account; this action only delivers them.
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
    const email = typeof data.email === "string" ? data.email.trim() : "";
    const status = typeof data.status === "string" ? data.status : "";
    const username =
      typeof data.generatedUsername === "string" ? data.generatedUsername : "";
    const password =
      typeof data.generatedPassword === "string" ? data.generatedPassword : "";

    if (status !== "approved") {
      return NextResponse.json(
        { error: "Create the QFS account before sending login details." },
        { status: 409 },
      );
    }

    if (!email || !username || !password) {
      return NextResponse.json(
        {
          error:
            "The login credentials are missing. Create the QFS account again.",
        },
        { status: 409 },
      );
    }

    const loginUrl = new URL("/login", process.env.APP_URL).toString();
    const logoUrl = new URL(
      "/apple-touch-icon.png",
      process.env.APP_URL,
    ).toString();

    const safeEmail = escapeHtml(email);
    const safeUsername = escapeHtml(username);
    const safePassword = escapeHtml(password);

    const { error } = await resend.emails.send({
      from: process.env.EMAIL_FROM,
      to: [email],
      subject: "Your QFS Account Login Details - Qfstier-4bwallet",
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
                ACCOUNT CREATED
              </p>
            </div>

            <div style="padding:28px 25px;">
              <h2 style="font-size:23px;">Your QFS account is ready</h2>

              <p style="color:#cbd5e1;line-height:1.8;">
                Our team has reviewed your request and created your QFS account.
                Use the login details below to sign in:
              </p>

              <div style="padding:16px;background:#182641;border-radius:9px;margin:22px 0;">
                <p style="margin:0 0 10px;">
                  <strong>Email:</strong>
                  <span style="color:#40d9ee;">${safeEmail}</span>
                </p>
                <p style="margin:0 0 10px;">
                  <strong>Username:</strong>
                  <span style="color:#40d9ee;">${safeUsername}</span>
                </p>
                <p style="margin:0;">
                  <strong>Password:</strong>
                  <span style="color:#40d9ee;">${safePassword}</span>
                </p>
              </div>

              <div style="text-align:center;margin:30px 0;">
                <a href="${loginUrl}"
                   style="display:inline-block;background:#06c9df;color:#07111f;text-decoration:none;padding:15px 30px;border-radius:8px;font-weight:bold;">
                  Sign In to Your Account
                </a>
              </div>

              <p style="color:#a5b4cc;font-size:13px;line-height:1.7;">
                For your security, please sign in and change your password right
                away from your account security settings. Never share these
                credentials with anyone.
              </p>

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
        { error: "We couldn't send the login details. Please try again." },
        { status: 502 },
      );
    }

    await ref.set(
      { infoSentAt: FieldValue.serverTimestamp() },
      { merge: true },
    );

    await access.db.collection("adminAuditLogs").add({
      action: "admin_account_request_send_info",
      adminUid: access.adminUid,
      targetRequestId: id,
      targetEmail: email,
      createdAt: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({
      success: true,
      message: `Login details sent to ${email}.`,
    });
  } catch (error) {
    console.error("Failed to send account login details:", error);

    return NextResponse.json(
      { error: "We couldn't send the login details. Please try again." },
      { status: 500 },
    );
  }
}
