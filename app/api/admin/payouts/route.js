import { NextResponse } from "next/server";
import {
  getAdminSupabaseContext,
  getSupabaseAdmin,
  getSupabaseAuthUnavailableResponse,
} from "@/lib/supabaseServer";
import { notifyHostPayoutTransferred } from "@/lib/bookingNotifications";

export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PAYOUT_MIGRATION_MESSAGE =
  "Host payouts are not initialized. Apply supabase/migrations/202612020001_host_payouts.sql in your Supabase project.";

function isMissingPayoutSchema(error) {
  return ["42P01", "PGRST202", "PGRST205", "PGRST204", "42703"].includes(error?.code);
}

function isKnownPayoutError(message = "") {
  return [
    "Admin access required",
    "Enter a valid payout amount",
    "Add a valid reference",
    "Payout notes must",
    "Completed booking not found",
    "Payouts can only be recorded",
    "bank details must be verified",
    "before completing a transfer",
    "exceeds the remaining booking balance",
    "Enter a valid bank transfer reference",
    "Pending payout not found",
  ].some((known) => message.includes(known));
}

async function adminContext(req) {
  const context = await getAdminSupabaseContext(req);
  if (context.error) {
    return { response: NextResponse.json({ error: context.error }, { status: context.status }) };
  }
  return context;
}

