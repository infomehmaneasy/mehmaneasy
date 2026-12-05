import { NextResponse } from "next/server";
import {
  getAuthenticatedSupabaseUser,
  getSupabaseAuthUnavailableResponse,
  getSupabaseForRequest,
} from "@/lib/supabaseServer";
import { notifyBookingPaymentSubmitted } from "@/lib/bookingNotifications";

export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PAYMENT_MIGRATION_MESSAGE =
  "Manual booking payments are not initialized. Apply supabase/migrations/202612020002_manual_booking_payment_review.sql.";

function isMissingPaymentSchema(error) {
  return ["42P01", "PGRST202", "PGRST205", "PGRST204", "42703"].includes(error?.code);
}

export async function POST(req) {
  try {
    const user = await getAuthenticatedSupabaseUser(req);
    if (!user) return NextResponse.json({ error: "Sign in to report a payment." }, { status: 401 });

    const payload = await req.json();
    const bookingId = typeof payload.bookingId === "string" ? payload.bookingId : "";
    const amountText = typeof payload.amount === "string" ? payload.amount.trim() : String(payload.amount ?? "");
    const amount = Number(amountText);
    const transactionReference = typeof payload.transactionReference === "string"
      ? payload.transactionReference.trim()
      : "";
    if (
      !UUID_PATTERN.test(bookingId) ||
      !/^\d+(?:\.\d{1,2})?$/.test(amountText) ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      transactionReference.length < 4 ||
      transactionReference.length > 120 ||
      /[\r\n]/.test(transactionReference)
    ) {
      return NextResponse.json(
        { error: "Enter the exact deposit amount and a valid UPI transaction reference." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseForRequest(req);
    const { data: booking, error } = await supabase.rpc("submit_booking_payment", {
      p_booking_id: bookingId,
      p_amount: amount,
      p_transaction_reference: transactionReference,
    });
    if (error) {
      const knownErrors = [
        "Sign in",
        "Booking not found",
        "not awaiting a payment report",
        "exact 70% deposit amount",
        "valid UPI transaction reference",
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
      .select("id,booking_id,amount,transaction_reference,status,admin_note,submitted_at")
      .eq("booking_id", bookingId)
      .order("submitted_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (submissionError) throw submissionError;

    const notificationSent = await notifyBookingPaymentSubmitted(bookingId);
    return NextResponse.json({ booking, submission, notificationSent }, { status: 201 });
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
