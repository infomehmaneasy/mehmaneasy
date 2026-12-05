import { NextResponse } from "next/server";
import { getAdminSupabaseContext } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

export async function GET(req) {
  try {
    const context = await getAdminSupabaseContext(req);
    if (context.error) {
      return NextResponse.json({ error: context.error }, { status: context.status });
    }

    const today = new Date().toISOString().slice(0, 10);
    const [propertiesResult, connectionsResult, blocksResult, overridesResult] =
      await Promise.all([
        context.supabase
          .from("properties")
          .select("id,title,city,status,verificationStatus,minimumNights")
          .order("title", { ascending: true })
          .limit(1000),
        context.supabase
          .from("property_calendar_connections")
          .select("id,property_id,name,platform,last_synced_at,last_error,created_at")
          .order("created_at", { ascending: false })
          .limit(1000),
        context.supabase
          .from("property_calendar_blocks")
          .select("property_id,check_in,check_out,summary")
          .gte("check_out", today)
          .order("check_in", { ascending: true })
          .limit(1000),
        context.supabase
          .from("property_calendar_overrides")
          .select("property_id,calendar_date,available,nightly_price,note")
          .gte("calendar_date", today)
          .order("calendar_date", { ascending: true })
          .limit(1000),
      ]);

    const queryError = [
      propertiesResult.error,
      connectionsResult.error,
      blocksResult.error,
      overridesResult.error,
    ].find(Boolean);
    if (queryError) throw queryError;

    return NextResponse.json({
      properties: propertiesResult.data || [],
      connections: (connectionsResult.data || []).map((connection) => ({
        id: connection.id,
        property_id: connection.property_id,
        name: connection.name,
        platform: connection.platform,
        last_synced_at: connection.last_synced_at,
        has_error: Boolean(connection.last_error),
      })),
      blocks: blocksResult.data || [],
      overrides: overridesResult.data || [],
    });
  } catch (error) {
    console.error("Error loading admin calendar overview:", error);
    if (["PGRST205", "PGRST204", "42P01", "42703"].includes(error?.code)) {
      return NextResponse.json(
        {
          error:
            "Calendar management is not initialized. Apply the calendar and listing workspace migrations in Supabase, then retry.",
          setupRequired: true,
        },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Unable to load calendar management data." },
      { status: 500 }
    );
  }
}
