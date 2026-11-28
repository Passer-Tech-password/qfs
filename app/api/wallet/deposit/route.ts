import { requireUser } from "@/lib/server/user-api";
import {
  RequestInputError,
  createPendingRecord,
  readAmountNumber,
  readObjectBody,
  readText,
} from "@/lib/server/wallet-requests";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Currencies the platform accepts for deposits; mirrors the client's
// `SUPPORTED_CURRENCIES` list.
const SUPPORTED_SYMBOLS = ["USDT", "BTC", "XLM", "XRP"];

export async function POST(request: Request) {
  const access = await requireUser(request);

  if (!access.ok) {
    return Response.json({ error: access.message }, { status: access.status });
  }

  try {
    const body = await readObjectBody(request);
    const symbol = readText(body.symbol, 16).toUpperCase();
    const asset = readText(body.asset, 64) || symbol;
    const network = readText(body.network, 120);
    const address = readText(body.address, 320);
    const txHash = readText(body.txHash, 200);
    const fileName =
      typeof body.fileName === "string" ? readText(body.fileName, 260) : null;

    if (!SUPPORTED_SYMBOLS.includes(symbol)) {
      throw new RequestInputError("Unsupported deposit currency.");
    }

    const usdAmount = readAmountNumber(body.usdAmount);
    const cryptoAmount = readAmountNumber(body.cryptoAmount);

    if (usdAmount === null || usdAmount <= 0) {
      throw new RequestInputError("Enter a deposit amount greater than zero.");
    }

    if (cryptoAmount === null || cryptoAmount <= 0) {
      throw new RequestInputError("Enter a deposit amount greater than zero.");
    }

    const id = await createPendingRecord(access.db, access.uid, "deposits", {
      asset,
      symbol,
      network,
      address,
      usdAmount,
      cryptoAmount,
      txHash,
      fileName,
    });

    return Response.json({
      success: true,
      id,
      message:
        "Deposit request submitted. It now appears in your deposit history as pending review.",
    });
  } catch (error) {
    if (error instanceof RequestInputError) {
      return Response.json({ error: error.message }, { status: 400 });
    }

    console.error("Wallet deposit failed:", error);

    return Response.json(
      { error: "Your deposit could not be submitted. Please try again." },
      { status: 500 },
    );
  }
}
