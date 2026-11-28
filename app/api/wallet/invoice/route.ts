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

const MAX_NOTES_LENGTH = 1000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  const access = await requireUser(request);

  if (!access.ok) {
    return Response.json({ error: access.message }, { status: access.status });
  }

  try {
    const body = await readObjectBody(request);
    const currency = body.currency;
    const clientName = readText(body.clientName, 120);
    const clientEmail = readText(body.clientEmail, 320);
    const dueDate = readText(body.dueDate, 40);
    const notes = readText(body.notes, MAX_NOTES_LENGTH);

    if (!isWalletCurrency(currency)) {
      throw new RequestInputError("Unsupported currency.");
    }

    if (!clientName) {
      throw new RequestInputError("Enter the client's full name.");
    }

    if (!clientEmail || !EMAIL_PATTERN.test(clientEmail)) {
      throw new RequestInputError("Enter a valid client email address.");
    }

    const amountUnits = parseWalletAmount(
      typeof body.amount === "string" ? body.amount : String(body.amount ?? ""),
      currency,
    );

    if (amountUnits === null) {
      throw new RequestInputError(`Enter a valid positive ${currency} amount.`);
    }

    const amount = formatWalletAmount(amountUnits, currency);

    const id = await createPendingRecord(access.db, access.uid, "invoices", {
      clientName,
      clientEmail,
      currency,
      symbol: currency,
      amount,
      dueDate,
      notes,
    });

    return Response.json({
      success: true,
      id,
      message: `Invoice for ${amount} ${currency} was issued to ${clientName}.`,
    });
  } catch (error) {
    if (error instanceof RequestInputError) {
      return Response.json({ error: error.message }, { status: 400 });
    }

    console.error("Wallet invoice creation failed:", error);

    return Response.json(
      { error: "The invoice could not be created. Please try again." },
      { status: 500 },
    );
  }
}
