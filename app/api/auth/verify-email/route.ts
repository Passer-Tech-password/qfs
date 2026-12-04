
import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { getFirebaseAdmin } from "@/lib/firebase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type VerificationStatus = "success" | "invalid" | "expired" | "error";

export async function GET(request: NextRequest) {
  const loginUrl = new URL("/login", request.url);

  // The in-app verification screen calls this endpoint and expects JSON back.
  // Email links and direct visits fall back to a redirect to the sign-in page.
  const wantsJson = (request.headers.get("accept") ?? "").includes(
    "application/json",
  );

  function respond(status: VerificationStatus) {
    if (wantsJson) {
      return NextResponse.json({ status });
    }

    loginUrl.searchParams.set("verification", status);

    return NextResponse.redirect(loginUrl);
  }

  try {
    const token = request.nextUrl.searchParams.get("token");

    if (!token || !/^[a-f0-9]{64}$/.test(token)) {
      return respond("invalid");
    }

    const tokenHash = createHash("sha256")
      .update(token)
      .digest("hex");

    const { auth, db } = getFirebaseAdmin();

    const tokenRef = db
      .collection("emailVerificationTokens")
      .doc(tokenHash);

    const tokenSnapshot = await tokenRef.get();

    if (!tokenSnapshot.exists) {
      return respond("invalid");
    }

    const tokenData = tokenSnapshot.data()!;

    if (tokenData.expiresAt.toMillis() < Date.now()) {
      await tokenRef.delete();

      return respond("expired");
    }

    const user = await auth.getUser(tokenData.uid);

    if (user.email?.toLowerCase() !== tokenData.email) {
      return respond("invalid");
    }

    await auth.updateUser(tokenData.uid, {
      emailVerified: true,
    });

    await db.collection("users").doc(tokenData.uid).set(
      {
        emailVerified: true,
        emailVerifiedAt: new Date(),
      },
      { merge: true }
    );

    await tokenRef.delete();

    return respond("success");

  } catch (error) {
    console.error("Email verification error:", error);

    return respond("error");
  }
}
