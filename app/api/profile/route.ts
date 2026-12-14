import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { requireUser } from "@/lib/server/user-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Usernames double as a sign-in identifier, so they follow the same rules as
// the sign-in form: 3–30 letters, numbers, or underscores.
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,30}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function splitFullName(name: string): { firstName: string; lastName: string } {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

/**
 * Updates the signed-in member's own profile.
 *
 * The email address and country are intentionally immutable here — they can
 * only be changed by an administrator. Every other personal field, including
 * the username, may be edited by the account owner.
 */
export async function PATCH(request: Request) {
  const access = await requireUser(request);

  if (!access.ok) {
    return NextResponse.json(
      { error: access.message },
      { status: access.status },
    );
  }

  let body: Record<string, unknown> = {};

  try {
    const parsed = await request.json();
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      body = parsed as Record<string, unknown>;
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 },
    );
  }

  const readString = (value: unknown) =>
    typeof value === "string" ? value.trim() : "";

  const fullName = readString(body.fullName);
  const username = readString(body.username);
  const phoneNumber = readString(body.phoneNumber);
  const dateOfBirth = readString(body.dateOfBirth);
  const city = readString(body.city);
  const street = readString(body.street);

  if (!fullName) {
    return NextResponse.json(
      { error: "Enter your full legal name." },
      { status: 400 },
    );
  }

  if (fullName.length > 120) {
    return NextResponse.json(
      { error: "Your full legal name is too long." },
      { status: 400 },
    );
  }

  if (!USERNAME_PATTERN.test(username)) {
    return NextResponse.json(
      {
        error:
          "Your username must be 3–30 characters using letters, numbers, or underscores.",
      },
      { status: 400 },
    );
  }

  if (phoneNumber.length > 40) {
    return NextResponse.json(
      { error: "Your phone number is too long." },
      { status: 400 },
    );
  }

  if (dateOfBirth && !DATE_PATTERN.test(dateOfBirth)) {
    return NextResponse.json(
      { error: "Enter a valid date of birth." },
      { status: 400 },
    );
  }

  if (city.length > 80) {
    return NextResponse.json(
      { error: "Your city name is too long." },
      { status: 400 },
    );
  }

  if (street.length > 200) {
    return NextResponse.json(
      { error: "Your street address is too long." },
      { status: 400 },
    );
  }

  const usernameLowercase = username.toLowerCase();

  try {
    const users = access.db.collection("users");

    // Usernames must stay unique because they can be used to sign in.
    const matches = await users
      .where("usernameLowercase", "==", usernameLowercase)
      .limit(2)
      .get();

    const conflict = matches.docs.find((doc) => doc.id !== access.uid);

    if (conflict) {
      return NextResponse.json(
        { error: "That username is already taken. Please choose another." },
        { status: 409 },
      );
    }

    const { firstName, lastName } = splitFullName(fullName);

    await users.doc(access.uid).set(
      {
        firstName,
        lastName,
        username,
        usernameLowercase,
        phoneNumber,
        dateOfBirth,
        city,
        street,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    // Keep the Firebase Auth display name aligned with the profile.
    try {
      await access.auth.updateUser(access.uid, { displayName: fullName });
    } catch {
      // A display-name sync failure must not block the profile update.
    }

    return NextResponse.json({
      success: true,
      message: "Your profile has been updated.",
    });
  } catch (error) {
    console.error("Failed to update profile:", error);

    return NextResponse.json(
      { error: "We couldn't save your profile. Please try again." },
      { status: 500 },
    );
  }
}
