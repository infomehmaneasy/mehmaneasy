import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseServer";

function stamp(date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error("Calendar event contains an invalid date.");
  }
  return date.replaceAll("-", "");
}

function escapeCalendarText(value) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function foldCalendarLine(line) {
  let folded = "";
  let lineBytes = 0;
  for (const character of line) {
    const characterBytes = Buffer.byteLength(character, "utf8");
    if (lineBytes + characterBytes > 75) {
      folded += "\r\n ";
      lineBytes = 1;
    }
    folded += character;
    lineBytes += characterBytes;
  }
  return folded;
}

export async function GET(_req, { params }) {
  try {
    const supabase = getSupabaseAdmin();
    const { data: property, error: propertyError } = await supabase
      .from("properties")
      .select("id,title,status,verificationStatus")
      .eq("id", params.propertyId)
      .maybeSingle();
    if (propertyError) throw propertyError;
    if (!property) return NextResponse.json({ error: "Calendar not found." }, { status: 404 });
    const { data: bookings, error: bookingsError } = await supabase
      .from("bookings")
      .select("id,check_in,check_out,status")
      .eq("property_id", params.propertyId)
      .in("status", ["confirmed", "completed"]);
    if (bookingsError) throw bookingsError;
    const { data: blocks, error: blocksError } = await supabase
      .from("property_calendar_blocks")
      .select("source_uid,check_in,check_out,summary")
      .eq("property_id", params.propertyId);
    if (blocksError) throw blocksError;
    const events = [
      ...(bookings || []).map((booking) => ({
        uid: `mehmaan-${params.propertyId}-${booking.id}`,
        start: booking.check_in,
        end: booking.check_out,
        summary: "Booked",
      })),
      ...(blocks || []).map((block) => ({
        uid: `external-${params.propertyId}-${block.source_uid}`,
        start: block.check_in,
        end: block.check_out,
        summary: block.summary || "External booking",
      })),
    ];
    const now = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Mehmaan Easy//Property Calendar//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      `X-WR-CALNAME:${escapeCalendarText(property.title || "Mehmaan Easy Stay")}`,
    ];
    events.forEach((event) => {
      lines.push(
        "BEGIN:VEVENT",
        `UID:${escapeCalendarText(event.uid)}`,
        `DTSTAMP:${now}`,
        `DTSTART;VALUE=DATE:${stamp(event.start)}`,
        `DTEND;VALUE=DATE:${stamp(event.end)}`,
        `SUMMARY:${escapeCalendarText(event.summary)}`,
        "END:VEVENT"
      );
    });
    lines.push("END:VCALENDAR");
    const calendar = `${lines.map(foldCalendarLine).join("\r\n")}\r\n`;
    return new NextResponse(calendar, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Cache-Control": "no-cache, max-age=300",
        "Content-Disposition": `inline; filename="mehmaan-${params.propertyId}.ics"`,
      },
    });
  } catch (error) {
    console.error("Error exporting property calendar:", error);
    return NextResponse.json({ error: "Unable to export calendar." }, { status: 500 });
  }
}
