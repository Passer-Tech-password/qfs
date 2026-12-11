import { NextResponse } from "next/server";
import { cloudinary } from "@/lib/cloudinary/server";
import { requireAdmin } from "@/lib/server/admin-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Builds a signed, time-limited Cloudinary URL for the ID document attached
 * to an account request. The document is stored with the `authenticated`
 * delivery type, so the raw URL is not publicly accessible — only an
 * administrator can obtain a signed URL through this endpoint.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const access = await requireAdmin(request);

  if (!access.ok) {
    return NextResponse.json(
      { error: access.message },
      { status: access.status },
    );
  }

  const { id } = await params;

  if (!id || typeof id !== "string" || id.length > 128) {
    return NextResponse.json(
      { error: "A valid account request identifier is required." },
      { status: 400 },
    );
  }

  try {
    const snap = await access.db
      .collection("accountRequests")
      .doc(id)
      .get();

    if (!snap.exists) {
      return NextResponse.json(
        { error: "The account request could not be found." },
        { status: 404 },
      );
    }

    const data = snap.data() ?? {};
    const docRef = data.idDocument as Record<string, unknown> | undefined;

    if (!docRef || typeof docRef.publicId !== "string") {
      return NextResponse.json(
        { error: "No ID document is attached to this request." },
        { status: 404 },
      );
    }

    const url = cloudinary.url(docRef.publicId, {
      type:
        typeof docRef.deliveryType === "string"
          ? docRef.deliveryType
          : "authenticated",
      resource_type:
        typeof docRef.resourceType === "string"
          ? docRef.resourceType
          : "image",
      sign_url: true,
      secure: true,
      format: typeof docRef.format === "string" ? docRef.format : undefined,
    });

    return NextResponse.json({ url });
  } catch (error) {
    console.error("Failed to load account request document:", error);

    return NextResponse.json(
      { error: "We couldn't load the ID document." },
      { status: 500 },
    );
  }
}
