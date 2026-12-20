import test from "node:test";
import assert from "node:assert/strict";
import {
  computeKwhDelta,
  computeDailyConsumption,
  pickTbAggregation,
} from "./consumption.ts";

test("computeKwhDelta handles normal progression", () => {
  assert.equal(computeKwhDelta(100.5, 115.25), 14.75);
});

test("computeKwhDelta handles 100000 meter rollover", () => {
  assert.equal(computeKwhDelta(99990.5, 12.5), 22);
});

test("computeKwhDelta clamps tiny negative jitter to 0", () => {
  assert.equal(computeKwhDelta(1200.5, 1200.4), 0);
});

test("computeDailyConsumption builds daily bars and totals", () => {
  const base = Date.UTC(2026, 11, 1, 12, 0, 0);
  const day = 86_400_000;
  const res = computeDailyConsumption(
    [
      { ts: base, value: 1000 },
      { ts: base + day, value: 1010 },
      { ts: base + day * 2, value: 1030 },
      { ts: base + day * 3, value: 1045 },
    ],
    0.5
  );
  assert.equal(res.daily.length, 3);
  assert.equal(res.totalKwh, 45);
  assert.equal(res.totalCostIls, 22.5);
  assert.equal(res.avgDailyKwh, 15);
  assert.equal(res.peakDay?.kwh, 20);
});

test("computeDailyConsumption smooths missed-day gaps evenly", () => {
  const base = Date.UTC(2026, 11, 1, 12, 0, 0);
  const day = 86_400_000;
  const res = computeDailyConsumption(
    [
      { ts: base, value: 1000 },
      { ts: base + day * 3, value: 1030 }, // skipped 2 days -> 10 kWh/day estimated
    ],
    0.5
  );
  assert.equal(res.daily.length, 3);
  assert.equal(res.daily[0].kwh, 10);
  assert.equal(res.daily[0].estimated, true);
  assert.equal(res.daily[0].gapDays, 3);
  assert.equal(res.totalKwh, 30);
});

test("pickTbAggregation switches interval by range", () => {
  const day = 86_400_000;
  assert.equal(pickTbAggregation(0, 5 * day, "total_kwh").agg, "NONE");
  assert.equal(pickTbAggregation(0, 30 * day, "total_kwh").agg, "MAX");
  assert.equal(pickTbAggregation(0, 30 * day, "battery_voltage").agg, "AVG");
  assert.equal(pickTbAggregation(0, 120 * day, "total_kwh").interval, 7 * day);
});
