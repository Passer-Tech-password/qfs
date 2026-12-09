import { FieldValue } from "firebase-admin/firestore";
import { requireUser } from "@/lib/server/user-api";
import {
  RequestInputError,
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
    const ticketId = readText(body.ticketId, 200);
    const message = readText(body.message, MAX_MESSAGE_LENGTH);

    if (!ticketId) {
      throw new RequestInputError("The ticket could not be identified.");
    }

    if (!message) {
      throw new RequestInputError("Enter a message to send.");
    }

    const { db, uid } = access;
    const ticketRef = db
      .collection("users")
      .doc(uid)
      .collection("tickets")
      .doc(ticketId);
    const ticketSnapshot = await ticketRef.get();

    if (!ticketSnapshot.exists) {
      return Response.json({ error: "The ticket could not be found." }, { status: 404 });
    }

    await ticketRef.collection("messages").add({
      author: "user",
      authorName: access.email,
      body: message,
      createdAt: FieldValue.serverTimestamp(),
    });

    // A new message reopens the ticket for the support team.
    await ticketRef.set(
      {
        status: "pending",
        updatedAt: FieldValue.serverTimestamp(),
        lastMessage: message.slice(0, 160),
        lastAuthor: "user",
      },
      { merge: true },
    );

    return Response.json({ success: true, message: "Your reply has been sent." });
  } catch (error) {
    if (error instanceof RequestInputError) {
      return Response.json({ error: error.message }, { status: 400 });
    }

    console.error("Wallet support ticket reply failed:", error);

    return Response.json(
      { error: "Your reply could not be sent. Please try again." },
      { status: 500 },
    );
  }
}
