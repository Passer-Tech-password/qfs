import { requireUser } from "@/lib/server/user-api";
import {
  RequestInputError,
  createPendingRecord,
  readText,
} from "@/lib/server/wallet-requests";
import { parseWalletAmount } from "@/lib/server/wallet-currency";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const access = await requireUser(request);

  if (!access.ok) {
    return Response.json({ error: access.message }, { status: access.status });
  }

  try {
    const { db, uid } = access;

    const userSnapshot = await db.collection("users").doc(uid).get();

    if (!userSnapshot.exists) {
      throw new RequestInputError("Your account profile could not be found.");
    }

    const profile = userSnapshot.data() ?? {};

    if (profile.activationStatus === "activated") {
      return Response.json({
        success: true,
        status: "activated",
        message: "Your account is already activated.",
      });
    }

    const requiredAmount =
      typeof profile.xrpRedeemAmount === "string"
        ? profile.xrpRedeemAmount.trim()
        : "";

    // The administrator must configure the XRP amount before a user can redeem.
    if (!requiredAmount || parseWalletAmount(requiredAmount, "XRP") === null) {
      throw new RequestInputError(
        "Activation is not available for your account yet. Please contact support.",
      );
    }

    // Only one pending activation request may exist at a time.
    const pending = await db
      .collection("users")
      .doc(uid)
      .collection("activations")
      .where("status", "==", "pending")
      .limit(1)
      .get();

    if (!pending.empty) {
      return Response.json({
        success: true,
        status: "pending",
        message: "Your activation request is already awaiting review.",
      });
    }

    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const address = readText(body.address, 200);

    const id = await createPendingRecord(db, uid, "activations", {
      xrpAmount: requiredAmount,
      xrpAmountUnits: parseWalletAmount(requiredAmount, "XRP"),
      address,
    });

    return Response.json({
      success: true,
      status: "pending",
      id,
      message:
        "Activation request submitted. It is now awaiting administrator review.",
    });
  } catch (error) {
    if (error instanceof RequestInputError) {
      return Response.json({ error: error.message }, { status: 400 });
    }

    console.error("Wallet activation request failed:", error);

    return Response.json(
      { error: "Could not submit your activation request. Please try again." },
      { status: 500 },
    );
  }
}
