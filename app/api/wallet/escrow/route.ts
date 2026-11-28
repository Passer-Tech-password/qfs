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

const MAX_TERMS_LENGTH = 4000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  const access = await requireUser(request);

  if (!access.ok) {
    return Response.json({ error: access.message }, { status: access.status });
  }

  try {
    const body = await readObjectBody(request);
    const currencySymbol = body.currencySymbol;
    const title = readText(body.title, 160);
    const counterpartyEmail = readText(body.counterpartyEmail, 320);
    const terms = readText(body.terms, MAX_TERMS_LENGTH);

    if (!isWalletCurrency(currencySymbol)) {
      throw new RequestInputError("Unsupported currency.");
    }

    if (!title) {
      throw new RequestInputError("Enter a deal or contract title.");
    }

    if (!counterpartyEmail || !EMAIL_PATTERN.test(counterpartyEmail)) {
      throw new RequestInputError("Enter a valid counterparty email address.");
    }

    const amount = readAmountNumber(body.amount);

    if (amount === null || amount <= 0) {
      throw new RequestInputError("Enter an escrow amount greater than zero.");
    }

    const fee = readAmountNumber(body.fee) ?? 0;
    const total = readAmountNumber(body.total) ?? amount + fee;

    const id = await createPendingRecord(access.db, access.uid, "escrows", {
      title,
      counterpartyEmail,
      currencySymbol,
      amount,
      fee,
      total,
      terms,
    });

    return Response.json({
      success: true,
      id,
      message:
        "Escrow contract submitted. It now appears in your escrow transactions as pending review.",
    });
  } catch (error) {
    if (error instanceof RequestInputError) {
      return Response.json({ error: error.message }, { status: 400 });
    }

    console.error("Wallet escrow creation failed:", error);

    return Response.json(
      { error: "Could not create your escrow contract. Please try again." },
      { status: 500 },
    );
  }
}
