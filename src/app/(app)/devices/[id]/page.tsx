"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Banknote,
  Bell,
  Calendar,
  MapPin,
  Plus,
  Receipt,
  RefreshCw,
  TrendingUp,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import type {
  AlarmItem,
  AlarmRuleItem,
  AlarmRuleType,
  DeviceSummary,
  DeviceTelemetryResponse,
} from "@/lib/types";
import {
  cn,
  formatDateTimeHe,
  formatIls,
  formatKwh,
} from "@/lib/utils";
import { Badge, Button, Card, Skeleton } from "@/components/ui/primitives";
import { BatteryBadge, StatusPill } from "@/components/dashboard/status-pill";
import {
  BatteryVoltageChart,
  ConsumptionBarChart,
  CumulativeKwhChart,
} from "@/components/devices/telemetry-charts";

type RangeKey = "billing" | "7" | "30" | "90";

const RANGES: Array<{ key: RangeKey; label: string }> = [
  { key: "billing", label: "תקופת חיוב" },
  { key: "7", label: "7 ימים" },
  { key: "30", label: "30 ימים" },
  { key: "90", label: "90 ימים" },
];

export default function DeviceDetailPage() {
  const params = useParams<{ id: string }>();
  const deviceId = params.id;
  const queryClient = useQueryClient();
  const [range, setRange] = useState<RangeKey>("30");
  const [showNewRule, setShowNewRule] = useState(false);
  const [ruleName, setRuleName] = useState("");
  const [ruleType, setRuleType] = useState<AlarmRuleType>("low_battery");
  const [ruleThreshold, setRuleThreshold] = useState("3.3");

  const devicesQuery = useQuery<{ devices: DeviceSummary[] }>({
    queryKey: ["devices"],
    queryFn: async () => {
      const res = await fetch("/api/devices");
      if (!res.ok) throw new Error("Failed to load devices");
      return res.json();
    },
  });

  const device = devicesQuery.data?.devices.find((d) => d.id === deviceId);

  const telemetryQuery = useQuery<DeviceTelemetryResponse>({
    queryKey: ["telemetry", deviceId, range],
    queryFn: async () => {
      const qs = range === "billing" ? "range=billing" : `days=${range}`;
      const res = await fetch(`/api/devices/${deviceId}/telemetry?${qs}`);
      if (!res.ok) throw new Error("שגיאה במשיכת היסטוריית הטלמטריה");
      return res.json();
    },
  });

  const rulesQuery = useQuery<{ rules: AlarmRuleItem[] }>({
    queryKey: ["alarm-rules", deviceId],
    queryFn: async () => {
      const res = await fetch(`/api/devices/${deviceId}/alarms`);
      if (!res.ok) throw new Error("שגיאה בטעינת כללי התראה");
      return res.json();
    },
  });

  const alarmsQuery = useQuery<{ alarms: AlarmItem[] }>({
    queryKey: ["alarms"],
    queryFn: async () => {
      const res = await fetch("/api/alarms");
      if (!res.ok) throw new Error("שגיאה בטעינת התראות");
      return res.json();
    },
  });

  const drainClearedAtMs = (alarmsQuery.data?.alarms ?? [])
    .filter(
      (a) =>
        a.deviceId === deviceId &&
        a.alarmType === "battery_drain" &&
        a.status === "cleared" &&
        a.clearedAt
    )
    .reduce((max, a) => {
      const ms = new Date(a.clearedAt!).getTime();
      return Number.isFinite(ms) && ms > max ? ms : max;
    }, 0);

  const addRuleMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/devices/${deviceId}/alarms`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: ruleName.trim(),
          ruleType,
          threshold: ruleType === "power_loss" ? null : Number(ruleThreshold),
          severity: ruleType === "power_loss" ? "critical" : "warning",
        }),
      });
      if (!res.ok) throw new Error("שגיאה בשמירת הכלל");
      return res.json();
    },
    onSuccess: () => {
      toast.success("כלל ההתראה נוסף בהצלחה");
      setRuleName("");
      setShowNewRule(false);
      queryClient.invalidateQueries({ queryKey: ["alarm-rules", deviceId] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "שגיאה"),
  });

  const telemetry = telemetryQuery.data;

  return (
    <div className="space-y-6">
      {/* Back & Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-emerald-600 transition-colors"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            חזרה ללוח הבקרה
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-extrabold tracking-tight">
              {device?.displayName ?? telemetry?.deviceName ?? "פרטי מונה"}
            </h1>
            {device && <StatusPill lastTs={device.lastTs} />}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-muted)]">
            {device?.locationLabel && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {device.locationLabel}
              </span>
            )}
            {device && (
              <span className="font-mono text-[11px] bg-[var(--surface-muted)] px-2 py-0.5 rounded-md">
                {device.tbDeviceName}
              </span>
            )}
            {device && <BatteryBadge voltage={device.lastBatteryVoltage} />}
            {device?.lastTs && (
              <span>עדכון אחרון: {formatDateTimeHe(device.lastTs)}</span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex flex-wrap rounded-xl bg-[var(--surface-muted)] p-1 border border-[var(--border)]">
            {RANGES.map((r) => (
              <button
                key={r.key}
                onClick={() => setRange(r.key)}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer",
                  range === r.key
                    ? "bg-[var(--surface)] text-emerald-600 dark:text-emerald-400 shadow-xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                )}
              >
                {r.label}
              </button>
            ))}
          </div>
          <Button
            variant="secondary"
            size="sm"
            className="h-9"
            onClick={() => telemetryQuery.refetch()}
            disabled={telemetryQuery.isFetching}
          >
            <RefreshCw
              className={cn("h-4 w-4", telemetryQuery.isFetching && "animate-spin")}
            />
          </Button>
        </div>
      </div>

      {/* Official Billing Summary Card (identical formula to monthly email report) */}
      {telemetry?.billing && telemetry.billing.openingRead !== null && (
        <Card className="p-5 border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-500/5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-800 dark:text-emerald-300">
                <Receipt className="h-4 w-4" />
                חיוב מצטבר מהדוח האחרון
              </div>
              <p className="text-xs text-[var(--text-muted)] tabular-nums">
                קריאת בסיס: <strong>{formatKwh(telemetry.billing.openingRead, 2)}</strong> קוט״ש
                {telemetry.billing.openingTs && (
                  <> ({formatDateTimeHe(telemetry.billing.openingTs)})</>
                )}
                {" − "}
                קריאה נוכחית: <strong>{formatKwh(telemetry.billing.currentRead, 2)}</strong> קוט״ש
                {" · "}
                תעריף: ₪{telemetry.billing.tariffIls.toFixed(2)} לקוט״ש
              </p>
            </div>
            <div className="flex items-baseline gap-4">
              <div className="text-left">
                <div className="text-[11px] text-[var(--text-muted)]">צריכה עד כה</div>
                <div className="text-lg font-extrabold tabular-nums">
                  {formatKwh(telemetry.billing.consumptionKwh, 2)}{" "}
                  <span className="text-xs font-medium text-[var(--text-muted)]">קוט״ש</span>
                </div>
              </div>
              <div className="text-left border-r border-emerald-200 dark:border-emerald-500/30 pr-4">
                <div className="text-[11px] text-[var(--text-muted)]">נצבר עד כה</div>
                <div className="text-2xl font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {formatIls(telemetry.billing.costIls)}
                </div>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Period Summary KPIs */}
      {telemetryQuery.isLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : telemetry ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Card className="p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>
                {range === "billing"
                  ? "צריכה בגרף (מתקופת החיוב)"
                  : `סה״כ צריכה בגרף (${range} ימים)`}
              </span>
              <Zap className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-extrabold tabular-nums mt-2">
              {formatKwh(telemetry.consumption.totalKwh, 1)}
              <span className="text-xs font-medium text-[var(--text-muted)] mr-1">
                קוט״ש
              </span>
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>עלות משוערת לטווח הגרף</span>
              <Banknote className="h-4 w-4 text-teal-600" />
            </div>
            <div className="text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 mt-2">
              {formatIls(telemetry.consumption.totalCostIls)}
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>ממוצע יומי</span>
              <TrendingUp className="h-4 w-4 text-sky-600" />
            </div>
            <div className="text-2xl font-extrabold tabular-nums mt-2">
              {formatKwh(telemetry.consumption.avgDailyKwh, 1)}
              <span className="text-xs font-medium text-[var(--text-muted)] mr-1">
                קוט״ש/יום
              </span>
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>יום שיא</span>
              <Calendar className="h-4 w-4 text-amber-600" />
            </div>
            <div className="text-2xl font-extrabold tabular-nums mt-2">
              {telemetry.consumption.peakDay
                ? formatKwh(telemetry.consumption.peakDay.kwh, 1)
                : "—"}
              <span className="text-xs font-medium text-[var(--text-muted)] mr-1">
                קוט״ש
              </span>
            </div>
            {telemetry.consumption.peakDay && (
              <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                {telemetry.consumption.peakDay.label}
              </div>
            )}
          </Card>
        </div>
      ) : null}

      {/* Charts */}
      {telemetryQuery.isLoading ? (
        <Skeleton className="h-80 w-full" />
      ) : telemetryQuery.isError ? (
        <Card className="p-8 text-center text-sm text-rose-600">
          {telemetryQuery.error instanceof Error
            ? telemetryQuery.error.message
            : "שגיאה בטעינת נתונים"}
        </Card>
      ) : telemetry ? (
        <div className="space-y-4">
          <ConsumptionBarChart
            daily={telemetry.consumption.daily}
            peakDate={telemetry.consumption.peakDay?.date ?? null}
          />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <CumulativeKwhChart points={telemetry.series.total_kwh} />
            <BatteryVoltageChart
              points={telemetry.series.battery_voltage}
              fallbackVoltage={device?.lastBatteryVoltage ?? null}
              drainClearedAtMs={drainClearedAtMs}
            />
          </div>
        </div>
      ) : null}

      {/* Alarm Rules */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bell className="h-4.5 w-4.5 text-emerald-600" />
            <div>
              <h3 className="font-bold text-base">כללי התראה למונה</h3>
              <p className="text-xs text-[var(--text-muted)]">
                נבדקים אוטומטית בעת סנכרון הנתונים מול ThingsBoard
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setShowNewRule((v) => !v)}
          >
            <Plus className="h-4 w-4" />
            הוסף כלל
          </Button>
        </div>

        {showNewRule && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addRuleMutation.mutate();
            }}
            className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-xl bg-[var(--surface-muted)] p-4 border border-[var(--border)]"
          >
            <input
              required
              value={ruleName}
              onChange={(e) => setRuleName(e.target.value)}
              placeholder="שם הכלל (למשל סוללה נמוכה)"
              className="h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm outline-none"
            />
            <select
              value={ruleType}
              onChange={(e) => setRuleType(e.target.value as AlarmRuleType)}
              className="h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm outline-none"
            >
              <option value="low_battery">סוללה חלשה (V)</option>
              <option value="offline">היעדר דיווח (שעות)</option>
              <option value="high_daily_kwh">צריכה יומית גבוהה (קוט״ש)</option>
              <option value="power_loss">הפסקת חשמל</option>
            </select>
            <input
              type="number"
              step="0.05"
              disabled={ruleType === "power_loss"}
              value={ruleThreshold}
              onChange={(e) => setRuleThreshold(e.target.value)}
              placeholder="סף התראה"
              className="h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm outline-none disabled:opacity-50"
            />
            <Button type="submit" disabled={addRuleMutation.isPending}>
              {addRuleMutation.isPending ? "שומר..." : "שמור כלל"}
            </Button>
          </form>
        )}

        <div className="divide-y divide-[var(--border)]">
          {(rulesQuery.data?.rules ?? []).map((rule) => (
            <div
              key={rule.id}
              className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              <div>
                <div className="font-semibold">{rule.name}</div>
                <div className="text-xs text-[var(--text-muted)]">
                  {rule.ruleType === "low_battery" && `סף מתח: מתחת ל-${rule.threshold}V`}
                  {rule.ruleType === "offline" && `סף שקט: מעל ${rule.threshold} שעות`}
                  {rule.ruleType === "high_daily_kwh" && `סף צריכה: מעל ${rule.threshold} קוט״ש/יום`}
                  {rule.ruleType === "power_loss" && "מופעל אוטומטית באיתור נפילת מתח מהמונה"}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge
                  variant={
                    rule.severity === "critical"
                      ? "danger"
                      : rule.severity === "warning"
                        ? "warning"
                        : "info"
                  }
                >
                  {rule.severity === "critical"
                    ? "קריטי"
                    : rule.severity === "warning"
                      ? "אזהרה"
                      : "מידע"}
                </Badge>
                <Badge variant={rule.enabled ? "success" : "neutral"}>
                  {rule.enabled ? "פעיל" : "מושבת"}
                </Badge>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
