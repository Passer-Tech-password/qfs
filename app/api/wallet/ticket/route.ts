import { requireUser } from "@/lib/server/user-api";
import {
  RequestInputError,
  createPendingRecord,
  readObjectBody,
  readText,
} from "@/lib/server/wallet-requests";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_MESSAGE_LENGTH = 4000;

export async function POST(request: Request) {
  const access = await requireUser(request);

  if (!access.ok) {
    return Response.json({ error: access.message }, { status: access.status });
  }

  try {
    const body = await readObjectBody(request);
    const subject = readText(body.subject, 160);
    const priority = readText(body.priority, 20) || "Normal";
    const message = readText(body.message, MAX_MESSAGE_LENGTH);

    if (!subject) {
      throw new RequestInputError("Enter a subject for your support ticket.");
    }

    if (!message) {
      throw new RequestInputError("Describe your issue in the message field.");
    }

    const id = await createPendingRecord(access.db, access.uid, "tickets", {
      subject,
      priority,
      message,
    });

    return Response.json({
      success: true,
      id,
      message: "Your support ticket has been submitted.",
    });
  } catch (error) {
    if (error instanceof RequestInputError) {
      return Response.json({ error: error.message }, { status: 400 });
    }

    console.error("Wallet support ticket failed:", error);

    return Response.json(
      { error: "The ticket could not be submitted. Please try again." },
      { status: 500 },
    );
  }
}
