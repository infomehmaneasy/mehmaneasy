import { NextResponse } from "next/server";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import {
  getAuthenticatedSupabaseUser,
  getSupabaseAuthUnavailableResponse,
  getSupabaseForRequest,
  getSupabaseAdmin,
} from "@/lib/supabaseServer";

function isCalendarDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isPublicAddress(address) {
  if (isIP(address) === 4) {
    const octets = address.split(".").map(Number);
    const [first, second] = octets;
    return !(
      first === 0 || first === 10 || first === 127 || first >= 224 ||
      (first === 100 && second >= 64 && second <= 127) ||
      (first === 169 && second === 254) ||
      (first === 172 && second >= 16 && second <= 31) ||
      (first === 192 && second === 168) ||
      (first === 192 && (second === 0 || second === 2)) ||
      (first === 198 && second === 51) ||
      (first === 203 && second === 0 && octets[2] === 113) ||
      (first === 198 && (second === 18 || second === 19))
    );
  }
  const normalized = address.toLowerCase();
  if (normalized.startsWith("::ffff:")) {
    return isPublicAddress(normalized.slice(7));
  }
  const firstGroup = Number.parseInt(normalized.split(":")[0] || "0", 16);
  return firstGroup >= 0x2000 && firstGroup <= 0x3fff && !normalized.startsWith("2001:db8:");
}

async function validateCalendarUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Enter a valid calendar URL.");
  }
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new Error("Calendar links must use HTTPS and cannot include credentials.");
  }
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(hostname)
    ? [{ address: hostname }]
    : await lookup(hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new Error("Calendar links must resolve to a public internet address.");
  }
  return url;
}

async function fetchCalendar(url) {
  let target = url;
  for (let redirects = 0; redirects <= 3; redirects += 1) {
    await validateCalendarUrl(target.href);
    const response = await fetch(target, {
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
      headers: { Accept: "text/calendar, text/plain;q=0.9, */*;q=0.1" },
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location || redirects === 3) throw new Error("Calendar link redirected too many times.");
      target = new URL(location, target);
      continue;
    }
    if (!response.ok) throw new Error("The external calendar could not be downloaded.");
    const reader = response.body?.getReader();
    if (!reader) throw new Error("The calendar response was empty.");
    const chunks = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > 2 * 1024 * 1024) {
        await reader.cancel();
        throw new Error("Calendar file is larger than the 2 MB limit.");
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new TextDecoder().decode(bytes);
  }
  throw new Error("The external calendar could not be downloaded.");
}

function parseIcal(text) {
  const normalized = text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "");
  const events = [];
  for (const block of normalized.split("BEGIN:VEVENT").slice(1)) {
    const body = block.split("END:VEVENT")[0];
    const fields = {};
    for (const line of body.split("\n")) {
      const colon = line.indexOf(":");
      if (colon < 0) continue;
      const keyPart = line.slice(0, colon);
      const value = line.slice(colon + 1).trim();
      const key = keyPart.split(";")[0].toUpperCase();
      fields[key] = value;
    }
    if (!fields.DTSTART || !fields.DTEND) continue;
    const parseDate = (value) => {
      const compact = value.match(/^(\d{4})(\d{2})(\d{2})/);
      return compact ? `${compact[1]}-${compact[2]}-${compact[3]}` : value.slice(0, 10);
    };
    const checkIn = parseDate(fields.DTSTART);
    const checkOut = parseDate(fields.DTEND);
    if (!isCalendarDate(checkIn) || !isCalendarDate(checkOut)) continue;
    events.push({
      source_uid: fields.UID || `${checkIn}-${checkOut}-${fields.SUMMARY || "booking"}`,
      check_in: checkIn,
      check_out: checkOut,
      summary: (fields.SUMMARY || "External booking").replace(/\\[n,;]/g, " "),
    });
  }
  return events;
}

