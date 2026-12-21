"use client";

import { useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  Battery,
  BatteryCharging,
  BatteryLow,
  BatteryMedium,
} from "lucide-react";
import type { DailyConsumption, TelemetryPoint } from "@/lib/types";
import { analyzeBatteryTrend } from "@/lib/telemetry/battery";
import {
  formatDateTimeHe,
  formatIls,
  formatKwh,
  formatRelativeHe,
  getBatteryLevel,
  cn,
} from "@/lib/utils";
import { Badge, Card } from "@/components/ui/primitives";

function formatAxisDate(ts: number): string {
  return new Intl.DateTimeFormat("he-IL", {
    timeZone: "Asia/Jerusalem",
    day: "2-digit",
    month: "2-digit",
  }).format(new Date(ts));
}

export function ConsumptionBarChart({
  daily,
  peakDate,
}: {
  daily: DailyConsumption[];
  peakDate?: string | null;
}) {
  const [unit, setUnit] = useState<"kwh" | "ils">("kwh");

  const avgValue =
    daily.length > 0
      ? Math.round(
          (daily.reduce((sum, d) => sum + (unit === "kwh" ? d.kwh : d.costIls), 0) /
            daily.length) *
            100
        ) / 100
      : 0;

  const hasEstimated = daily.some((d) => d.estimated);

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="font-bold text-base">צריכה יומית</h3>
          <p className="text-xs text-[var(--text-muted)]">
            {daily.length > 0 ? (
              <>
                ממוצע יומי:{" "}
                <strong className="text-[var(--text)] tabular-nums">
                  {unit === "kwh"
                    ? `${formatKwh(avgValue, 1)} קוט״ש`
                    : formatIls(avgValue)}
                </strong>
                {hasEstimated && " · עמודות שקופות הן הערכה ממוצעת על פני פער שידור"}
              </>
            ) : (
              "מחושב אוטומטית כהפרש בין קריאות המונה המצטברות"
            )}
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
        <div className="h-64 flex items-center justify-center text-sm text-[var(--text-muted)] text-center px-4">
          אין מספיק קריאות יומיות בטווח הזה עדיין. עבור לטווח ״30 ימים״ או ״90 ימים״ כדי לראות מגמה מלאה.
        </div>
      ) : (
        <div className="h-72 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={daily} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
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
              {avgValue > 0 && (
                <ReferenceLine
                  y={avgValue}
                  stroke="#64748b"
                  strokeDasharray="4 4"
                  strokeWidth={1.3}
                />
              )}
              <Tooltip
                cursor={{ fill: "rgba(16,185,129,0.08)" }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const item = payload[0].payload as DailyConsumption;
                  const isPeak = peakDate && item.date === peakDate;
                  return (
                    <div
                      dir="rtl"
                      className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-lg text-xs"
                    >
                      <div className="flex items-center gap-2 font-bold mb-1">
                        <span>{item.date}</span>
                        {isPeak && (
                          <span className="rounded bg-teal-100 dark:bg-teal-500/20 text-teal-800 dark:text-teal-300 px-1.5 py-0.5 text-[10px]">
                            שיא
                          </span>
                        )}
                      </div>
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
                      {item.estimated && item.gapDays && (
                        <div className="mt-1.5 pt-1.5 border-t border-[var(--border)] text-[10px] text-amber-700 dark:text-amber-300">
                          הערכה ממוצעת על פני {item.gapDays} ימים (שידור חסר)
                        </div>
                      )}
                    </div>
                  );
                }}
              />
              <Bar
                dataKey={unit === "kwh" ? "kwh" : "costIls"}
                radius={[6, 6, 0, 0]}
                maxBarSize={36}
              >
                {daily.map((entry) => {
                  const isPeak = peakDate && entry.date === peakDate && !entry.estimated;
                  return (
                    <Cell
                      key={entry.date}
                      fill={isPeak ? "#0f766e" : "#10b981"}
                      fillOpacity={entry.estimated ? 0.45 : 1}
                    />
                  );
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

export function CumulativeKwhChart({ points }: { points: TelemetryPoint[] }) {
  const showDots = points.length <= 35;

  return (
    <Card className="p-5">
      <div className="mb-4">
        <h3 className="font-bold text-base">קריאת מונה מצטברת</h3>
        <p className="text-xs text-[var(--text-muted)]">
          {points.length > 0
            ? `${points.length} שידורים בטווח הנבחר`
            : "סה״כ קוט״ש שנמדדו לאורך התקופה"}
        </p>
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
                dot={showDots ? { r: 3, fill: "#059669", strokeWidth: 0 } : false}
                activeDot={{ r: 5 }}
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
  fallbackVoltage = null,
  drainClearedAtMs = 0,
}: {
  points: TelemetryPoint[];
  threshold?: number;
  fallbackVoltage?: number | null;
  drainClearedAtMs?: number;
}) {
  const sorted = [...points].sort((a, b) => a.ts - b.ts);
  const latestPt = sorted.length > 0 ? sorted[sorted.length - 1] : null;
  const oldestPt = sorted.length > 1 ? sorted[0] : null;
  const latestV = latestPt?.value ?? fallbackVoltage;
  const battery = getBatteryLevel(latestV);

  const minV = sorted.length > 0 ? Math.min(...sorted.map((p) => p.value)) : null;
  const maxV = sorted.length > 0 ? Math.max(...sorted.map((p) => p.value)) : null;
  const deltaV =
    latestPt && oldestPt ? Math.round((latestPt.value - oldestPt.value) * 100) / 100 : null;
  const trend = analyzeBatteryTrend(
    drainClearedAtMs > 0 ? sorted.filter((p) => p.ts > drainClearedAtMs) : sorted
  );

  const thresholdPercent = Math.max(
    0,
    Math.min(100, Math.round(((threshold - 3.0) / 1.2) * 100))
  );

  const colorClasses =
    battery.status === "good"
      ? {
          iconBg: "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
          bar: "bg-emerald-500",
          text: "text-emerald-600 dark:text-emerald-400",
          badgeVariant: "success" as const,
          label: "תקינה",
        }
      : battery.status === "medium"
        ? {
            iconBg: "bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400",
            bar: "bg-amber-500",
            text: "text-amber-600 dark:text-amber-400",
            badgeVariant: "warning" as const,
            label: "בינונית",
          }
        : battery.status === "low"
          ? {
              iconBg: "bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400",
              bar: "bg-rose-500",
              text: "text-rose-600 dark:text-rose-400",
              badgeVariant: "danger" as const,
              label: "להחלפה בקרוב",
            }
          : {
              iconBg: "bg-slate-100 dark:bg-slate-800 text-slate-400",
              bar: "bg-slate-300 dark:bg-slate-700",
              text: "text-[var(--text-muted)]",
              badgeVariant: "neutral" as const,
              label: "אין נתונים",
            };

  const Icon =
    battery.status === "low"
      ? BatteryLow
      : battery.status === "medium"
        ? BatteryMedium
        : battery.status === "good"
          ? BatteryCharging
          : Battery;

  return (
    <Card className="p-5 flex flex-col justify-between gap-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-bold text-base">סוללת גיבוי</h3>
          <p className="text-xs text-[var(--text-muted)]">
            מצב נוכחי וסיכום 90 הימים האחרונים
          </p>
        </div>
        <Badge variant={colorClasses.badgeVariant}>{colorClasses.label}</Badge>
      </div>

      {latestV === null ? (
        <div className="py-10 text-center space-y-2">
          <Battery className="h-10 w-10 mx-auto text-slate-300 dark:text-slate-600" />
          <p className="text-sm text-[var(--text-muted)]">
            טרם התקבלו נתוני סוללה מהמונה.
          </p>
        </div>
      ) : (
        <>
          {/* Hero Battery Icon + Percentage */}
          <div className="flex items-center gap-4">
            <div
              className={cn(
                "h-16 w-16 rounded-2xl flex items-center justify-center shrink-0",
                colorClasses.iconBg
              )}
            >
              <Icon className="h-9 w-9" />
            </div>
            <div className="flex-1 min-w-0 space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <div className={cn("text-4xl font-extrabold tabular-nums leading-none", colorClasses.text)}>
                  {battery.percent}%
                </div>
                <div className="text-sm font-bold tabular-nums text-[var(--text)]">
                  {latestV.toFixed(2)}V
                </div>
              </div>

              {/* Progress bar with threshold marker */}
              <div className="relative h-2.5 w-full rounded-full bg-[var(--surface-muted)] overflow-visible">
                <div
                  className={cn("h-full rounded-full transition-all duration-300", colorClasses.bar)}
                  style={{ width: `${battery.percent}%` }}
                />
                <div
                  title={`סף התראה: ${threshold.toFixed(2)}V`}
                  className="absolute -top-0.5 h-3.5 w-0.5 bg-amber-500 rounded-full"
                  style={{ right: `${thresholdPercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)] tabular-nums">
                <span>ריק (3.00V)</span>
                <span>סף התראה: {threshold.toFixed(2)}V</span>
                <span>מלא (4.20V)</span>
              </div>
            </div>
          </div>

          {/* Compact stats grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
            <div className="rounded-xl bg-[var(--surface-muted)] p-3">
              <div className="text-[10px] font-medium text-[var(--text-muted)]">מתח נוכחי</div>
              <div className="text-sm font-bold tabular-nums mt-0.5">{latestV.toFixed(2)}V</div>
            </div>
            <div className="rounded-xl bg-[var(--surface-muted)] p-3">
              <div className="text-[10px] font-medium text-[var(--text-muted)]">גבוה (90 יום)</div>
              <div className="text-sm font-bold tabular-nums mt-0.5">
                {maxV !== null ? `${maxV.toFixed(2)}V` : "—"}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--surface-muted)] p-3">
              <div className="text-[10px] font-medium text-[var(--text-muted)]">נמוך (90 יום)</div>
              <div className="text-sm font-bold tabular-nums mt-0.5">
                {minV !== null ? `${minV.toFixed(2)}V` : "—"}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--surface-muted)] p-3">
              <div className="text-[10px] font-medium text-[var(--text-muted)]">שינוי בתקופה</div>
              <div
                className={cn(
                  "text-sm font-bold tabular-nums mt-0.5",
                  deltaV !== null && deltaV < -0.1
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-[var(--text)]"
                )}
              >
                {deltaV === null
                  ? "—"
                  : deltaV === 0
                    ? "יציב"
                    : `${deltaV > 0 ? "+" : ""}${deltaV.toFixed(2)}V`}
              </div>
            </div>
          </div>

          {/* 30-day declining battery charging warning */}
          {trend.draining && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-bold">בעיית טעינה בסוללה</div>
                <p className="leading-relaxed opacity-90">
                  הסוללה בירידה מתמשכת ב-30 הימים האחרונים ללא טעינה. מומלץ לבדוק את חיבור
                  קליפס הטעינה.
                </p>
              </div>
            </div>
          )}

          {/* Last reading timestamp */}
          {latestPt && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)] border-t border-[var(--border)] pt-3">
              <span>מדידה אחרונה: {formatRelativeHe(latestPt.ts)}</span>
              <span className="tabular-nums">
                {formatDateTimeHe(latestPt.ts)}
                {sorted.length > 1 && ` · ${sorted.length} קריאות`}
              </span>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
