import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth/session";
import { getDemoDeviceTelemetry } from "@/lib/demo/data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  getDeviceServerAttributesWithMeta,
  getDeviceTelemetryHistory,
} from "@/lib/tb/client";
import {
  computeDailyConsumption,
  computeKwhDelta,
  pickTbAggregation,
} from "@/lib/telemetry/consumption";
import type { DeviceTelemetryResponse, TelemetryPoint } from "@/lib/types";

const querySchema = z.object({
  from: z.coerce.number().int().positive().optional(),
  to: z.coerce.number().int().positive().optional(),
  days: z.coerce.number().int().min(1).max(366).optional(),
  range: z.enum(["billing"]).optional(),
});

function parseNumber(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const parsed = Number.parseFloat(val);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function getCurrentMonthStartMs(): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jerusalem",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const y = Number(parts.find((p) => p.type === "year")?.value ?? new Date().getUTCFullYear());
  const m = Number(parts.find((p) => p.type === "month")?.value ?? new Date().getUTCMonth() + 1);
  return Date.UTC(y, m - 1, 1);
}

function toPoints(
  list: Array<{ ts: number; value: string | number | boolean | null }> | undefined
): TelemetryPoint[] {
  if (!list) return [];
  const out: TelemetryPoint[] = [];
  for (const item of list) {
    if (item.value === null || item.value === undefined) continue;
    const num = typeof item.value === "number" ? item.value : Number.parseFloat(String(item.value));
    if (Number.isFinite(num)) {
      out.push({ ts: item.ts, value: num });
    }
  }
  return out.sort((a, b) => a.ts - b.ts);
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { mode, profile } = await getSessionContext();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sp = request.nextUrl.searchParams;
  const parsed = querySchema.safeParse({
    from: sp.get("from") ?? undefined,
    to: sp.get("to") ?? undefined,
    days: sp.get("days") ?? undefined,
    range: sp.get("range") === "billing" ? "billing" : undefined,
  });

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid query parameters" }, { status: 400 });
  }

  const toMs = parsed.data.to ?? Date.now();
  const isBillingRange = parsed.data.range === "billing";
  const defaultFromMs = isBillingRange
    ? getCurrentMonthStartMs()
    : toMs - (parsed.data.days ?? 30) * 86_400_000;
  let fromMs = parsed.data.from ?? defaultFromMs;

  if (mode === "demo") {
    const demo = getDemoDeviceTelemetry(id, fromMs, toMs, profile.tariffIlsPerKwh);
    if (!demo) return NextResponse.json({ error: "Device not found" }, { status: 404 });
    if (isBillingRange && demo.billing.openingTs) {
      const billingDemo = getDemoDeviceTelemetry(
        id,
        demo.billing.openingTs,
        toMs,
        profile.tariffIlsPerKwh
      );
      if (billingDemo) return NextResponse.json(billingDemo);
    }
    return NextResponse.json(demo);
  }

  if (toMs <= fromMs || toMs - fromMs > 366 * 86_400_000) {
    return NextResponse.json({ error: "Invalid time range" }, { status: 400 });
  }

  // RLS ensures users can only fetch devices they own (or admin can fetch all)
  const supabase = await createSupabaseServerClient();
  const { data: device, error } = await supabase
    .from("devices")
    .select("id, tb_device_id, display_name, last_total_kwh, last_month_read")
    .eq("id", id)
    .single();

  if (error || !device) {
    return NextResponse.json({ error: "Device not found" }, { status: 404 });
  }

  try {
    // Pull exact last_month_read + lastUpdateTs from ThingsBoard so billing matches the monthly email
    const attrMeta = await getDeviceServerAttributesWithMeta(device.tb_device_id as string).catch(
      () => ({} as Record<string, { key: string; value?: unknown; lastUpdateTs?: number }>)
    );
    const lmrEntry = attrMeta.last_month_read;
    const openingRead =
      parseNumber(lmrEntry?.value) ??
      (device.last_month_read !== null ? Number(device.last_month_read) : null);
    const openingTs =
      typeof lmrEntry?.lastUpdateTs === "number" && lmrEntry.lastUpdateTs > 0
        ? lmrEntry.lastUpdateTs
        : null;

    if (isBillingRange && openingTs && openingTs < toMs) {
      fromMs = Math.max(openingTs - 86_400_000, toMs - 365 * 86_400_000);
    }

    // Always fetch at least 90 days for battery trend (battery voltage moves slowly)
    const battFromMs = Math.min(fromMs, toMs - 90 * 86_400_000);
    const kwhAgg = pickTbAggregation(fromMs, toMs, "total_kwh");
    const battAgg = pickTbAggregation(battFromMs, toMs, "battery_voltage");

    const [kwhRes, battRes] = await Promise.all([
      getDeviceTelemetryHistory({
        tbDeviceId: device.tb_device_id as string,
        keys: ["total_kwh"],
        startTs: fromMs,
        endTs: toMs,
        agg: kwhAgg.agg,
        interval: kwhAgg.interval,
      }),
      getDeviceTelemetryHistory({
        tbDeviceId: device.tb_device_id as string,
        keys: ["battery_voltage"],
        startTs: battFromMs,
        endTs: toMs,
        agg: battAgg.agg,
        interval: battAgg.interval,
      }),
    ]);

    const kwhSeries = toPoints(kwhRes.total_kwh);
    const battSeries = toPoints(battRes.battery_voltage);
    const consumption = computeDailyConsumption(kwhSeries, profile.tariffIlsPerKwh);

    const currentRead =
      device.last_total_kwh !== null
        ? Number(device.last_total_kwh)
        : kwhSeries.length > 0
          ? kwhSeries[kwhSeries.length - 1].value
          : null;

    const billingKwh =
      openingRead !== null && currentRead !== null
        ? computeKwhDelta(openingRead, currentRead)
        : null;

    const payload: DeviceTelemetryResponse = {
      mode: "live",
      deviceId: device.id as string,
      deviceName: device.display_name as string,
      from: fromMs,
      to: toMs,
      tariffIls: profile.tariffIlsPerKwh,
      billing: {
        openingRead,
        openingTs,
        currentRead,
        consumptionKwh: billingKwh,
        costIls:
          billingKwh !== null
            ? Math.round(billingKwh * profile.tariffIlsPerKwh * 100) / 100
            : null,
        tariffIls: profile.tariffIlsPerKwh,
      },
      series: {
        total_kwh: kwhSeries,
        battery_voltage: battSeries,
      },
      consumption,
    };

    return NextResponse.json(payload);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load ThingsBoard telemetry" },
      { status: 502 }
    );
  }
}
