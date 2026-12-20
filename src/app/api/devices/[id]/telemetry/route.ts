import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth/session";
import { getDemoDeviceTelemetry } from "@/lib/demo/data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getDeviceTelemetryHistory } from "@/lib/tb/client";
import { computeDailyConsumption, pickTbAggregation } from "@/lib/telemetry/consumption";
import type { DeviceTelemetryResponse, TelemetryPoint } from "@/lib/types";

const querySchema = z.object({
  from: z.coerce.number().int().positive().optional(),
  to: z.coerce.number().int().positive().optional(),
  days: z.coerce.number().int().min(1).max(366).optional(),
});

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
  });

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid query parameters" }, { status: 400 });
  }

  const toMs = parsed.data.to ?? Date.now();
  const days = parsed.data.days ?? 30;
  const fromMs = parsed.data.from ?? toMs - days * 86_400_000;

  if (toMs <= fromMs || toMs - fromMs > 366 * 86_400_000) {
    return NextResponse.json({ error: "Invalid time range" }, { status: 400 });
  }

  if (mode === "demo") {
    const demo = getDemoDeviceTelemetry(id, fromMs, toMs, profile.tariffIlsPerKwh);
    if (!demo) return NextResponse.json({ error: "Device not found" }, { status: 404 });
    return NextResponse.json(demo);
  }

  // RLS ensures users can only fetch devices they own (or admin can fetch all)
  const supabase = await createSupabaseServerClient();
  const { data: device, error } = await supabase
    .from("devices")
    .select("id, tb_device_id, display_name")
    .eq("id", id)
    .single();

  if (error || !device) {
    return NextResponse.json({ error: "Device not found" }, { status: 404 });
  }

  try {
    const kwhAgg = pickTbAggregation(fromMs, toMs, "total_kwh");
    const battAgg = pickTbAggregation(fromMs, toMs, "battery_voltage");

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
        startTs: fromMs,
        endTs: toMs,
        agg: battAgg.agg,
        interval: battAgg.interval,
      }),
    ]);

    const kwhSeries = toPoints(kwhRes.total_kwh);
    const battSeries = toPoints(battRes.battery_voltage);
    const consumption = computeDailyConsumption(kwhSeries, profile.tariffIlsPerKwh);

    const payload: DeviceTelemetryResponse = {
      mode: "live",
      deviceId: device.id as string,
      deviceName: device.display_name as string,
      from: fromMs,
      to: toMs,
      tariffIls: profile.tariffIlsPerKwh,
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
