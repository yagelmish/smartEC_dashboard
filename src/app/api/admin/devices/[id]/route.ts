import { NextRequest, NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth/session";
import { deleteDemoDevice } from "@/lib/demo/data";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { deleteTbDevice } from "@/lib/tb/client";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { mode, profile } = await getSessionContext();

  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (profile.role !== "admin") {
    return NextResponse.json(
      { error: "Forbidden (admin only)" },
      { status: 403 }
    );
  }

  if (mode === "demo") {
    const removed = deleteDemoDevice(id);
    if (!removed) {
      return NextResponse.json({ error: "המונה לא נמצא" }, { status: 404 });
    }
    return NextResponse.json({
      ok: true,
      mode: "demo",
      alreadyDeletedInTb: false,
    });
  }

  const supabase = createSupabaseAdminClient();
  const { data: device, error: fetchErr } = await supabase
    .from("devices")
    .select("id, tb_device_id, tb_device_name, display_name")
    .eq("id", id)
    .single();

  if (fetchErr || !device) {
    return NextResponse.json({ error: "המונה לא נמצא" }, { status: 404 });
  }

  try {
    const { alreadyDeleted } = await deleteTbDevice(
      device.tb_device_id as string
    );

    // Clean up associated alarms, alarm rules, and the device row (including customer assignment)
    const { error: alarmsErr } = await supabase
      .from("alarms")
      .delete()
      .eq("device_id", device.id);
    if (alarmsErr) {
      return NextResponse.json({ error: alarmsErr.message }, { status: 500 });
    }

    const { error: rulesErr } = await supabase
      .from("alarm_rules")
      .delete()
      .eq("device_id", device.id);
    if (rulesErr) {
      return NextResponse.json({ error: rulesErr.message }, { status: 500 });
    }

    const { error: devErr } = await supabase
      .from("devices")
      .delete()
      .eq("id", device.id);
    if (devErr) {
      return NextResponse.json({ error: devErr.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      mode: "live",
      alreadyDeletedInTb: alreadyDeleted,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "שגיאה במחיקת המונה מ-ThingsBoard";
    const status = message.includes("HTTP 403") ? 403 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
