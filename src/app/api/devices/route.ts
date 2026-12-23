import { NextRequest, NextResponse, after } from "next/server";
import { getSessionContext } from "@/lib/auth/session";
import { getAppConfig } from "@/lib/config";
import { getDemoDevices } from "@/lib/demo/data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getTbAuthMethod } from "@/lib/tb/client";
import { syncDevicesFromThingsBoard } from "@/lib/tb/sync";
import { computeKwhDelta } from "@/lib/telemetry/consumption";
import type { DeviceSummary } from "@/lib/types";

// Throttles to protect ThingsBoard from redundant bursts across refreshes
let lastAutoSyncAt = 0;
let inFlightSync: Promise<unknown> | null = null; // dedupe concurrent syncs on the same instance
const STALE_SYNC_MS = 10 * 60_000; // auto-sync when cached data is older than 10 min
const MANUAL_REFRESH_COOLDOWN_MS = 15_000; // min 15s between forced refreshes
const EMPTY_USER_COOLDOWN_MS = 60_000; // min 60s for users with 0 meters

function runSync(): Promise<unknown> {
  if (!inFlightSync) {
    inFlightSync = syncDevicesFromThingsBoard()
      .catch(() => {
        // Swallow: callers fall back to cached rows; admin /api/health shows TB error details
      })
      .finally(() => {
        inFlightSync = null;
      });
  }
  return inFlightSync;
}

export async function GET(request: NextRequest) {
  const { mode, profile } = await getSessionContext();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (mode === "demo") {
    const devices = getDemoDevices(profile.tariffIlsPerKwh);
    return NextResponse.json({ mode: "demo", tariffIls: profile.tariffIlsPerKwh, devices });
  }

  const forceRefresh = request.nextUrl.searchParams.get("refresh") === "1";

  const supabase = await createSupabaseServerClient();
  let { data: rows, error } = await supabase
    .from("devices")
    .select("*")
    .order("display_name", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const cfg = getAppConfig();
  const canSync = cfg.hasServiceRole && getTbAuthMethod() !== "none";
  const now = Date.now();
  const newestSyncMs = (rows ?? []).reduce((max, r) => {
    const t = r.synced_at ? new Date(r.synced_at as string).getTime() : 0;
    return Number.isFinite(t) && t > max ? t : max;
  }, 0);

  const isEmpty = !rows || rows.length === 0;
  const isStale = newestSyncMs === 0 || now - newestSyncMs > STALE_SYNC_MS;

  const cooldownOk = (ms: number) => now - lastAutoSyncAt > ms;

  // Blocking sync: only when the user explicitly asked (refresh button) or has nothing to show yet.
  const shouldSyncBlocking =
    canSync &&
    ((forceRefresh && cooldownOk(MANUAL_REFRESH_COOLDOWN_MS)) ||
      (isEmpty && cooldownOk(EMPTY_USER_COOLDOWN_MS)));

  // Stale-while-revalidate: return cached rows immediately, sync after the response is sent.
  const shouldSyncInBackground =
    canSync && !shouldSyncBlocking && !isEmpty && isStale && cooldownOk(MANUAL_REFRESH_COOLDOWN_MS);

  let syncing = false;

  if (shouldSyncBlocking) {
    lastAutoSyncAt = now;
    await runSync();
    const refreshed = await supabase
      .from("devices")
      .select("*")
      .order("display_name", { ascending: true });
    if (!refreshed.error && refreshed.data) {
      rows = refreshed.data;
    }
  } else if (shouldSyncInBackground) {
    lastAutoSyncAt = now;
    syncing = true;
    // after() keeps the function alive (waitUntil on Vercel) without delaying the response.
    after(() => runSync());
  } else if (inFlightSync && isStale) {
    syncing = true; // a sync is already running; tell the client to poll for fresh data soon
  }

  const { data: activeAlarms } = await supabase
    .from("alarms")
    .select("device_id, alarm_type")
    .eq("status", "active");

  const alarmCountByDevice = new Map<string, number>();
  const activePowerLossDevices = new Set<string>();
  for (const a of activeAlarms ?? []) {
    const id = a.device_id as string;
    alarmCountByDevice.set(id, (alarmCountByDevice.get(id) ?? 0) + 1);
    if (a.alarm_type === "power_loss") {
      activePowerLossDevices.add(id);
    }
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
      hasActivePowerLoss: activePowerLossDevices.has(r.id as string),
      syncedAt: r.synced_at as string,
    };
  });

  return NextResponse.json({
    mode: "live",
    tariffIls: profile.tariffIlsPerKwh,
    devices,
    syncing,
  });
}
