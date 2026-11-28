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

export async function POST(request: Request) {
  const access = await requireUser(request);

  if (!access.ok) {
    return Response.json({ error: access.message }, { status: access.status });
  }

  try {
    const body = await readObjectBody(request);
    const planId = readText(body.planId, 64);
    const planName = readText(body.planName, 120);

    if (!planId || !planName) {
      throw new RequestInputError("Select a valid fixed deposit plan.");
    }

    const amount = readAmountNumber(body.amount);
    const days = readAmountNumber(body.days);
    const dailyRate = readAmountNumber(body.dailyRate);
    const dailyProfit = readAmountNumber(body.dailyProfit);
    const totalReturn = readAmountNumber(body.totalReturn);

    if (amount === null || amount <= 0) {
      throw new RequestInputError("Enter an investment amount greater than zero.");
    }

    if (days === null || days <= 0 || dailyRate === null || dailyProfit === null || totalReturn === null) {
      throw new RequestInputError("The fixed deposit terms are invalid.");
    }

    const id = await createPendingRecord(access.db, access.uid, "fixedDeposits", {
      planId,
      planName,
      amount,
      dailyRate,
      days,
      dailyProfit,
      totalReturn,
    });

    return Response.json({
      success: true,
      id,
      message:
        "Fixed deposit request submitted. It will appear under My Fixed Deposits once confirmed.",
    });
  } catch (error) {
    if (error instanceof RequestInputError) {
      return Response.json({ error: error.message }, { status: 400 });
    }

    console.error("Fixed deposit creation failed:", error);

    return Response.json(
      { error: "Could not create your fixed deposit. Please try again." },
      { status: 500 },
    );
  }
}
