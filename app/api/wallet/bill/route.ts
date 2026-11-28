import { requireUser } from "@/lib/server/user-api";
import {
  formatWalletAmount,
  isWalletCurrency,
  parseWalletAmount,
} from "@/lib/server/wallet-currency";
import {
  RequestInputError,
  createPendingRecord,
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
    const currency = body.currency;
    const biller = readText(body.biller, 120);
    const category = readText(body.category, 60);
    const account = readText(body.account, 120);

    if (!isWalletCurrency(currency)) {
      throw new RequestInputError("Unsupported currency.");
    }

    if (!biller) {
      throw new RequestInputError("Enter the biller or provider name.");
    }

    if (!account) {
      throw new RequestInputError(
        "Enter the account, meter, or customer reference.",
      );
    }

    const amountUnits = parseWalletAmount(
      typeof body.amount === "string" ? body.amount : String(body.amount ?? ""),
      currency,
    );

    if (amountUnits === null) {
      throw new RequestInputError(`Enter a valid positive ${currency} amount.`);
    }

    const amount = formatWalletAmount(amountUnits, currency);

    const id = await createPendingRecord(access.db, access.uid, "bills", {
      biller,
      category,
      account,
      currency,
      symbol: currency,
      amount,
    });

    return Response.json({
      success: true,
      id,
      message: `Bill payment of ${amount} ${currency} to ${biller} was submitted.`,
    });
  } catch (error) {
    if (error instanceof RequestInputError) {
      return Response.json({ error: error.message }, { status: 400 });
    }

    console.error("Wallet bill payment failed:", error);

    return Response.json(
      { error: "The bill payment could not be submitted. Please try again." },
      { status: 500 },
    );
  }
}
