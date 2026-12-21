import type { TelemetryPoint } from "@/lib/types";

export interface BatteryTrendResult {
  draining: boolean;
  startV: number | null;
  endV: number | null;
  deltaV: number | null;
  spanDays: number;
}

const WINDOW_DAYS = 30;
const MIN_SPAN_DAYS = 27;
const MIN_NET_DROP_V = 0.05; // Ignore flat/noisy readings
const MAX_RECHARGE_STEP_V = 0.05; // Any single rise >= 0.05V counts as charging activity

/**
 * Checks whether a meter's backup battery has been steadily declining
 * over the last 30 days with no meaningful recharge step.
 */
export function analyzeBatteryTrend(
  points: TelemetryPoint[],
  nowMs = Date.now()
): BatteryTrendResult {
  const cutoff = nowMs - WINDOW_DAYS * 86_400_000;
  const recent = points
    .filter((p) => Number.isFinite(p.value) && p.ts >= cutoff && p.ts <= nowMs + 3_600_000)
    .sort((a, b) => a.ts - b.ts);

  if (recent.length < 3) {
    return {
      draining: false,
      startV: recent[0]?.value ?? null,
      endV: recent[recent.length - 1]?.value ?? null,
      deltaV: null,
      spanDays: 0,
    };
  }

  const first = recent[0];
  const last = recent[recent.length - 1];
  const spanDays = Math.round(((last.ts - first.ts) / 86_400_000) * 10) / 10;
  const deltaV = Math.round((last.value - first.value) * 100) / 100;

  let hadRecharge = false;
  for (let i = 1; i < recent.length; i++) {
    if (recent[i].value - recent[i - 1].value >= MAX_RECHARGE_STEP_V) {
      hadRecharge = true;
      break;
    }
  }

  const draining =
    spanDays >= MIN_SPAN_DAYS &&
    deltaV <= -MIN_NET_DROP_V &&
    !hadRecharge;

  return {
    draining,
    startV: first.value,
    endV: last.value,
    deltaV,
    spanDays,
  };
}
