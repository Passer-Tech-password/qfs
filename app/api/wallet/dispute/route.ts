import { requireUser } from "@/lib/server/user-api";
import {
  RequestInputError,
  createPendingRecord,
  readObjectBody,
  readText,
} from "@/lib/server/wallet-requests";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_DETAILS_LENGTH = 4000;

export async function POST(request: Request) {
  const access = await requireUser(request);

  if (!access.ok) {
    return Response.json({ error: access.message }, { status: access.status });
  }

  try {
    const body = await readObjectBody(request);
    const reference = readText(body.reference, 120);
    const subject = readText(body.subject, 160);
    const priority = readText(body.priority, 20) || "Medium";
    const details = readText(body.details, MAX_DETAILS_LENGTH);

    if (!subject) {
      throw new RequestInputError("Enter a dispute subject.");
    }

    if (!details) {
      throw new RequestInputError("Enter the dispute details before submitting.");
    }

    const id = await createPendingRecord(access.db, access.uid, "disputes", {
      reference,
      subject,
      priority,
      details,
    });

    return Response.json({
      success: true,
      id,
      message: "Dispute claim submitted. It now appears in your dispute history.",
    });
  } catch (error) {
    if (error instanceof RequestInputError) {
      return Response.json({ error: error.message }, { status: 400 });
    }

    console.error("Wallet dispute submission failed:", error);

    return Response.json(
      { error: "Could not submit your dispute. Please try again." },
      { status: 500 },
    );
  }
}
