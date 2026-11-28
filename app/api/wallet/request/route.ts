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

const MAX_NOTE_LENGTH = 300;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  const access = await requireUser(request);

  if (!access.ok) {
    return Response.json({ error: access.message }, { status: access.status });
  }

  try {
    const body = await readObjectBody(request);
    const currency = body.currency;
    const payer = readText(body.email, 320);
    const note = readText(body.note, MAX_NOTE_LENGTH);

    if (!isWalletCurrency(currency)) {
      throw new RequestInputError("Unsupported currency.");
    }

    if (!payer || !EMAIL_PATTERN.test(payer)) {
      throw new RequestInputError("Enter a valid payer email address.");
    }

    const amountUnits = parseWalletAmount(
      typeof body.amount === "string" ? body.amount : String(body.amount ?? ""),
      currency,
    );

    if (amountUnits === null) {
      throw new RequestInputError(`Enter a valid positive ${currency} amount.`);
    }

    const amount = formatWalletAmount(amountUnits, currency);

    const id = await createPendingRecord(access.db, access.uid, "requests", {
      direction: "request",
      type: "fund_request",
      counterparty: payer,
      currency,
      symbol: currency,
      amount,
      note,
    });

    return Response.json({
      success: true,
      id,
      message: `Payment request for ${amount} ${currency} was sent to ${payer}.`,
    });
  } catch (error) {
    if (error instanceof RequestInputError) {
      return Response.json({ error: error.message }, { status: 400 });
    }

    console.error("Wallet fund request failed:", error);

    return Response.json(
      { error: "The request could not be submitted. Please try again." },
      { status: 500 },
    );
  }
}
