import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import {
  getAuthenticatedSupabaseUser,
  getSupabaseAdmin,
  getSupabaseAuthUnavailableResponse,
  getSupabaseForRequest,
} from "@/lib/supabaseServer";
import { notifyBookingPaymentSubmitted } from "@/lib/bookingNotifications";

export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PAYMENT_PROOFS_BUCKET = "booking-payment-proofs";
const MAX_SCREENSHOT_SIZE = 4 * 1024 * 1024;
const SCREENSHOT_EXTENSIONS = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const PAYMENT_MIGRATION_MESSAGE =
  "Manual booking payments are not initialized. Apply supabase/migrations/202612020002_manual_booking_payment_review.sql and supabase/migrations/202612060002_payment_screenshot_and_utr_validation.sql.";

function isMissingPaymentSchema(error) {
  return ["42P01", "PGRST202", "PGRST205", "PGRST204", "42703"].includes(error?.code);
}

function hasExpectedImageSignature(contentType, bytes) {
  if (contentType === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (contentType === "image/png") {
    return [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
      .every((byte, index) => bytes[index] === byte);
  }
  if (contentType === "image/webp") {
    return bytes.toString("ascii", 0, 4) === "RIFF" &&
      bytes.toString("ascii", 8, 12) === "WEBP";
  }
  return false;
}

export async function POST(req) {
  let uploadedProofPath = null;
  try {
    const user = await getAuthenticatedSupabaseUser(req);
    if (!user) return NextResponse.json({ error: "Sign in to report a payment." }, { status: 401 });

    const isMultipart = req.headers.get("content-type")?.toLowerCase().includes("multipart/form-data");
    const contentLength = Number(req.headers.get("content-length") || 0);
    if (isMultipart && contentLength > MAX_SCREENSHOT_SIZE + 64 * 1024) {
      return NextResponse.json(
        { error: "The screenshot must be smaller than 4 MB." },
        { status: 413 }
      );
    }
    const payload = isMultipart ? await req.formData() : await req.json();
    const readString = (key) => {
      const value = isMultipart ? payload.get(key) : payload[key];
      return typeof value === "string" ? value : "";
    };
    const bookingId = readString("bookingId");
    const amountText = readString("amount").trim();
    const amount = Number(amountText);
    const transactionReference = readString("transactionReference").replace(/\s/g, "");
    const hasTransactionReference = Boolean(transactionReference);
    const screenshot = isMultipart ? payload.get("screenshot") : null;
    const hasScreenshot = Boolean(
      screenshot &&
      typeof screenshot.arrayBuffer === "function" &&
      screenshot.size > 0
    );

    if (
      !UUID_PATTERN.test(bookingId) ||
      !/^\d+(?:\.\d{1,2})?$/.test(amountText) ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      hasTransactionReference === hasScreenshot
    ) {
      return NextResponse.json(
        { error: "Enter a 12-digit UPI UTR or upload a payment screenshot." },
        { status: 400 }
      );
    }

    if (transactionReference && !/^\d{12}$/.test(transactionReference)) {
      return NextResponse.json(
        { error: "Enter the 12-digit UPI UTR from the payment details, not your UPI ID, or upload a screenshot." },
        { status: 400 }
      );
    }

    let screenshotBytes = null;
    if (hasScreenshot) {
      if (
        screenshot.size > MAX_SCREENSHOT_SIZE ||
        !Object.hasOwn(SCREENSHOT_EXTENSIONS, screenshot.type)
      ) {
        return NextResponse.json(
          { error: "Upload a JPG, PNG, or WebP payment screenshot smaller than 4 MB." },
          { status: 400 }
        );
      }
      screenshotBytes = Buffer.from(await screenshot.arrayBuffer());
      if (!hasExpectedImageSignature(screenshot.type, screenshotBytes)) {
        return NextResponse.json(
          { error: "The selected file is not a valid JPG, PNG, or WebP image." },
          { status: 400 }
        );
      }
    }

    const supabase = getSupabaseForRequest(req);
    const { data: existingBooking, error: bookingLookupError } = await supabase
      .from("bookings")
      .select("id,guest_id,status,payment_status,online_intended")
      .eq("id", bookingId)
      .maybeSingle();
    if (bookingLookupError) throw bookingLookupError;
    if (!existingBooking || existingBooking.guest_id !== user.id) {
      return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    }
    if (
      existingBooking.status !== "requested" ||
      !["awaiting_payment", "action_required"].includes(existingBooking.payment_status)
    ) {
      return NextResponse.json({ error: "This booking is not awaiting a payment report." }, { status: 400 });
    }
    if (amount !== Number(existingBooking.online_intended)) {
      return NextResponse.json(
        { error: "Enter the exact deposit amount shown for this booking." },
        { status: 400 }
      );
    }

    if (hasScreenshot) {
      const extension = SCREENSHOT_EXTENSIONS[screenshot.type];
      uploadedProofPath = `${user.id}/${bookingId}/${randomUUID()}.${extension}`;
      const { error: uploadError } = await getSupabaseAdmin()
        .storage
        .from(PAYMENT_PROOFS_BUCKET)
        .upload(uploadedProofPath, screenshotBytes, {
          cacheControl: "3600",
          contentType: screenshot.type,
          upsert: false,
        });
      if (uploadError) {
        console.error("Could not save private booking payment screenshot:", {
          code: uploadError.code,
          name: uploadError.name,
        });
        return NextResponse.json(
          { error: "The screenshot could not be saved securely. Try the UTR option or contact support." },
          { status: 503 }
        );
      }
    }

    const { data: booking, error } = await supabase.rpc("submit_booking_payment", {
      p_booking_id: bookingId,
      p_amount: amount,
      p_transaction_reference: transactionReference || null,
      p_proof_path: uploadedProofPath,
    });
    if (error) {
      if (uploadedProofPath) {
        const { error: cleanupError } = await getSupabaseAdmin()
          .storage
          .from(PAYMENT_PROOFS_BUCKET)
          .remove([uploadedProofPath]);
        if (cleanupError) {
          console.error("Could not remove an unlinked booking payment screenshot:", {
            code: cleanupError.code,
            name: cleanupError.name,
          });
        }
      }

      const knownErrors = [
        "Sign in",
        "Booking not found",
        "not awaiting a payment report",
        "exact 70%",
        "12-digit UPI UTR",
        "Submit either a UPI UTR or a payment screenshot",
      ];
      if (knownErrors.some((message) => error.message.includes(message))) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      if (error.code === "23505") {
        return NextResponse.json(
          { error: "That UPI transaction reference has already been submitted. Check the reference and contact the admin if you need help." },
          { status: 409 }
        );
      }
      throw error;
    }

    const { data: submission, error: submissionError } = await supabase
      .from("booking_payment_submissions")
      .select("id,booking_id,amount,transaction_reference,proof_path,status,admin_note,submitted_at")
      .eq("booking_id", bookingId)
      .order("submitted_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (submissionError) throw submissionError;

    const notificationSent = await notifyBookingPaymentSubmitted(bookingId);
    let submissionResponse = null;
    if (submission) {
      const { proof_path: proofPath, ...submissionDetails } = submission;
      submissionResponse = {
        ...submissionDetails,
        screenshotSubmitted: Boolean(proofPath),
      };
    }
    return NextResponse.json({ booking, submission: submissionResponse, notificationSent }, { status: 201 });
  } catch (error) {
    console.error("Error submitting booking payment report:", { code: error?.code, name: error?.name });
    const authUnavailable = getSupabaseAuthUnavailableResponse(error);
    if (authUnavailable) return authUnavailable;
    if (isMissingPaymentSchema(error)) {
      return NextResponse.json({ error: PAYMENT_MIGRATION_MESSAGE, setupRequired: true }, { status: 503 });
    }
    return NextResponse.json({ error: "Unable to submit the payment report." }, { status: 500 });
  }
}
