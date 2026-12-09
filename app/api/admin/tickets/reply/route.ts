import { FieldValue } from "firebase-admin/firestore";
import { requireAdmin } from "@/lib/server/admin-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_MESSAGE_LENGTH = 4000;

function readString(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function POST(request: Request) {
  const access = await requireAdmin(request);

  if (!access.ok) {
    return Response.json({ error: access.message }, { status: access.status });
  }

  let body: Record<string, unknown>;

  try {
    const parsed = await request.json();

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return Response.json({ error: "Invalid request body." }, { status: 400 });
    }

    body = parsed as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Invalid JSON request." }, { status: 400 });
  }

  const uid = readString(body.uid, 128);
  const ticketId = readString(body.ticketId, 200);
  const message = readString(body.message, MAX_MESSAGE_LENGTH);

  if (!uid || !ticketId) {
    return Response.json({ error: "Invalid reply request." }, { status: 400 });
  }

  if (!message) {
    return Response.json({ error: "Enter a message to send." }, { status: 400 });
  }

  const { adminUid, adminEmail, db } = access;
  const ticketRef = db
    .collection("users")
    .doc(uid)
    .collection("tickets")
    .doc(ticketId);
  const ticketSnapshot = await ticketRef.get();

  if (!ticketSnapshot.exists) {
    return Response.json({ error: "The ticket could not be found." }, { status: 404 });
  }

  try {
    const subject = readString(ticketSnapshot.get("subject"), 160);

    await ticketRef.collection("messages").add({
      author: "admin",
      authorName: adminEmail || "Support Team",
      body: message,
      createdAt: FieldValue.serverTimestamp(),
    });

    // The support team has engaged, so the ticket is no longer awaiting a first
    // response.
    await ticketRef.set(
      {
        status: "processing",
        updatedAt: FieldValue.serverTimestamp(),
        lastMessage: message.slice(0, 160),
        lastAuthor: "admin",
        respondedBy: adminUid,
      },
      { merge: true },
    );

    // Let the member know a reply is waiting for them.
    await db.collection("userNotifications").add({
      userId: uid,
      type: "support_reply",
      title: "New reply to your support ticket",
      message: subject
        ? `Support team replied to "${subject}": ${message.slice(0, 120)}`
        : `Support team replied: ${message.slice(0, 120)}`,
      read: false,
      metadata: { flow: "tickets", ticketId },
      createdAt: FieldValue.serverTimestamp(),
    });

    return Response.json({ success: true, message: "Reply sent." });
  } catch (error) {
    console.error("Admin support ticket reply failed:", error);

    return Response.json({ error: "The reply could not be sent." }, { status: 500 });
  }
}
