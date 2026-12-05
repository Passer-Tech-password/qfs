import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { getFirebaseAdmin } from "@/lib/firebase/admin";

/**
 * Completes a password reset using the single-use token from the reset email.
 * The token is stored only as a SHA-256 hash, so a leak of the database never
 * exposes a usable link.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);

    const token = typeof body?.token === "string" ? body.token : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!token) {
      return NextResponse.json(
        { status: "invalid", error: "This password reset link is invalid." },
        { status: 400 },
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        {
          status: "weak",
          error: "Choose a password with at least 8 characters.",
        },
        { status: 400 },
      );
    }

    const { auth, db } = getFirebaseAdmin();

    const tokenHash = createHash("sha256").update(token).digest("hex");
    const tokenRef = db.collection("passwordResetTokens").doc(tokenHash);
    const snapshot = await tokenRef.get();

    if (!snapshot.exists) {
      return NextResponse.json(
        {
          status: "invalid",
          error: "This password reset link is invalid or has already been used.",
        },
        { status: 400 },
      );
    }

    const data = snapshot.data() ?? {};
    const expiresAt = data.expiresAt as { toMillis?: () => number } | undefined;

    if (
      expiresAt &&
      typeof expiresAt.toMillis === "function" &&
      expiresAt.toMillis() < Date.now()
    ) {
      await tokenRef.delete();

      return NextResponse.json(
        {
          status: "expired",
          error: "This password reset link has expired. Please request a new one.",
        },
        { status: 400 },
      );
    }

    const uid = typeof data.uid === "string" ? data.uid : "";

    if (!uid) {
      await tokenRef.delete();

      return NextResponse.json(
        { status: "invalid", error: "This password reset link is invalid." },
        { status: 400 },
      );
    }

    await auth.updateUser(uid, { password });

    // Invalidate the used token and any outstanding sessions.
    await tokenRef.delete();
    await auth.revokeRefreshTokens(uid).catch(() => {});

    return NextResponse.json({ status: "success" });
  } catch (error) {
    console.error("Password reset error:", error);

    return NextResponse.json(
      { status: "error", error: "Unable to reset your password. Please try again." },
      { status: 500 },
    );
  }
}
