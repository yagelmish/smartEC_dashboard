import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth/session";
import { getDemoAlarms } from "@/lib/demo/data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AlarmItem } from "@/lib/types";

export async function GET() {
  const { mode, profile } = await getSessionContext();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (mode === "demo") {
    return NextResponse.json({ mode: "demo", alarms: getDemoAlarms() });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("alarms")
    .select("*, devices(display_name)")
    .order("started_at", { ascending: false })
    .limit(100);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const alarms: AlarmItem[] = (data ?? []).map((row) => ({
    id: row.id as string,
    deviceId: row.device_id as string,
    deviceName:
      ((row.devices as { display_name?: string } | null)?.display_name as string) ?? "מונה",
    ruleId: (row.rule_id as string | null) ?? null,
    alarmType: row.alarm_type as string,
    titleHe: row.title_he as string,
    detailsHe: (row.details_he as string | null) ?? null,
    severity: row.severity as AlarmItem["severity"],
    status: row.status as AlarmItem["status"],
    observedValue: (row.observed_value as string | null) ?? null,
    startedAt: row.started_at as string,
    ackedAt: (row.acked_at as string | null) ?? null,
    clearedAt: (row.cleared_at as string | null) ?? null,
  }));

  return NextResponse.json({ mode: "live", alarms });
}
