import { FieldValue } from "firebase-admin/firestore";
import { requireUser } from "@/lib/server/user-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const access = await requireUser(request);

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

  const action = typeof body.action === "string" ? body.action : "";

  if (action !== "mark_all_read") {
    return Response.json(
      { error: "Unsupported notification action." },
      { status: 400 },
    );
  }

  const { uid, db } = access;

  try {
    const snapshot = await db
      .collection("userNotifications")
      .where("userId", "==", uid)
      .get();

    const batch = db.batch();
    let updated = 0;

    snapshot.forEach((doc) => {
      if (doc.data()?.read === true) return;

      batch.update(doc.ref, {
        read: true,
        readAt: FieldValue.serverTimestamp(),
      });
      updated += 1;
    });

    if (updated > 0) {
      await batch.commit();
    }

    return Response.json({ success: true, updated });
  } catch (error) {
    console.error("Marking notifications read failed:", error);

    return Response.json(
      { error: "Could not update your notifications. Please try again." },
      { status: 500 },
    );
  }
}
