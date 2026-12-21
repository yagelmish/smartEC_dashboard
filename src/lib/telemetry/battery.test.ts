import test from "node:test";
import assert from "node:assert/strict";
import { analyzeBatteryTrend } from "./battery.ts";

const DAY = 86_400_000;

test("analyzeBatteryTrend detects steady 30-day decline without charging", () => {
  const now = Date.UTC(2026, 11, 21, 12, 0, 0);
  const points = [
    { ts: now - 29 * DAY, value: 4.02 },
    { ts: now - 20 * DAY, value: 3.94 },
    { ts: now - 10 * DAY, value: 3.85 },
    { ts: now - 1 * DAY, value: 3.74 },
  ];
  const res = analyzeBatteryTrend(points, now);
  assert.equal(res.draining, true);
  assert.equal(res.deltaV, -0.28);
});

test("analyzeBatteryTrend tolerates tiny ADC jitter", () => {
  const now = Date.UTC(2026, 11, 21, 12, 0, 0);
  const points = [
    { ts: now - 29 * DAY, value: 4.0 },
    { ts: now - 22 * DAY, value: 3.92 },
    { ts: now - 15 * DAY, value: 3.94 }, // +0.02V jitter
    { ts: now - 5 * DAY, value: 3.84 },
    { ts: now, value: 3.78 },
  ];
  assert.equal(analyzeBatteryTrend(points, now).draining, true);
});

test("analyzeBatteryTrend clears when battery recharges", () => {
  const now = Date.UTC(2026, 11, 21, 12, 0, 0);
  const points = [
    { ts: now - 29 * DAY, value: 4.0 },
    { ts: now - 15 * DAY, value: 3.82 },
    { ts: now - 10 * DAY, value: 3.91 }, // +0.09V real recharge
    { ts: now, value: 3.85 },
  ];
  assert.equal(analyzeBatteryTrend(points, now).draining, false);
});

test("analyzeBatteryTrend does not fire when history is shorter than 27 days", () => {
  const now = Date.UTC(2026, 11, 21, 12, 0, 0);
  const points = [
    { ts: now - 10 * DAY, value: 4.0 },
    { ts: now - 5 * DAY, value: 3.9 },
    { ts: now, value: 3.8 },
  ];
  assert.equal(analyzeBatteryTrend(points, now).draining, false);
});
