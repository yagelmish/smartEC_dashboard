"use client";

import { useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DailyConsumption, TelemetryPoint } from "@/lib/types";
import { formatDateTimeHe, formatIls, formatKwh, cn } from "@/lib/utils";
import { Card } from "@/components/ui/primitives";

function formatAxisDate(ts: number): string {
  return new Intl.DateTimeFormat("he-IL", {
    timeZone: "Asia/Jerusalem",
    day: "2-digit",
    month: "2-digit",
  }).format(new Date(ts));
}

export function ConsumptionBarChart({ daily }: { daily: DailyConsumption[] }) {
  const [unit, setUnit] = useState<"kwh" | "ils">("kwh");

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="font-bold text-base">צריכה יומית</h3>
          <p className="text-xs text-[var(--text-muted)]">
            מחושב אוטומטית כהפרש בין קריאות המונה המצטברות
          </p>
        </div>
        <div className="inline-flex rounded-xl bg-[var(--surface-muted)] p-1 border border-[var(--border)]">
          <button
            onClick={() => setUnit("kwh")}
            className={cn(
              "px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer",
              unit === "kwh"
                ? "bg-[var(--surface)] text-emerald-600 dark:text-emerald-400 shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text)]"
            )}
          >
            קוט״ש
          </button>
          <button
            onClick={() => setUnit("ils")}
            className={cn(
              "px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer",
              unit === "ils"
                ? "bg-[var(--surface)] text-emerald-600 dark:text-emerald-400 shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text)]"
            )}
          >
            ₪ עלות
          </button>
        </div>
      </div>

      {daily.length === 0 ? (
        <div className="h-64 flex items-center justify-center text-sm text-[var(--text-muted)]">
          אין מספיק קריאות בטווח הזמן הנבחר לחישוב צריכה יומית.
        </div>
      ) : (
        <div className="h-72 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={daily} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                axisLine={false}
                tickLine={false}
                minTickGap={16}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                axisLine={false}
                tickLine={false}
                width={46}
              />
              <Tooltip
                cursor={{ fill: "rgba(16,185,129,0.08)" }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const item = payload[0].payload as DailyConsumption;
                  return (
                    <div
                      dir="rtl"
                      className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-lg text-xs"
                    >
                      <div className="font-bold mb-1">{item.date}</div>
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-[var(--text-muted)]">צריכה:</span>
                        <span className="font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                          {formatKwh(item.kwh, 2)} קוט״ש
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-4 mt-0.5">
                        <span className="text-[var(--text-muted)]">עלות משוערת:</span>
                        <span className="font-bold tabular-nums">{formatIls(item.costIls)}</span>
                      </div>
                    </div>
                  );
                }}
              />
              <Bar
                dataKey={unit === "kwh" ? "kwh" : "costIls"}
                fill="#10b981"
                radius={[6, 6, 0, 0]}
                maxBarSize={36}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

export function CumulativeKwhChart({ points }: { points: TelemetryPoint[] }) {
  return (
    <Card className="p-5">
      <div className="mb-4">
        <h3 className="font-bold text-base">קריאת מונה מצטברת</h3>
        <p className="text-xs text-[var(--text-muted)]">סה״כ קוט״ש שנמדדו לאורך התקופה</p>
      </div>
      {points.length === 0 ? (
        <div className="h-56 flex items-center justify-center text-sm text-[var(--text-muted)]">
          אין נתונים בטווח זה.
        </div>
      ) : (
        <div className="h-60 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
              <defs>
                <linearGradient id="kwhGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#059669" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="#059669" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="ts"
                tickFormatter={formatAxisDate}
                tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                axisLine={false}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                domain={["auto", "auto"]}
                tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                axisLine={false}
                tickLine={false}
                width={56}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const pt = payload[0].payload as TelemetryPoint;
                  return (
                    <div
                      dir="rtl"
                      className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-lg text-xs"
                    >
                      <div className="text-[var(--text-muted)] mb-1">
                        {formatDateTimeHe(pt.ts)}
                      </div>
                      <div className="font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatKwh(pt.value, 3)} קוט״ש
                      </div>
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke="#059669"
                strokeWidth={2.2}
                fill="url(#kwhGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

export function BatteryVoltageChart({
  points,
  threshold = 3.35,
}: {
  points: TelemetryPoint[];
  threshold?: number;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="font-bold text-base">מתח סוללת גיבוי</h3>
          <p className="text-xs text-[var(--text-muted)]">
            קו מקווקו מציין סף התראת סוללה חלשה ({threshold.toFixed(2)}V)
          </p>
        </div>
      </div>
      {points.length === 0 ? (
        <div className="h-56 flex items-center justify-center text-sm text-[var(--text-muted)]">
          אין נתוני סוללה בטווח זה.
        </div>
      ) : (
        <div className="h-60 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="ts"
                tickFormatter={formatAxisDate}
                tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                axisLine={false}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                domain={[2.9, 4.3]}
                tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                axisLine={false}
                tickLine={false}
                width={42}
              />
              <ReferenceLine
                y={threshold}
                stroke="#f59e0b"
                strokeDasharray="4 4"
                strokeWidth={1.5}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const pt = payload[0].payload as TelemetryPoint;
                  return (
                    <div
                      dir="rtl"
                      className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-lg text-xs"
                    >
                      <div className="text-[var(--text-muted)] mb-1">
                        {formatDateTimeHe(pt.ts)}
                      </div>
                      <div className="font-bold tabular-nums text-sky-600 dark:text-sky-400">
                        {pt.value.toFixed(2)}V
                      </div>
                    </div>
                  );
                }}
              />
              <Line
                type="monotone"
                dataKey="value"
                stroke="#0284c7"
                strokeWidth={2.2}
                dot={false}
                activeDot={{ r: 4 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}
