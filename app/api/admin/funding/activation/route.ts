import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { requireAdmin } from "@/lib/server/admin-api";
import {
  formatWalletAmount,
  parseWalletAmount,
} from "@/lib/server/wallet-currency";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Loads the per-user activation requirement plus their redemption requests. */
export async function GET(request: NextRequest) {
  try {
    const access = await requireAdmin(request);

    if (!access.ok) {
      return NextResponse.json(
        { error: access.message },
        { status: access.status },
      );
    }

    const uid = request.nextUrl.searchParams.get("uid")?.trim();

    if (!uid || uid.length > 128) {
      return NextResponse.json(
        { error: "A valid user ID is required." },
        { status: 400 },
      );
    }

    const { db } = access;

    const [userSnapshot, requestsSnapshot] = await Promise.all([
      db.collection("users").doc(uid).get(),
      db.collection("users").doc(uid).collection("activations").get(),
    ]);

    if (!userSnapshot.exists) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const requests = requestsSnapshot.docs
      .map((snapshot) => {
        const data = snapshot.data();
        const createdAt = data.createdAt as
          | { toDate?: () => Date }
          | undefined;

        return {
          id: snapshot.id,
          xrpAmount: typeof data.xrpAmount === "string" ? data.xrpAmount : "",
          status: typeof data.status === "string" ? data.status : "pending",
          address: typeof data.address === "string" ? data.address : "",
          createdAt:
            createdAt && typeof createdAt.toDate === "function"
              ? createdAt.toDate().toISOString()
              : null,
        };
      })
      .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));

    const xrpRedeemAmount = userSnapshot.get("xrpRedeemAmount");
    const activationStatus = userSnapshot.get("activationStatus");

    return NextResponse.json(
      {
        success: true,
        xrpRedeemAmount:
          typeof xrpRedeemAmount === "string" ? xrpRedeemAmount : "",
        activationStatus:
          typeof activationStatus === "string" ? activationStatus : "inactive",
        requests,
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store, max-age=0" },
      },
    );
  } catch (error) {
    console.error("Admin activation lookup failed:", error);

    return NextResponse.json(
      { error: "Unable to load activation settings." },
      { status: 500 },
    );
  }
}

/** Saves the XRP amount an administrator requires to redeem for this user. */
export async function POST(request: NextRequest) {
  try {
    const access = await requireAdmin(request);

    if (!access.ok) {
      return NextResponse.json(
        { error: access.message },
        { status: access.status },
      );
    }

    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 },
      );
    }

    const uid = typeof body.uid === "string" ? body.uid.trim() : "";

    if (!uid || uid.length > 128) {
      return NextResponse.json(
        { error: "Select a valid user account." },
        { status: 400 },
      );
    }

    const amountUnits = parseWalletAmount(
      typeof body.amount === "string" ? body.amount : String(body.amount ?? ""),
      "XRP",
    );

    if (amountUnits === null) {
      return NextResponse.json(
        {
          error:
            "Enter a valid positive XRP amount with no more than 6 decimal places.",
        },
        { status: 400 },
      );
    }

    const { db, adminUid } = access;
    const userRef = db.collection("users").doc(uid);
    const userSnapshot = await userRef.get();

    if (!userSnapshot.exists) {
      return NextResponse.json(
        { error: "The selected user account does not exist." },
        { status: 404 },
      );
    }

    const formatted = formatWalletAmount(amountUnits, "XRP");

    await userRef.set(
      {
        xrpRedeemAmount: formatted,
        xrpRedeemAmountUnits: amountUnits,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    await db.collection("adminAuditLogs").add({
      action: "admin_activation_config",
      adminUid,
      targetUserId: uid,
      xrpRedeemAmount: formatted,
      createdAt: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({
      success: true,
      xrpRedeemAmount: formatted,
      message: `Activation requirement saved: ${formatted} XRP.`,
    });
  } catch (error) {
    console.error("Admin activation update failed:", error);

    return NextResponse.json(
      { error: "Unable to save activation settings." },
      { status: 500 },
    );
  }
}
