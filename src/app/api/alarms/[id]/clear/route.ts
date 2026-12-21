import { NextRequest, NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth/session";
import { clearDemoAlarm } from "@/lib/demo/data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Clears (resolves) an alarm for the owning customer or admin.
 * Sync logic checks `cleared_at` so the alarm only re-opens when
 * the device reports a NEW event after clearing.
 */
export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { mode, profile } = await getSessionContext();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (mode === "demo") {
    clearDemoAlarm(id);
    return NextResponse.json({ ok: true });
  }

  const supabase = await createSupabaseServerClient();
  const nowIso = new Date().toISOString();
  const { error } = await supabase
    .from("alarms")
    .update({
      status: "cleared",
      cleared_at: nowIso,
      acked_at: nowIso,
      acked_by: profile.id,
    })
    .eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
