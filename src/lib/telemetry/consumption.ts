import type { DailyConsumption, TelemetryPoint } from "@/lib/types";

export const METER_ROLLOVER_LIMIT = 100_000;
export const DEFAULT_TARIFF_ILS = 0.64;

/**
 * Computes energy delta between two cumulative kWh readings,
 * handling meter rollover identical to the existing ThingsBoard logic.
 */
export function computeKwhDelta(prevKwh: number, currKwh: number): number {
  let delta = currKwh - prevKwh;
  if (delta < 0) {
    // Only treat as rollover if it looks plausible (not tiny sensor jitter)
    if (prevKwh > 90_000 && currKwh < 10_000) {
      delta = METER_ROLLOVER_LIMIT - prevKwh + currKwh;
    } else {
      delta = 0;
    }
  }
  return Math.round(delta * 1000) / 1000;
}

/**
 * Picks optimal ThingsBoard aggregation parameters based on requested time range.
 */
export function pickTbAggregation(
  fromMs: number,
  toMs: number,
  metric: "total_kwh" | "battery_voltage"
): { agg: "NONE" | "MAX" | "AVG"; interval?: number } {
  const days = (toMs - fromMs) / 86_400_000;
  if (days <= 7) {
    return { agg: "NONE" };
  }
  if (days <= 90) {
    return {
      agg: metric === "total_kwh" ? "MAX" : "AVG",
      interval: 86_400_000, // 1 day
    };
  }
  return {
    agg: metric === "total_kwh" ? "MAX" : "AVG",
    interval: 604_800_000, // 7 days
  };
}

function toJerusalemDateKey(ts: number): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jerusalem",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(ts));
  const y = parts.find((p) => p.type === "year")?.value ?? "1970";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

function toShortLabel(dateKey: string): string {
  const [, m, d] = dateKey.split("-");
  return `${d}/${m}`;
}

/**
 * Converts a chronological series of cumulative `total_kwh` points
 * into daily consumption bars and summary KPIs.
 */
export function computeDailyConsumption(
  points: TelemetryPoint[],
  tariffIls = DEFAULT_TARIFF_ILS
): {
  daily: DailyConsumption[];
  totalKwh: number;
  avgDailyKwh: number;
  totalCostIls: number;
  peakDay: DailyConsumption | null;
} {
  if (points.length < 2) {
    return {
      daily: [],
      totalKwh: 0,
      avgDailyKwh: 0,
      totalCostIls: 0,
      peakDay: null,
    };
  }

  const sorted = [...points].sort((a, b) => a.ts - b.ts);

  // Take the maximum reading per calendar day in Asia/Jerusalem
  const byDay = new Map<string, number>();
  for (const pt of sorted) {
    if (!Number.isFinite(pt.value)) continue;
    const key = toJerusalemDateKey(pt.ts);
    const existing = byDay.get(key);
    if (existing === undefined || pt.value > existing) {
      byDay.set(key, pt.value);
    }
  }

  const dayEntries = [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const daily: DailyConsumption[] = [];

  for (let i = 1; i < dayEntries.length; i++) {
    const [, prev] = dayEntries[i - 1];
    const [date, curr] = dayEntries[i];
    const kwh = computeKwhDelta(prev, curr);
    const costIls = Math.round(kwh * tariffIls * 100) / 100;
    daily.push({
      date,
      label: toShortLabel(date),
      kwh,
      costIls,
    });
  }

  const totalKwh = Math.round(daily.reduce((acc, d) => acc + d.kwh, 0) * 100) / 100;
  const totalCostIls = Math.round(totalKwh * tariffIls * 100) / 100;
  const avgDailyKwh = daily.length > 0 ? Math.round((totalKwh / daily.length) * 100) / 100 : 0;
  const peakDay =
    daily.length > 0
      ? daily.reduce((max, cur) => (cur.kwh > max.kwh ? cur : max), daily[0])
      : null;

  return { daily, totalKwh, avgDailyKwh, totalCostIls, peakDay };
}
