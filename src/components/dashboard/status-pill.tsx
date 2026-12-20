import { Battery, BatteryCharging, BatteryLow, BatteryMedium, WifiOff, Clock } from "lucide-react";
import { cn, formatVoltage, getBatteryLevel, getDeviceStatus } from "@/lib/utils";
import { Badge } from "@/components/ui/primitives";

export function StatusPill({
  lastTs,
  thresholdHours = 30,
}: {
  lastTs: string | null | undefined;
  thresholdHours?: number;
}) {
  const status = getDeviceStatus(lastTs, thresholdHours);

  if (status === "online") {
    return (
      <Badge variant="success">
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
        </span>
        מחובר
      </Badge>
    );
  }
  if (status === "stale") {
    return (
      <Badge variant="warning">
        <Clock className="h-3 w-3" />
        מתעכב
      </Badge>
    );
  }
  return (
    <Badge variant="danger">
      <WifiOff className="h-3 w-3" />
      לא מדווח
    </Badge>
  );
}

export function BatteryBadge({
  voltage,
  compact = false,
}: {
  voltage: number | null | undefined;
  compact?: boolean;
}) {
  const { percent, status } = getBatteryLevel(voltage);

  const color =
    status === "good"
      ? "text-emerald-600 dark:text-emerald-400"
      : status === "medium"
        ? "text-amber-600 dark:text-amber-400"
        : status === "low"
          ? "text-rose-600 dark:text-rose-400"
          : "text-slate-400";

  const Icon =
    status === "low"
      ? BatteryLow
      : status === "medium"
        ? BatteryMedium
        : status === "good"
          ? BatteryCharging
          : Battery;

  return (
    <div className={cn("inline-flex items-center gap-1.5 text-xs font-medium", color)}>
      <Icon className="h-4 w-4 shrink-0" />
      <span className="tabular-nums">{formatVoltage(voltage)}</span>
      {!compact && status !== "unknown" && (
        <span className="text-[var(--text-muted)] tabular-nums">({percent}%)</span>
      )}
    </div>
  );
}
