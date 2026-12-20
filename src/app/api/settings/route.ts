import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth/session";
import { updateDemoProfile } from "@/lib/demo/data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const settingsSchema = z.object({
  fullName: z.string().min(1).max(100).optional(),
  phone: z.string().max(30).nullable().optional(),
  tariffIlsPerKwh: z.number().min(0.05).max(10).optional(),
  notifyEmail: z.boolean().optional(),
  notifyBatteryThreshold: z.number().min(2.5).max(4.2).optional(),
  notifyOfflineHours: z.number().int().min(1).max(168).optional(),
  quietHoursStart: z.string().nullable().optional(),
  quietHoursEnd: z.string().nullable().optional(),
});

export async function GET() {
  const { mode, profile } = await getSessionContext();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ mode, profile });
}

export async function PATCH(request: NextRequest) {
  const { mode, profile } = await getSessionContext();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid settings payload" }, { status: 400 });
  }

  if (mode === "demo") {
    const updated = updateDemoProfile(parsed.data);
    return NextResponse.json({ mode: "demo", profile: updated });
  }

  const supabase = await createSupabaseServerClient();
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (parsed.data.fullName !== undefined) patch.full_name = parsed.data.fullName;
  if (parsed.data.phone !== undefined) patch.phone = parsed.data.phone;
  if (parsed.data.tariffIlsPerKwh !== undefined) {
    if (profile.role !== "admin") {
      return NextResponse.json(
        { error: "רק מנהל מערכת יכול לשנות את תעריף החשמל" },
        { status: 403 }
      );
    }
    patch.tariff_ils_per_kwh = parsed.data.tariffIlsPerKwh;
  }
  if (parsed.data.notifyEmail !== undefined) patch.notify_email = parsed.data.notifyEmail;
  if (parsed.data.notifyBatteryThreshold !== undefined)
    patch.notify_battery_threshold = parsed.data.notifyBatteryThreshold;
  if (parsed.data.notifyOfflineHours !== undefined)
    patch.notify_offline_hours = parsed.data.notifyOfflineHours;
  if (parsed.data.quietHoursStart !== undefined)
    patch.quiet_hours_start = parsed.data.quietHoursStart;
  if (parsed.data.quietHoursEnd !== undefined)
    patch.quiet_hours_end = parsed.data.quietHoursEnd;

  const { error } = await supabase.from("profiles").update(patch).eq("id", profile.id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const refreshed = await getSessionContext();
  return NextResponse.json({ mode: "live", profile: refreshed.profile });
}
