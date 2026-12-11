import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getFirebaseAdmin } from "@/lib/firebase/admin";
import {
  cloudinary,
  uploadImage,
  MAX_UPLOAD_SIZE,
  ALLOWED_IMAGE_TYPES,
} from "@/lib/cloudinary/server";

export const runtime = "nodejs";

const ID_TYPES = ["passport", "national", "drivers", "permit"];

function trimString(value: FormDataEntryValue | null, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

/**
 * Public endpoint that accepts a "Find Your QFS Account" request. The
 * submitter provides their email, phone number, government ID details, and
 * a scan/photo of the ID document. The request is stored for an
 * administrator to review before an account is created.
 */
export async function POST(request: NextRequest) {
  let uploadedPublicId: string | null = null;

  try {
    const formData = await request.formData();

    const governmentName = trimString(formData.get("governmentName"), 120);
    const email = trimString(formData.get("email"), 160).toLowerCase();
    const phone = trimString(formData.get("phone"), 32);
    const idType = trimString(formData.get("idType"), 32);
    const idNumber = trimString(formData.get("idNumber"), 60);

    if (!governmentName || !email || !phone || !idType || !idNumber) {
      return NextResponse.json(
        {
          error:
            "Government-issued name, email, phone number, and government ID details are required.",
        },
        { status: 400 },
      );
    }

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 },
      );
    }

    if (!ID_TYPES.includes(idType)) {
      return NextResponse.json(
        { error: "Please select a valid government ID type." },
        { status: 400 },
      );
    }

    const idDocument = formData.get("idDocument");

    if (!idDocument || !(idDocument instanceof File) || idDocument.size === 0) {
      return NextResponse.json(
        { error: "Please upload a photo of your government ID document." },
        { status: 400 },
      );
    }

    if (!ALLOWED_IMAGE_TYPES.includes(idDocument.type)) {
      return NextResponse.json(
        { error: "Only JPG and PNG documents are accepted." },
        { status: 400 },
      );
    }

    if (idDocument.size > MAX_UPLOAD_SIZE) {
      return NextResponse.json(
        { error: "The ID document must not exceed 5MB." },
        { status: 400 },
      );
    }

    const { db } = getFirebaseAdmin();

    // Prevent duplicate pending requests for the same email.
    const existing = await db
      .collection("accountRequests")
      .where("email", "==", email)
      .where("status", "in", ["pending", "approved"])
      .limit(1)
      .get();

    if (!existing.empty) {
      const first = existing.docs[0].data();
      const status = typeof first.status === "string" ? first.status : "pending";

      if (status === "approved") {
        return NextResponse.json(
          {
            error:
              "An account request for this email has already been approved. Please check your email for your login details.",
          },
          { status: 409 },
        );
      }

      return NextResponse.json(
        {
          error:
            "A request for this email is already pending review. Please wait for our team to process it.",
        },
        { status: 409 },
      );
    }

    const uploaded = await uploadImage(idDocument, {
      folder: "account-requests",
      type: "authenticated",
    });

    uploadedPublicId = uploaded.public_id;

    const ref = await db.collection("accountRequests").add({
      governmentName,
      email,
      phone,
      idType,
      idNumber,
      idDocument: {
        publicId: uploaded.public_id,
        format: uploaded.format,
        resourceType: "image",
        deliveryType: "authenticated",
      },
      status: "pending",
      createdAt: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({
      success: true,
      requestId: ref.id,
      message:
        "Your account request has been received. Our team will review your information and contact you by email.",
    });
  } catch (error) {
    console.error("Account request submission failed:", error);

    if (uploadedPublicId) {
      await cloudinary.uploader
        .destroy(uploadedPublicId, {
          resource_type: "image",
          type: "authenticated",
        })
        .catch(() => undefined);
    }

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "We couldn't submit your request. Please try again.",
      },
      { status: 400 },
    );
  }
}
