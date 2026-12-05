import { cloudinary } from "@/lib/cloudinary/server";
import { requireAdmin } from "@/lib/server/admin-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function readString(value: string | null, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/**
 * Builds a signed, time-limited delivery URL for a stored KYC document.
 * Submissions are uploaded to Cloudinary with the `authenticated` delivery
 * type, which means the raw URL is not publicly accessible — the admin session
 * is what unlocks a signed URL here.
 */
function signDocument(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;

  const data = value as Record<string, unknown>;
  const publicId = typeof data.publicId === "string" ? data.publicId : "";

  if (!publicId) return null;

  return cloudinary.url(publicId, {
    type: typeof data.deliveryType === "string" ? data.deliveryType : "authenticated",
    resource_type:
      typeof data.resourceType === "string" ? data.resourceType : "image",
    sign_url: true,
    secure: true,
    format: typeof data.format === "string" ? data.format : undefined,
  });
}

/**
 * Returns signed URLs for the front and back documents of a single KYC
 * submission so an administrator can inspect them before approving or
 * rejecting. Administrator access is enforced by `requireAdmin`.
 */
export async function GET(request: Request) {
  const access = await requireAdmin(request);

  if (!access.ok) {
    return Response.json({ error: access.message }, { status: access.status });
  }

  const { searchParams } = new URL(request.url);
  const uid = readString(searchParams.get("uid"), 128);
  const id = readString(searchParams.get("id"), 200);

  if (!uid || !id) {
    return Response.json(
      { error: "A member and submission are required." },
      { status: 400 },
    );
  }

  try {
    const snapshot = await access.db
      .collection("users")
      .doc(uid)
      .collection("kyc")
      .doc(id)
      .get();

    if (!snapshot.exists) {
      return Response.json(
        { error: "The KYC submission could not be found." },
        { status: 404 },
      );
    }

    const data = snapshot.data() ?? {};

    return Response.json({
      documents: {
        front: signDocument(data.frontDocument),
        back: signDocument(data.backDocument),
      },
    });
  } catch (error) {
    console.error("KYC document fetch failed:", error);

    return Response.json(
      { error: "The KYC documents could not be loaded." },
      { status: 500 },
    );
  }
}