export async function GET(req) {
  try {
    const context = await adminContext(req);
    if (context.response) return context.response;
    const adminSupabase = getSupabaseAdmin();
    const [accountsResult, bookingsResult, payoutsResult] = await Promise.all([
      adminSupabase.from("host_payout_accounts").select("*").order("updated_at", { ascending: false }).limit(200),
      adminSupabase.from("bookings")
        .select("id,host_id,property_id,check_in,check_out,subtotal,currency,status")
        .eq("status", "completed")
        .order("check_out", { ascending: false })
        .limit(500),
      adminSupabase.from("host_payouts").select("*").order("created_at", { ascending: false }).limit(500),
    ]);
    if (accountsResult.error) throw accountsResult.error;
    if (bookingsResult.error) throw bookingsResult.error;
    if (payoutsResult.error) throw payoutsResult.error;

    const accounts = accountsResult.data || [];
    const bookings = bookingsResult.data || [];
    const payouts = payoutsResult.data || [];
    const profileIds = [...new Set([
      ...accounts.map((account) => account.host_id),
      ...bookings.map((booking) => booking.host_id),
    ])];
    const propertyIds = [...new Set(bookings.map((booking) => booking.property_id))];
    const [profilesResult, propertiesResult] = await Promise.all([
      profileIds.length
        ? adminSupabase.from("profiles").select("id,name,email,phone").in("id", profileIds)
        : Promise.resolve({ data: [], error: null }),
      propertyIds.length
        ? adminSupabase.from("properties").select("id,title,city").in("id", propertyIds)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (profilesResult.error) throw profilesResult.error;
    if (propertiesResult.error) throw propertiesResult.error;

    const profiles = new Map((profilesResult.data || []).map((profile) => [profile.id, profile]));
    const properties = new Map((propertiesResult.data || []).map((property) => [property.id, property]));
    const accountsByHost = new Map(accounts.map((account) => [account.host_id, account]));
    const reservedByBooking = new Map();
    for (const payout of payouts) {
      if (payout.status === "pending" || payout.status === "paid") {
        reservedByBooking.set(
          payout.booking_id,
          (reservedByBooking.get(payout.booking_id) || 0) + Number(payout.amount)
        );
      }
    }

    return NextResponse.json({
      accounts: accounts.map((account) => ({
        ...account,
        host: profiles.get(account.host_id) || null,
      })),
      bookings: bookings.map((booking) => ({
        ...booking,
        host: profiles.get(booking.host_id) || null,
        property: properties.get(booking.property_id) || null,
        availableAmount: Math.max(0, Number(booking.subtotal) - (reservedByBooking.get(booking.id) || 0)),
        hasVerifiedAccount: accountsByHost.get(booking.host_id)?.review_status === "verified",
      })),
      payouts: payouts.map((payout) => ({
        ...payout,
        host: profiles.get(payout.host_id) || null,
        booking: bookings.find((booking) => booking.id === payout.booking_id)
          ? {
              ...bookings.find((booking) => booking.id === payout.booking_id),
              property: properties.get(bookings.find((booking) => booking.id === payout.booking_id).property_id) || null,
            }
          : null,
      })),
    });
  } catch (error) {
    console.error("Error loading admin payouts:", { code: error?.code, name: error?.name });
    const authUnavailable = getSupabaseAuthUnavailableResponse(error);
    if (authUnavailable) return authUnavailable;
    if (isMissingPayoutSchema(error)) {
      return NextResponse.json({ error: PAYOUT_MIGRATION_MESSAGE, setupRequired: true }, { status: 503 });
    }
    return NextResponse.json({ error: "Unable to load host payout information." }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const context = await adminContext(req);
    if (context.response) return context.response;
    const payload = await req.json();
    const bookingId = typeof payload.bookingId === "string" ? payload.bookingId : "";
    const hostId = typeof payload.hostId === "string" ? payload.hostId : "";
    const amountText = typeof payload.amount === "string" ? payload.amount.trim() : String(payload.amount ?? "");
    const amount = Number(amountText);
    const fundsReference = typeof payload.fundsReference === "string" ? payload.fundsReference.trim() : "";
    const notes = typeof payload.notes === "string" ? payload.notes.trim() : "";
    if (
      !UUID_PATTERN.test(bookingId) ||
      !UUID_PATTERN.test(hostId) ||
      !/^\d+(?:\.\d{1,2})?$/.test(amountText) ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      fundsReference.length < 4 ||
      fundsReference.length > 120 ||
      notes.length > 500 ||
      payload.confirmFundsReceived !== true
    ) {
      return NextResponse.json(
        { error: "Select a completed stay, enter a valid amount and funds reference, and confirm funds were received." },
        { status: 400 }
      );
    }
    const { data: payoutId, error } = await context.supabase.rpc("admin_create_host_payout", {
      p_host_id: hostId,
      p_booking_id: bookingId,
      p_amount: amount,
      p_funds_reference: fundsReference,
      p_notes: notes,
    });
    if (error) {
      if (isKnownPayoutError(error.message)) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      throw error;
    }
    return NextResponse.json({ payoutId }, { status: 201 });
  } catch (error) {
    console.error("Error creating host payout record:", { code: error?.code, name: error?.name });
    const authUnavailable = getSupabaseAuthUnavailableResponse(error);
    if (authUnavailable) return authUnavailable;
    if (isMissingPayoutSchema(error)) {
      return NextResponse.json({ error: PAYOUT_MIGRATION_MESSAGE, setupRequired: true }, { status: 503 });
    }
    return NextResponse.json({ error: "Unable to create the payout record." }, { status: 500 });
  }
}

export async function PATCH(req) {
  try {
    const context = await adminContext(req);
    if (context.response) return context.response;
    const payload = await req.json();
    const action = typeof payload.action === "string" ? payload.action : "";
    if (action === "review_account") {
      const hostId = typeof payload.hostId === "string" ? payload.hostId : "";
      const reviewStatus = typeof payload.reviewStatus === "string" ? payload.reviewStatus : "";
      const reviewNote = typeof payload.reviewNote === "string" ? payload.reviewNote.trim() : "";
      if (
        !UUID_PATTERN.test(hostId) ||
        !["verified", "action_required"].includes(reviewStatus) ||
        (reviewStatus === "action_required" && (reviewNote.length < 5 || reviewNote.length > 500)) ||
        reviewNote.length > 500
      ) {
        return NextResponse.json({ error: "Provide a valid payout account review and note." }, { status: 400 });
      }
      const adminSupabase = getSupabaseAdmin();
      if (reviewStatus === "action_required") {
        const { count, error: pendingError } = await adminSupabase
          .from("host_payouts")
          .select("id", { count: "exact", head: true })
          .eq("host_id", hostId)
          .eq("status", "pending");
        if (pendingError) throw pendingError;
        if (count > 0) {
          return NextResponse.json(
            { error: "Complete or resolve the pending transfer before requesting bank detail changes." },
            { status: 409 }
          );
        }
      }
      const { data, error } = await adminSupabase
        .from("host_payout_accounts")
        .update({
          review_status: reviewStatus,
          review_note: reviewStatus === "verified" ? "" : reviewNote,
          reviewed_by: context.user.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq("host_id", hostId)
        .select("host_id,review_status,review_note,reviewed_at")
        .maybeSingle();
      if (error) throw error;
      if (!data) return NextResponse.json({ error: "Payout account not found." }, { status: 404 });
      return NextResponse.json({ account: data });
    }

    const payoutId = typeof payload.payoutId === "string" ? payload.payoutId : "";
    const transferReference = typeof payload.transferReference === "string" ? payload.transferReference.trim() : "";
    if (
      action !== "mark_paid" ||
      !UUID_PATTERN.test(payoutId) ||
      transferReference.length < 4 ||
      transferReference.length > 100 ||
      /[\r\n]/.test(transferReference)
    ) {
      return NextResponse.json({ error: "Enter a valid bank transfer reference." }, { status: 400 });
    }
    const { data: updatedId, error } = await context.supabase.rpc("admin_mark_host_payout_paid", {
      p_payout_id: payoutId,
      p_transfer_reference: transferReference,
    });
    if (error) {
      if (isKnownPayoutError(error.message)) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      throw error;
    }
    const notificationSent = await notifyHostPayoutTransferred(updatedId);
    return NextResponse.json({ payoutId: updatedId, notificationSent });
  } catch (error) {
    console.error("Error updating host payout:", { code: error?.code, name: error?.name });
    const authUnavailable = getSupabaseAuthUnavailableResponse(error);
    if (authUnavailable) return authUnavailable;
    if (isMissingPayoutSchema(error)) {
      return NextResponse.json({ error: PAYOUT_MIGRATION_MESSAGE, setupRequired: true }, { status: 503 });
    }
    return NextResponse.json({ error: "Unable to update the payout." }, { status: 500 });
  }
}
