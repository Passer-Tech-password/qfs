import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import type { UserRecord } from "firebase-admin/auth";
import { FieldValue } from "firebase-admin/firestore";
import { requireAdmin } from "@/lib/server/admin-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PASSWORD_CHARS =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";

function generatePassword(length = 12): string {
  let out = "";
  while (out.length < length) {
    const bytes = randomBytes(1);
    const idx = bytes[0] % PASSWORD_CHARS.length;
    out += PASSWORD_CHARS[idx];
  }
  return out;
}

function baseUsernameFromEmail(email: string): string {
  const local = email.split("@")[0] ?? "user";
  return local
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 20) || "user";
}

function randomSuffix(): string {
  return randomBytes(3).toString("hex");
}

/**
 * Generates a username that is not already taken in the `users` collection.
 * Derives a base from the email local part and appends a short random suffix
 * on collisions.
 */
async function generateUniqueUsername(
  email: string,
  users: FirebaseFirestore.CollectionReference,
): Promise<string> {
  const base = baseUsernameFromEmail(email);
  let candidate = base;

  for (let attempt = 0; attempt < 10; attempt++) {
    const snap = await users
      .where("usernameLowercase", "==", candidate.toLowerCase())
      .limit(1)
      .get();

    if (snap.empty && candidate.length >= 3) {
      return candidate;
    }

    candidate = `${base}${randomSuffix()}`.slice(0, 30);
  }

  // Fallback to a fully random username if collisions keep occurring.
  return `qfs${randomBytes(5).toString("hex")}`.slice(0, 30);
}

/**
 * Approves an account request by creating a Firebase Authentication user and
 * a matching Firestore profile. A username and password are generated for the
 * member and stored on the request document so an administrator can email them
 * to the user via the "Send Info" action.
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
    const phone = typeof data.phone === "string" ? data.phone : "";

    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return NextResponse.json(
        { error: "The account request does not contain a valid email." },
        { status: 400 },
      );
    }

    if (typeof data.status === "string" && data.status === "approved") {
      return NextResponse.json(
        { error: "This account request has already been approved." },
        { status: 409 },
      );
    }

    // If an account already exists for this email, link it to the request
    // instead of creating a duplicate.
    const usersCol = access.db.collection("users");
    let existingUser: UserRecord | null = null;

    try {
      existingUser = await access.auth.getUserByEmail(email);
    } catch {
      existingUser = null;
    }

    const password = generatePassword(12);
    let username: string;
    let uid: string;

    if (existingUser) {
      uid = existingUser.uid;

      // Reuse the existing profile's username when present.
      const profileSnap = await usersCol.doc(uid).get();
      const profile = profileSnap.data() ?? {};
      username =
        typeof profile.username === "string" && profile.username
          ? profile.username
          : await generateUniqueUsername(email, usersCol);

      // Apply the freshly generated password so the credentials that the
      // "Send Info" action emails always match the account.
      await access.auth.updateUser(uid, { password });
    } else {
      const created = await access.auth.createUser({
        email,
        password,
        emailVerified: true,
        disabled: false,
      });

      uid = created.uid;
      username = await generateUniqueUsername(email, usersCol);

      try {
        await access.auth.setCustomUserClaims(uid, { role: "user" });
      } catch {
        // Non-fatal: claims are a convenience, not a requirement.
      }

      // Create the member's profile document. This mirrors the shape written
      // by the original self-service registration flow.
      await usersCol.doc(uid).set({
        firstName: "",
        lastName: "",
        username,
        usernameLowercase: username.toLowerCase(),
        phoneNumber: phone,
        email,
        role: "user",
        status: "active",
        createdAt: FieldValue.serverTimestamp(),
        accountRequestId: id,
      });
    }

    await ref.set(
      {
        status: "approved",
        approvedAt: FieldValue.serverTimestamp(),
        reviewedBy: access.adminUid,
        createdUid: uid,
        generatedUsername: username,
        generatedPassword: password,
        infoSentAt: null,
      },
      { merge: true },
    );

    await access.db.collection("adminAuditLogs").add({
      action: "admin_account_request_approve",
      adminUid: access.adminUid,
      targetRequestId: id,
      targetEmail: email,
      targetUserId: uid,
      createdAt: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({
      success: true,
      message: "The QFS account has been created successfully.",
      username,
      uid,
    });
  } catch (error) {
    console.error("Failed to approve account request:", error);

    const message =
      error instanceof Error && /email-already-exists/i.test(error.message)
        ? "An account with this email already exists."
        : "We couldn't create the account. Please try again.";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