async function ownsProperty(supabase, userId, propertyId) {
  const { data, error } = await supabase
    .from("property_private")
    .select("ownerUid")
    .eq("propertyId", propertyId)
    .maybeSingle();
  if (error) throw error;
  return data?.ownerUid === userId;
}

export async function GET(req) {
  try {
    const supabase = getSupabaseForRequest(req);
    const user = await getAuthenticatedSupabaseUser(req);
    if (!user) return NextResponse.json({ error: "Sign in to manage calendar sync." }, { status: 401 });
    const propertyId = new URL(req.url).searchParams.get("propertyId");
    if (!propertyId) return NextResponse.json({ error: "A property is required." }, { status: 400 });
    if (!(await ownsProperty(supabase, user.id, propertyId))) {
      return NextResponse.json({ error: "Only the host can manage this listing." }, { status: 403 });
    }
    const { data, error } = await supabase
      .from("property_calendar_connections")
      .select("*")
      .eq("property_id", propertyId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    const { data: blocks, error: blocksError } = await supabase
      .from("property_calendar_blocks")
      .select("source_connection_id,source_uid,check_in,check_out,summary")
      .eq("property_id", propertyId)
      .order("check_in", { ascending: true });
    if (blocksError) throw blocksError;
    return NextResponse.json({ connections: data || [], blocks: blocks || [] });
  } catch (error) {
    console.error("Error loading calendar connections:", error);
    const authUnavailable = getSupabaseAuthUnavailableResponse(error);
    if (authUnavailable) return authUnavailable;
    if (["PGRST205", "PGRST204", "42P01", "42703"].includes(error.code)) {
      return NextResponse.json(
        {
          error:
            "Calendar sync is not initialized. Apply supabase/migrations/202611260001_calendar_sync.sql in your Supabase project, then retry.",
          setupRequired: true,
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: "Unable to load calendar connections." }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const supabase = getSupabaseForRequest(req);
    const user = await getAuthenticatedSupabaseUser(req);
    if (!user) return NextResponse.json({ error: "Sign in to add a calendar." }, { status: 401 });
    const payload = await req.json();
    const propertyId = typeof payload.propertyId === "string" ? payload.propertyId : "";
    if (!(await ownsProperty(supabase, user.id, propertyId))) {
      return NextResponse.json({ error: "Only the host can manage this listing." }, { status: 403 });
    }
    if (payload.action === "sync") {
      const connectionId = typeof payload.connectionId === "string" ? payload.connectionId : "";
      const admin = getSupabaseAdmin();
      const { data: connection, error: connectionError } = await admin
        .from("property_calendar_connections")
        .select("*")
        .eq("id", connectionId)
        .eq("property_id", propertyId)
        .maybeSingle();
      if (connectionError) throw connectionError;
      if (!connection) return NextResponse.json({ error: "Calendar connection not found." }, { status: 404 });
      try {
        const safeUrl = await validateCalendarUrl(connection.import_url);
        const events = parseIcal(await fetchCalendar(safeUrl));
        const { error: deleteError } = await admin
          .from("property_calendar_blocks")
          .delete()
          .eq("property_id", propertyId)
          .eq("source_connection_id", connection.id);
        if (deleteError) throw deleteError;
        if (events.length) {
          const { error: insertError } = await admin
            .from("property_calendar_blocks")
            .insert(events.map((event) => ({
              property_id: propertyId,
              source_connection_id: connection.id,
              source_uid: event.source_uid,
              check_in: event.check_in,
              check_out: event.check_out,
              summary: event.summary,
            })));
          if (insertError) throw insertError;
        }
        const { data: updatedConnection, error: updateError } = await admin
          .from("property_calendar_connections")
          .update({ last_synced_at: new Date().toISOString(), last_error: "" })
          .eq("id", connection.id)
          .select("*")
          .single();
        if (updateError) throw updateError;
        return NextResponse.json({ connection: updatedConnection, imported: events.length });
      } catch (syncError) {
        await admin
          .from("property_calendar_connections")
          .update({ last_error: syncError.message || "Calendar sync failed." })
          .eq("id", connection.id);
        throw syncError;
      }
    }
    const name = typeof payload.name === "string" ? payload.name.trim() : "";
    const platform = typeof payload.platform === "string" ? payload.platform : "Other";
    const importUrl = typeof payload.importUrl === "string" ? payload.importUrl.trim() : "";
    if (!propertyId || name.length < 1 || name.length > 80 || !importUrl) {
      return NextResponse.json({ error: "Add a calendar name and a valid HTTPS calendar link." }, { status: 400 });
    }
    const safeUrl = await validateCalendarUrl(importUrl);
    const events = parseIcal(await fetchCalendar(safeUrl));
    const admin = getSupabaseAdmin();
    const { data: connection, error: connectionError } = await admin
      .from("property_calendar_connections")
      .insert({
        property_id: propertyId,
        name,
        platform,
        import_url: importUrl,
        last_synced_at: new Date().toISOString(),
        last_error: "",
      })
      .select("*")
      .single();
    if (connectionError) throw connectionError;
    await admin
      .from("property_calendar_blocks")
      .delete()
      .eq("property_id", propertyId)
      .eq("source_connection_id", connection.id);
    if (events.length) {
      const { error: blocksError } = await admin
        .from("property_calendar_blocks")
        .insert(events.map((event) => ({
          property_id: propertyId,
          source_connection_id: connection.id,
          source_uid: event.source_uid,
          check_in: event.check_in,
          check_out: event.check_out,
          summary: event.summary,
        })));
      if (blocksError) throw blocksError;
    }
    return NextResponse.json({ connection, imported: events.length }, { status: 201 });
  } catch (error) {
    console.error("Error syncing external calendar:", error);
    const authUnavailable = getSupabaseAuthUnavailableResponse(error);
    if (authUnavailable) return authUnavailable;
    if (["PGRST205", "PGRST204", "42P01", "42703"].includes(error.code)) {
      return NextResponse.json(
        {
          error:
            "Calendar sync is not initialized. Apply supabase/migrations/202611260001_calendar_sync.sql in your Supabase project, then retry.",
          setupRequired: true,
        },
        { status: 503 }
      );
    }
    if (
      error.message?.includes("valid calendar URL") ||
      error.message?.includes("must use HTTPS") ||
      error.message?.includes("public internet address") ||
      error.message?.includes("redirected too many") ||
      error.message?.includes("2 MB limit")
    ) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ error: error.message || "Unable to sync this calendar." }, { status: 500 });
  }
}

export async function DELETE(req) {
  try {
    const supabase = getSupabaseForRequest(req);
    const user = await getAuthenticatedSupabaseUser(req);
    if (!user) return NextResponse.json({ error: "Sign in to remove a calendar." }, { status: 401 });
    const url = new URL(req.url);
    const propertyId = url.searchParams.get("propertyId") || "";
    const connectionId = url.searchParams.get("connectionId") || "";
    if (!propertyId || !connectionId) {
      return NextResponse.json({ error: "A listing and calendar are required." }, { status: 400 });
    }
    if (!(await ownsProperty(supabase, user.id, propertyId))) {
      return NextResponse.json({ error: "Only the host can manage this listing." }, { status: 403 });
    }
    const { error } = await supabase
      .from("property_calendar_connections")
      .delete()
      .eq("property_id", propertyId)
      .eq("id", connectionId);
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error removing external calendar:", error);
    const authUnavailable = getSupabaseAuthUnavailableResponse(error);
    if (authUnavailable) return authUnavailable;
    if (["PGRST205", "PGRST204", "42P01", "42703"].includes(error.code)) {
      return NextResponse.json(
        {
          error:
            "Calendar sync is not initialized. Apply supabase/migrations/202611260001_calendar_sync.sql in your Supabase project, then retry.",
          setupRequired: true,
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: "Unable to remove this calendar." }, { status: 500 });
  }
}
