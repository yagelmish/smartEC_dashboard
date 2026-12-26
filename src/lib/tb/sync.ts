import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { analyzeBatteryTrend } from "@/lib/telemetry/battery";
import type { TelemetryPoint } from "@/lib/types";
import {
  getDeviceLatestTelemetry,
  getDeviceServerAttributes,
  getDeviceTelemetryHistory,
  isAssignedCustomerId,
  listAllTbCustomers,
  listAllTbDevices,
} from "./client";

function parseNumber(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const parsed = Number.parseFloat(val);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export interface SyncResult {
  syncedDevices: number;
  assignedDevices: number;
  deletedDevices: number;
  openedAlarms: number;
  errors: string[];
}

/**
 * Pulls devices, customer emails, server attributes, and latest telemetry
 * from ThingsBoard REST API (READ-ONLY!) and upserts them into Supabase.
 * Devices deleted from ThingsBoard are pruned from Supabase along with their
 * alarms, alarm rules, and customer assignments.
 *
 * Also checks simple alarm conditions (offline > 30h, battery < 3.35V, power loss).
 */
export async function syncDevicesFromThingsBoard(): Promise<SyncResult> {
  const supabase = createSupabaseAdminClient();
  const errors: string[] = [];

  const [tbDevices, tbCustomers] = await Promise.all([
    listAllTbDevices(),
    listAllTbCustomers(),
  ]);

  const customerEmailById = new Map<string, string>();
  for (const c of tbCustomers) {
    const email = (c.email || (c.title.includes("@") ? c.title : "")).trim().toLowerCase();
    if (email) {
      customerEmailById.set(c.id.id, email);
    }
  }

  let syncedDevices = 0;
  let assignedDevices = 0;
  let openedAlarms = 0;

  for (const d of tbDevices) {
    try {
      const tbId = d.id.id;
      const [attrs, latest] = await Promise.all([
        getDeviceServerAttributes(tbId).catch((err) => {
          errors.push(`${d.name} (attrs): ${err instanceof Error ? err.message : String(err)}`);
          return {} as Record<string, unknown>;
        }),
        getDeviceLatestTelemetry(tbId, ["total_kwh", "battery_voltage", "alert"]).catch(
          (err) => {
            errors.push(`${d.name} (telemetry): ${err instanceof Error ? err.message : String(err)}`);
            return {} as Record<string, Array<{ ts: number; value: string | number | boolean | null }>>;
          }
        ),
      ]);

      // Determine owner email: prefer TB customer assignment (set by Make), fallback to attribute "email"
      let ownerEmail: string | null = null;
      if (isAssignedCustomerId(d.customerId)) {
        ownerEmail = customerEmailById.get(d.customerId!.id) ?? null;
      }
      if (!ownerEmail && typeof attrs.email === "string" && attrs.email.trim()) {
        ownerEmail = attrs.email.trim().toLowerCase();
      }
      if (ownerEmail) assignedDevices++;

      const attrLabel = typeof attrs.label === "string" && attrs.label.trim() ? attrs.label.trim() : null;
      const displayName = d.label?.trim() || attrLabel || d.name;

      // ThingsBoard returns { ts: now, value: null } for keys that have never been reported
      const firstNonNull = (
        arr: Array<{ ts: number; value: string | number | boolean | null }> | undefined
      ) => arr?.find((pt) => pt.value !== null && pt.value !== undefined);

      const kwhPt = firstNonNull(latest.total_kwh);
      const battPt = firstNonNull(latest.battery_voltage);
      const alertPt = firstNonNull(latest.alert);

      const lastTotalKwh = kwhPt ? parseNumber(kwhPt.value) : null;
      const lastBatteryVoltage = battPt ? parseNumber(battPt.value) : null;
      const lastAlert = alertPt ? String(alertPt.value) : null;
      const lastMonthRead = parseNumber(attrs.last_month_read);

      const newestTs = Math.max(kwhPt?.ts ?? 0, battPt?.ts ?? 0, alertPt?.ts ?? 0);
      const lastTsIso = newestTs > 0 ? new Date(newestTs).toISOString() : null;

      const { data: upserted, error: upsertErr } = await supabase
        .from("devices")
        .upsert(
          {
            tb_device_id: tbId,
            tb_device_name: d.name,
            owner_email: ownerEmail,
            display_name: displayName,
            last_total_kwh: lastTotalKwh,
            last_battery_voltage: lastBatteryVoltage,
            last_alert: lastAlert,
            last_month_read: lastMonthRead,
            last_ts: lastTsIso,
            synced_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: "tb_device_id" }
        )
        .select("id")
        .single();

      if (upsertErr) {
        errors.push(`${d.name}: ${upsertErr.message}`);
        continue;
      }

      syncedDevices++;

      // Lightweight automatic alarm checks (respecting user-cleared alarms)
      if (upserted?.id) {
        const deviceId = upserted.id as string;

        // Fetch most recent cleared_at per alarm_type so cleared alarms only re-open on NEW events
        const { data: recentCleared } = await supabase
          .from("alarms")
          .select("alarm_type, cleared_at")
          .eq("device_id", deviceId)
          .eq("status", "cleared")
          .not("cleared_at", "is", null)
          .order("cleared_at", { ascending: false });

        const lastClearedMsByType = new Map<string, number>();
        for (const row of recentCleared ?? []) {
          const type = row.alarm_type as string;
          if (!lastClearedMsByType.has(type) && row.cleared_at) {
            const ms = new Date(row.cleared_at as string).getTime();
            if (Number.isFinite(ms)) lastClearedMsByType.set(type, ms);
          }
        }

        const checks: Array<{
          alarmType: string;
          active: boolean;
          titleHe: string;
          detailsHe: string;
          severity: "warning" | "critical";
          observedValue: string;
        }> = [];

        if (lastTsIso) {
          const nowMs = Date.now();
          const hoursSilent = (nowMs - new Date(lastTsIso).getTime()) / 3_600_000;
          const offlineClearedMs = lastClearedMsByType.get("offline") ?? 0;
          const pastOfflineCooldown = nowMs - offlineClearedMs > 24 * 3_600_000;
          checks.push({
            alarmType: "offline",
            active: hoursSilent > 30 && pastOfflineCooldown,
            titleHe: "המונה לא מדווח",
            detailsHe: `לא התקבל דיווח מזה ${Math.round(hoursSilent)} שעות`,
            severity: hoursSilent > 60 ? "critical" : "warning",
            observedValue: `${Math.round(hoursSilent)} שעות`,
          });
        }

        if (lastBatteryVoltage !== null && battPt) {
          const battClearedMs = lastClearedMsByType.get("low_battery") ?? 0;
          const isNewBattReading = battPt.ts > battClearedMs;
          checks.push({
            alarmType: "low_battery",
            active: lastBatteryVoltage < 3.35 && isNewBattReading,
            titleHe: "סוללת גיבוי חלשה",
            detailsHe: `מתח הסוללה ירד ל-${lastBatteryVoltage.toFixed(2)}V`,
            severity: lastBatteryVoltage < 3.15 ? "critical" : "warning",
            observedValue: `${lastBatteryVoltage.toFixed(2)}V`,
          });

          // Check 30-day declining battery trend (energy balance / charging clip check)
          // Only considers points AFTER the last time the user cleared this alarm.
          try {
            const nowMs = Date.now();
            const drainClearedMs = lastClearedMsByType.get("battery_drain") ?? 0;
            const battHist = await getDeviceTelemetryHistory({
              tbDeviceId: tbId,
              keys: ["battery_voltage"],
              startTs: Math.max(nowMs - 31 * 86_400_000, drainClearedMs),
              endTs: nowMs,
              agg: "NONE",
              limit: 200,
            });
            const battPoints: TelemetryPoint[] = (battHist.battery_voltage ?? [])
              .filter((p) => p.value !== null && p.value !== undefined && p.ts > drainClearedMs)
              .map((p) => ({ ts: p.ts, value: Number.parseFloat(String(p.value)) }))
              .filter((p) => Number.isFinite(p.value));

            const trend = analyzeBatteryTrend(battPoints, nowMs);
            checks.push({
              alarmType: "battery_drain",
              active: trend.draining,
              titleHe: "בעיית טעינה בסוללה",
              detailsHe:
                "הסוללה בירידה מתמשכת ב-30 הימים האחרונים ללא טעינה. מומלץ לבדוק את חיבור קליפס הטעינה.",
              severity: "warning",
              observedValue:
                trend.startV !== null && trend.endV !== null
                  ? `${trend.startV.toFixed(2)}V → ${trend.endV.toFixed(2)}V`
                  : "ירידה רציפה",
            });
          } catch (err) {
            errors.push(
              `${d.name} (battery trend): ${err instanceof Error ? err.message : String(err)}`
            );
          }
        }

        if (lastAlert === "power_loss_detected" && alertPt) {
          const powerLossClearedMs = lastClearedMsByType.get("power_loss") ?? 0;
          const isNewAlert = alertPt.ts > powerLossClearedMs;
          const isRecent = Date.now() - alertPt.ts < 48 * 3_600_000;
          // Ignore the initial boot alert every new meter sends right after provisioning
          // (main_c3.cpp sets pending_power_loss_alert = true at end of startup sequence).
          const deviceCreatedMs = typeof d.createdTime === "number" ? d.createdTime : 0;
          const isInitialBootGrace =
            deviceCreatedMs > 0 && alertPt.ts - deviceCreatedMs < 30 * 60_000;
          const isValidTs = alertPt.ts >= 946_684_800_000; // >= year 2000

          checks.push({
            alarmType: "power_loss",
            active: isValidTs && !isInitialBootGrace && isRecent && isNewAlert,
            titleHe: "זוהתה הפסקת חשמל",
            detailsHe:
              "בעקבות נפילת המתח ייתכן אי-דיוק בקריאת המונה. מומלץ לוודא את הערך מול המונה הפיזי.",
            severity: "critical",
            observedValue: "power_loss_detected",
          });
        }

        for (const check of checks) {
          const { data: existing } = await supabase
            .from("alarms")
            .select("id, status")
            .eq("device_id", deviceId)
            .eq("alarm_type", check.alarmType)
            .in("status", ["active", "acked"])
            .limit(1);

          if (check.active && (!existing || existing.length === 0)) {
            await supabase.from("alarms").insert({
              device_id: deviceId,
              alarm_type: check.alarmType,
              title_he: check.titleHe,
              details_he: check.detailsHe,
              severity: check.severity,
              status: "active",
              observed_value: check.observedValue,
            });
            openedAlarms++;
          } else if (!check.active && existing && existing.length > 0) {
            await supabase
              .from("alarms")
              .update({ status: "cleared", cleared_at: new Date().toISOString() })
              .eq("id", existing[0].id);
          }
        }
      }
    } catch (err) {
      errors.push(`${d.name}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // Prune devices from Supabase that no longer exist in ThingsBoard,
  // including their alarms, alarm rules, and customer assignments (owner_email).
  let deletedDevices = 0;
  const activeTbIds = new Set(tbDevices.map((d) => d.id.id.toLowerCase()));
  const { data: existingRows, error: existingErr } = await supabase
    .from("devices")
    .select("id, tb_device_id");

  if (existingErr) {
    errors.push(`prune check: ${existingErr.message}`);
  } else if (existingRows && existingRows.length > 0) {
    const staleRows = existingRows.filter(
      (row) => !activeTbIds.has(String(row.tb_device_id).toLowerCase())
    );

    const BATCH_SIZE = 100;
    for (let i = 0; i < staleRows.length; i += BATCH_SIZE) {
      const batch = staleRows.slice(i, i + BATCH_SIZE);
      const staleIds = batch.map((r) => r.id as string);

      const { error: alarmsDelErr } = await supabase
        .from("alarms")
        .delete()
        .in("device_id", staleIds);
      if (alarmsDelErr) {
        errors.push(`delete stale alarms: ${alarmsDelErr.message}`);
      }

      const { error: rulesDelErr } = await supabase
        .from("alarm_rules")
        .delete()
        .in("device_id", staleIds);
      if (rulesDelErr) {
        errors.push(`delete stale alarm_rules: ${rulesDelErr.message}`);
      }

      const { error: devDelErr } = await supabase
        .from("devices")
        .delete()
        .in("id", staleIds);

      if (devDelErr) {
        errors.push(`delete stale devices: ${devDelErr.message}`);
      } else {
        deletedDevices += staleIds.length;
      }
    }
  }

  return { syncedDevices, assignedDevices, deletedDevices, openedAlarms, errors };
}
