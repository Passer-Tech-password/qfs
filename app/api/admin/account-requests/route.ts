import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server/admin-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Lists every account request submitted through the "Find Your QFS Account"
 * flow, newest first. Administrator access is enforced by `requireAdmin`.
 */
export async function GET(request: Request) {
  const access = await requireAdmin(request);

  if (!access.ok) {
    return NextResponse.json(
      { error: access.message },
      { status: access.status },
    );
  }

  try {
    const snap = await access.db
      .collection("accountRequests")
      .orderBy("createdAt", "desc")
      .get();

    const requests = snap.docs.map((doc) => {
      const data = doc.data();

      return {
        id: doc.id,
        governmentName:
          typeof data.governmentName === "string" ? data.governmentName : null,
        email: typeof data.email === "string" ? data.email : "",
        phone: typeof data.phone === "string" ? data.phone : "",
        idType: typeof data.idType === "string" ? data.idType : "",
        idNumber: typeof data.idNumber === "string" ? data.idNumber : "",
        status: typeof data.status === "string" ? data.status : "pending",
        createdAt: data.createdAt ?? null,
        approvedAt: data.approvedAt ?? null,
        rejectedAt: data.rejectedAt ?? null,
        infoSentAt: data.infoSentAt ?? null,
        generatedUsername:
          typeof data.generatedUsername === "string"
            ? data.generatedUsername
            : null,
        // The generated password is only returned to an administrator so it can
        // be emailed to the user. It is never exposed publicly.
        generatedPassword:
          typeof data.generatedPassword === "string"
            ? data.generatedPassword
            : null,
        createdUid:
          typeof data.createdUid === "string" ? data.createdUid : null,
        reviewNote:
          typeof data.reviewNote === "string" ? data.reviewNote : null,
      };
    });

    return NextResponse.json({ requests });
  } catch (error) {
    console.error("Failed to load account requests:", error);

    return NextResponse.json(
      { error: "We couldn't load the account requests." },
      { status: 500 },
    );
  }
}
