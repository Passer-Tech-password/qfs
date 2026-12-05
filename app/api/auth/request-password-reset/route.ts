import { NextRequest, NextResponse } from "next/server";
import { randomBytes, createHash } from "node:crypto";
import { Resend } from "resend";
import { Timestamp } from "firebase-admin/firestore";
import { getFirebaseAdmin } from "@/lib/firebase/admin";

const resend = new Resend(process.env.RESEND_API_KEY);

/** How long a password-reset link stays valid. */
const RESET_TTL_MS = 60 * 60 * 1000;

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

export async function POST(request: NextRequest) {
  try {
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

    const { email } = await request.json();

    if (typeof email !== "string" || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 },
      );
    }

    const normalizedEmail = email.trim().toLowerCase();

    const { auth, db } = getFirebaseAdmin();

    // Look the account up without revealing whether it exists.
    let user;
    try {
      user = await auth.getUserByEmail(normalizedEmail);
    } catch {
      return NextResponse.json({
        success: true,
        message:
          "If an account exists for that email, a password reset link is on its way.",
      });
    }

    const token = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256").update(token).digest("hex");

    const expiresAt = Date.now() + RESET_TTL_MS;

    const resetUrl = new URL("/reset-password", process.env.APP_URL);
    resetUrl.searchParams.set("token", token);

    const tokenRef = db.collection("passwordResetTokens").doc(tokenHash);

    await tokenRef.set({
      uid: user.uid,
      email: normalizedEmail,
      expiresAt: Timestamp.fromMillis(expiresAt),
      createdAt: Timestamp.now(),
    });

    const firstName =
      (await db.collection("users").doc(user.uid).get()).data()?.firstName ||
      user.displayName?.split(" ")[0] ||
      "there";

    const safeName = escapeHtml(firstName);

    const logoUrl = new URL(
      "/apple-touch-icon.png",
      process.env.APP_URL,
    ).toString();

    const { error } = await resend.emails.send({
      from: process.env.EMAIL_FROM,
      to: [user.email ?? normalizedEmail],
      subject: "Reset Your Password - Qfstier-4bwallet",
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
                PASSWORD RESET
              </p>
            </div>

            <div style="padding:28px 25px;">
              <h2 style="font-size:23px;">Reset your password</h2>

              <p>Hi ${safeName},</p>

              <p style="color:#cbd5e1;line-height:1.8;">
                We received a request to reset the password for your
                Qfstier-4bwallet account. If this was you, choose a new password
                using the button below:
              </p>

              <div style="text-align:center;margin:30px 0;">
                <a href="${resetUrl.toString()}"
                   style="display:inline-block;background:#06c9df;color:#07111f;text-decoration:none;padding:15px 30px;border-radius:8px;font-weight:bold;">
                  Reset Password
                </a>
              </div>

              <p style="color:#cbd5e1;line-height:1.7;">
                This link will expire in 1 hour. If the button doesn't work,
                copy and paste this link into your browser:
              </p>

              <p style="word-break:break-all;font-size:12px;color:#40d9ee;">
                ${resetUrl.toString()}
              </p>

              <p style="color:#a5b4cc;font-size:13px;line-height:1.7;">
                If you didn't request a password reset, you can safely ignore
                this email — your password will remain unchanged. For help,
                contact our 24/7 support desk at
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
      await tokenRef.delete();
      console.error("Resend delivery error:", error);

      return NextResponse.json(
        { error: "We couldn't send the reset email. Please try again." },
        { status: 502 },
      );
    }

    return NextResponse.json({
      success: true,
      message:
        "If an account exists for that email, a password reset link is on its way.",
    });
  } catch (error) {
    console.error("Password reset request error:", error);

    return NextResponse.json(
      { error: "Unable to process the password reset request." },
      { status: 500 },
    );
  }
}
