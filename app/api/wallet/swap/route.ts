import { requireUser } from "@/lib/server/user-api";
import { isWalletCurrency } from "@/lib/server/wallet-currency";
import {
  RequestInputError,
  createPendingRecord,
  readAmountNumber,
  readObjectBody,
  readText,
} from "@/lib/server/wallet-requests";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const access = await requireUser(request);

  if (!access.ok) {
    return Response.json({ error: access.message }, { status: access.status });
  }

  try {
    const body = await readObjectBody(request);
    const paySymbol = body.paySymbol;
    const receiveSymbol = body.receiveSymbol;
    const rate = readText(body.rate, 80);

    if (!isWalletCurrency(paySymbol) || !isWalletCurrency(receiveSymbol)) {
      throw new RequestInputError("Unsupported swap pair.");
    }

    if (paySymbol === receiveSymbol) {
      throw new RequestInputError("Choose two different assets to swap.");
    }

    const payAmount = readAmountNumber(body.payAmount);

    if (payAmount === null || payAmount <= 0) {
      throw new RequestInputError("Enter an amount greater than zero to swap.");
    }

    const receiveAmount = readAmountNumber(body.receiveAmount) ?? 0;

    const id = await createPendingRecord(access.db, access.uid, "swaps", {
      paySymbol,
      receiveSymbol,
      payAmount,
      receiveAmount,
      rate,
    });

    return Response.json({
      success: true,
      id,
      message:
        "Swap request submitted. It now appears in your exchange history as pending review.",
    });
  } catch (error) {
    if (error instanceof RequestInputError) {
      return Response.json({ error: error.message }, { status: 400 });
    }

    console.error("Wallet swap request failed:", error);

    return Response.json(
      { error: "Could not submit your swap. Please try again." },
      { status: 500 },
    );
  }
}
