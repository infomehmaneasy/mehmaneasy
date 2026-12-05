import { NextResponse } from "next/server";
import {
  getAuthenticatedSupabaseUser,
  getSupabaseAuthUnavailableResponse,
  getSupabaseForRequest,
} from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

const PAYOUT_MIGRATION_MESSAGE =
  "Host payouts are not initialized. Apply supabase/migrations/202612020001_host_payouts.sql in your Supabase project.";

function isMissingPayoutSchema(error) {
  return ["42P01", "PGRST205", "PGRST204", "42703"].includes(error?.code);
}

function accountForHost(account) {
  if (!account) return null;
  return {
    accountHolderName: account.account_holder_name,
    bankName: account.bank_name,
    accountNumberMasked: `•••• ${account.account_number.slice(-4)}`,
    ifscCode: account.ifsc_code,
    accountType: account.account_type,
    upiId: account.upi_id,
    reviewStatus: account.review_status,
    reviewNote: account.review_note,
    updatedAt: account.updated_at,
  };
}

async function getHostContext(req) {
  const supabase = getSupabaseForRequest(req);
  const user = await getAuthenticatedSupabaseUser(req);
  if (!user) return { response: NextResponse.json({ error: "Sign in to manage payout details." }, { status: 401 }) };
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw error;
  if (!profile || !["host", "admin"].includes(profile.role)) {
    return { response: NextResponse.json({ error: "Host access is required." }, { status: 403 }) };
  }
  return { supabase, user };
}

export async function GET(req) {
  try {
    const context = await getHostContext(req);
    if (context.response) return context.response;
    const [accountResult, payoutsResult] = await Promise.all([
      context.supabase
        .from("host_payout_accounts")
        .select("account_holder_name,bank_name,account_number,ifsc_code,account_type,upi_id,review_status,review_note,updated_at")
        .eq("host_id", context.user.id)
        .maybeSingle(),
      context.supabase
        .from("host_payouts")
        .select("id,booking_id,amount,currency,status,transfer_reference,paid_at,created_at")
        .eq("host_id", context.user.id)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
    if (accountResult.error) throw accountResult.error;
    if (payoutsResult.error) throw payoutsResult.error;
    return NextResponse.json({
      account: accountForHost(accountResult.data),
      payouts: payoutsResult.data || [],
    });
  } catch (error) {
    console.error("Error loading host payout details:", { code: error?.code, name: error?.name });
    const authUnavailable = getSupabaseAuthUnavailableResponse(error);
    if (authUnavailable) return authUnavailable;
    if (isMissingPayoutSchema(error)) {
      return NextResponse.json({ error: PAYOUT_MIGRATION_MESSAGE, setupRequired: true }, { status: 503 });
    }
    return NextResponse.json({ error: "Unable to load payout details." }, { status: 500 });
  }
}

export async function PUT(req) {
  try {
    const context = await getHostContext(req);
    if (context.response) return context.response;
    const payload = await req.json();
    const accountHolderName = typeof payload.accountHolderName === "string" ? payload.accountHolderName.trim() : "";
    const bankName = typeof payload.bankName === "string" ? payload.bankName.trim() : "";
    const accountNumber = typeof payload.accountNumber === "string" ? payload.accountNumber.replace(/\s/g, "") : "";
    const accountNumberConfirmation = typeof payload.accountNumberConfirmation === "string"
      ? payload.accountNumberConfirmation.replace(/\s/g, "")
      : "";
    const ifscCode = typeof payload.ifscCode === "string" ? payload.ifscCode.trim().toUpperCase() : "";
    const accountType = typeof payload.accountType === "string" ? payload.accountType : "";
    const upiId = typeof payload.upiId === "string" ? payload.upiId.trim() : "";
    if (
      accountHolderName.length < 2 || accountHolderName.length > 120 ||
      bankName.length < 2 || bankName.length > 120 ||
      !/^\d{9,18}$/.test(accountNumber) ||
      accountNumber !== accountNumberConfirmation ||
      !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifscCode) ||
      !["savings", "current"].includes(accountType) ||
      upiId.length > 120 ||
      (upiId && !/^[\w.-]{2,256}@[A-Za-z][\w.-]{1,63}$/.test(upiId))
    ) {
      return NextResponse.json(
        { error: "Enter valid bank details and confirm the account number." },
        { status: 400 }
      );
    }

    const account = {
      account_holder_name: accountHolderName,
      bank_name: bankName,
      account_number: accountNumber,
      ifsc_code: ifscCode,
      account_type: accountType,
      upi_id: upiId,
    };
    const { count: pendingPayoutCount, error: pendingPayoutError } = await context.supabase
      .from("host_payouts")
      .select("id", { count: "exact", head: true })
      .eq("host_id", context.user.id)
      .eq("status", "pending");
    if (pendingPayoutError) throw pendingPayoutError;
    if (pendingPayoutCount > 0) {
      return NextResponse.json(
        { error: "Bank details cannot be changed while a payout transfer is pending." },
        { status: 409 }
      );
    }

    const { data: existing, error: existingError } = await context.supabase
      .from("host_payout_accounts")
      .select("host_id")
      .eq("host_id", context.user.id)
      .maybeSingle();
    if (existingError) throw existingError;

    const result = existing
      ? await context.supabase.from("host_payout_accounts").update(account).eq("host_id", context.user.id).select(
          "account_holder_name,bank_name,account_number,ifsc_code,account_type,upi_id,review_status,review_note,updated_at"
        ).single()
      : await context.supabase.from("host_payout_accounts").insert({
          ...account,
          host_id: context.user.id,
        }).select(
          "account_holder_name,bank_name,account_number,ifsc_code,account_type,upi_id,review_status,review_note,updated_at"
        ).single();
    if (result.error) throw result.error;
    return NextResponse.json({ account: accountForHost(result.data) });
  } catch (error) {
    console.error("Error saving host payout details:", { code: error?.code, name: error?.name });
    const authUnavailable = getSupabaseAuthUnavailableResponse(error);
    if (authUnavailable) return authUnavailable;
    if (isMissingPayoutSchema(error)) {
      return NextResponse.json({ error: PAYOUT_MIGRATION_MESSAGE, setupRequired: true }, { status: 503 });
    }
    if (error?.message?.includes("Bank details cannot be changed while a payout transfer is pending")) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    return NextResponse.json({ error: "Unable to save payout details." }, { status: 500 });
  }
}
