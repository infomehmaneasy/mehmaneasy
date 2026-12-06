import { NextResponse } from "next/server";
import {
  getAdminSupabaseContext,
  getSupabaseAuthUnavailableResponse,
} from "@/lib/supabaseServer";
import {
  notifyBookingPaymentReviewed,
  notifyBookingPaymentRefunded,
} from "@/lib/bookingNotifications";

export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PAYMENT_MIGRATION_MESSAGE =
  "Manual booking payments are not initialized. Apply supabase/migrations/202612020002_manual_booking_payment_review.sql.";
const PAYMENT_VERIFICATION_FIX_MESSAGE =
  "Payment verification needs a database update. Apply supabase/migrations/202612060001_fix_payment_verification_status.sql.";

function isMissingPaymentSchema(error) {
  return ["42P01", "PGRST202", "PGRST205", "PGRST204", "42703"].includes(error?.code);
}

export async function PATCH(req) {
  try {
    const context = await getAdminSupabaseContext(req);
    if (context.error) {
      return NextResponse.json({ error: context.error }, { status: context.status });
    }

    const payload = await req.json();
    const bookingId = typeof payload.bookingId === "string" ? payload.bookingId : "";
    const action = typeof payload.action === "string" ? payload.action : "";
    const note = typeof payload.note === "string" ? payload.note.trim() : "";
    const refundReference = typeof payload.refundReference === "string"
      ? payload.refundReference.trim()
      : "";

    if (!UUID_PATTERN.test(bookingId)) {
      return NextResponse.json({ error: "Select a valid booking." }, { status: 400 });
    }
    if (action === "verify" || action === "action_required") {
      if (
        note.length > 500 ||
        (action === "action_required" && (note.length < 5 || /[\r\n]/.test(note)))
      ) {
        return NextResponse.json(
          { error: "Add a payment review note between 5 and 500 characters." },
          { status: 400 }
        );
      }
      const { data: booking, error } = await context.supabase.rpc("admin_review_booking_payment", {
        p_booking_id: bookingId,
        p_action: action,
        p_admin_note: note,
      });
      if (error) {
        if ([
          "Admin access required",
          "Choose a valid payment review action",
          "payment review note",
          "submitted payment report was not found",
        ].some((message) => error.message.includes(message))) {
          return NextResponse.json({ error: error.message }, { status: 400 });
        }
        throw error;
      }
      const notificationSent = await notifyBookingPaymentReviewed(bookingId, action);
      return NextResponse.json({ booking, notificationSent });
    }

    if (
      action !== "refund" ||
      refundReference.length < 4 ||
      refundReference.length > 120 ||
      /[\r\n]/.test(refundReference)
    ) {
      return NextResponse.json({ error: "Enter a valid refund reference." }, { status: 400 });
    }
    const { data: booking, error } = await context.supabase.rpc("admin_mark_booking_payment_refunded", {
      p_booking_id: bookingId,
      p_refund_reference: refundReference,
    });
    if (error) {
      if ([
        "Admin access required",
        "valid refund reference",
        "not awaiting a manual refund",
        "payment record for this refund was not found",
      ].some((message) => error.message.includes(message))) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      throw error;
    }
    const notificationSent = await notifyBookingPaymentRefunded(bookingId);
    return NextResponse.json({ booking, notificationSent });
  } catch (error) {
    console.error("Error reviewing booking payment:", { code: error?.code, name: error?.name });
    const authUnavailable = getSupabaseAuthUnavailableResponse(error);
    if (authUnavailable) return authUnavailable;
    if (isMissingPaymentSchema(error)) {
      return NextResponse.json({ error: PAYMENT_MIGRATION_MESSAGE, setupRequired: true }, { status: 503 });
    }
    if (
      error?.code === "23514" &&
      error?.message?.includes("booking_payment_submissions_status_check")
    ) {
      return NextResponse.json(
        { error: PAYMENT_VERIFICATION_FIX_MESSAGE, setupRequired: true },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: "Unable to update the booking payment review." }, { status: 500 });
  }
}
