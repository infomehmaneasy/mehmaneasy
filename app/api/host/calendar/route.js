import { NextResponse } from "next/server";
import {
  getAuthenticatedSupabaseUser,
  getSupabaseAuthUnavailableResponse,
  getSupabaseForRequest,
} from "@/lib/supabaseServer";

function isCalendarDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

async function getOwnerContext(req, propertyId) {
  const supabase = getSupabaseForRequest(req);
  const user = await getAuthenticatedSupabaseUser(req);
  if (!user) return { response: NextResponse.json({ error: "Sign in to manage availability." }, { status: 401 }) };
  const { data: property, error } = await supabase
    .from("property_private")
    .select("propertyId")
    .eq("propertyId", propertyId)
    .eq("ownerUid", user.id)
    .maybeSingle();
  if (error) throw error;
  if (!property) return { response: NextResponse.json({ error: "Listing not found or access denied." }, { status: 404 }) };
  return { supabase, user };
}

export async function GET(req) {
  try {
    const url = new URL(req.url);
    const propertyId = url.searchParams.get("propertyId") || "";
    if (!propertyId) return NextResponse.json({ error: "A listing is required." }, { status: 400 });
    const context = await getOwnerContext(req, propertyId);
    if (context.response) return context.response;
    const { data, error } = await context.supabase
      .from("property_calendar_overrides")
      .select("calendar_date,available,nightly_price,note,updated_at")
      .eq("property_id", propertyId)
      .order("calendar_date", { ascending: true });
    if (error) throw error;
    return NextResponse.json({ overrides: data || [] });
  } catch (error) {
    console.error("Error loading host calendar overrides:", error);
    const authUnavailable = getSupabaseAuthUnavailableResponse(error);
    if (authUnavailable) return authUnavailable;
    if (["PGRST205", "PGRST204", "42P01", "42703"].includes(error.code)) {
      return NextResponse.json(
        {
          error:
            "Calendar availability is not initialized. Apply supabase/migrations/202611260002_listing_workspace.sql in your Supabase project, then retry.",
          setupRequired: true,
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: "Unable to load availability settings." }, { status: 500 });
  }
}

export async function PATCH(req) {
  try {
    const payload = await req.json();
    const propertyId = typeof payload.propertyId === "string" ? payload.propertyId : "";
    const date = payload.date;
    const nightlyPrice = payload.nightlyPrice === "" || payload.nightlyPrice == null
      ? null
      : Number(payload.nightlyPrice);
    if (
      !propertyId ||
      !isCalendarDate(date) ||
      typeof payload.available !== "boolean" ||
      (nightlyPrice !== null && (!Number.isFinite(nightlyPrice) || nightlyPrice <= 0))
    ) {
      return NextResponse.json({ error: "Provide a valid date, availability and optional nightly price." }, { status: 400 });
    }
    const context = await getOwnerContext(req, propertyId);
    if (context.response) return context.response;
    const { data, error } = await context.supabase
      .from("property_calendar_overrides")
      .upsert({
        property_id: propertyId,
        calendar_date: date,
        available: payload.available,
        nightly_price: nightlyPrice,
        note: typeof payload.note === "string" ? payload.note.trim().slice(0, 300) : "",
        updated_at: new Date().toISOString(),
      }, { onConflict: "property_id,calendar_date" })
      .select("calendar_date,available,nightly_price,note,updated_at")
      .single();
    if (error) throw error;
    return NextResponse.json({ override: data });
  } catch (error) {
    console.error("Error saving host calendar override:", error);
    const authUnavailable = getSupabaseAuthUnavailableResponse(error);
    if (authUnavailable) return authUnavailable;
    if (["PGRST205", "PGRST204", "42P01", "42703"].includes(error.code)) {
      return NextResponse.json(
        {
          error:
            "Calendar availability is not initialized. Apply supabase/migrations/202611260002_listing_workspace.sql in your Supabase project, then retry.",
          setupRequired: true,
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: "Unable to save availability." }, { status: 500 });
  }
}

export async function DELETE(req) {
  try {
    const url = new URL(req.url);
    const propertyId = url.searchParams.get("propertyId") || "";
    const date = url.searchParams.get("date") || "";
    if (!propertyId || !isCalendarDate(date)) {
      return NextResponse.json({ error: "Provide a listing and valid date." }, { status: 400 });
    }
    const context = await getOwnerContext(req, propertyId);
    if (context.response) return context.response;
    const { error } = await context.supabase
      .from("property_calendar_overrides")
      .delete()
      .eq("property_id", propertyId)
      .eq("calendar_date", date);
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error clearing host calendar override:", error);
    const authUnavailable = getSupabaseAuthUnavailableResponse(error);
    if (authUnavailable) return authUnavailable;
    if (["PGRST205", "PGRST204", "42P01", "42703"].includes(error.code)) {
      return NextResponse.json(
        {
          error:
            "Calendar availability is not initialized. Apply supabase/migrations/202611260002_listing_workspace.sql in your Supabase project, then retry.",
          setupRequired: true,
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: "Unable to clear this date override." }, { status: 500 });
  }
}
