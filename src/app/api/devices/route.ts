import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth/session";
import { getAppConfig } from "@/lib/config";
import { getDemoDevices } from "@/lib/demo/data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getTbAuthMethod } from "@/lib/tb/client";
import { syncDevicesFromThingsBoard } from "@/lib/tb/sync";
import { computeKwhDelta } from "@/lib/telemetry/consumption";
import type { DeviceSummary } from "@/lib/types";

// Simple per-instance throttle so users with 0 meters don't hammer ThingsBoard on refresh
let lastAutoSyncAt = 0;
const AUTO_SYNC_COOLDOWN_MS = 60_000;

export async function GET() {
  const { mode, profile } = await getSessionContext();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (mode === "demo") {
    const devices = getDemoDevices(profile.tariffIlsPerKwh);
    return NextResponse.json({ mode: "demo", tariffIls: profile.tariffIlsPerKwh, devices });
  }

  const supabase = await createSupabaseServerClient();
  let { data: rows, error } = await supabase
    .from("devices")
    .select("*")
    .order("display_name", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // If this is a brand-new user with 0 cached meters, trigger a one-time throttled sync from TB
  const cfg = getAppConfig();
  if (
    (!rows || rows.length === 0) &&
    cfg.hasServiceRole &&
    getTbAuthMethod() !== "none" &&
    Date.now() - lastAutoSyncAt > AUTO_SYNC_COOLDOWN_MS
  ) {
    lastAutoSyncAt = Date.now();
    try {
      await syncDevicesFromThingsBoard();
      const refreshed = await supabase
        .from("devices")
        .select("*")
        .order("display_name", { ascending: true });
      if (!refreshed.error && refreshed.data) {
        rows = refreshed.data;
      }
    } catch {
      // Keep returning empty list gracefully; admin /api/health will show TB error details
    }
  }

  const { data: activeAlarms } = await supabase
    .from("alarms")
    .select("device_id")
    .eq("status", "active");

  const alarmCountByDevice = new Map<string, number>();
  for (const a of activeAlarms ?? []) {
    const id = a.device_id as string;
    alarmCountByDevice.set(id, (alarmCountByDevice.get(id) ?? 0) + 1);
  }

  const devices: DeviceSummary[] = (rows ?? []).map((r) => {
    const lastKwh = r.last_total_kwh !== null ? Number(r.last_total_kwh) : null;
    const lastMonth = r.last_month_read !== null ? Number(r.last_month_read) : null;
    const monthConsumptionKwh =
      lastKwh !== null && lastMonth !== null ? computeKwhDelta(lastMonth, lastKwh) : null;

    return {
      id: r.id as string,
      tbDeviceId: r.tb_device_id as string,
      tbDeviceName: r.tb_device_name as string,
      ownerEmail: (r.owner_email as string | null) ?? null,
      displayName: r.display_name as string,
      locationLabel: (r.location_label as string | null) ?? null,
      lastTotalKwh: lastKwh,
      lastBatteryVoltage:
        r.last_battery_voltage !== null ? Number(r.last_battery_voltage) : null,
      lastAlert: (r.last_alert as string | null) ?? null,
      lastMonthRead: lastMonth,
      monthConsumptionKwh,
      monthCostIls:
        monthConsumptionKwh !== null
          ? Math.round(monthConsumptionKwh * profile.tariffIlsPerKwh * 100) / 100
          : null,
      lastTs: (r.last_ts as string | null) ?? null,
      activeAlarmsCount: alarmCountByDevice.get(r.id as string) ?? 0,
      syncedAt: r.synced_at as string,
    };
  });

  return NextResponse.json({ mode: "live", tariffIls: profile.tariffIlsPerKwh, devices });
}
