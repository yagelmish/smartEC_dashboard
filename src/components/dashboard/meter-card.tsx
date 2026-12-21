"use client";

import Link from "next/link";
import { AlertTriangle, ChevronLeft, MapPin, Zap } from "lucide-react";
import type { DeviceSummary } from "@/lib/types";
import { formatIls, formatKwh, formatRelativeHe } from "@/lib/utils";
import { Badge, Card } from "@/components/ui/primitives";
import { BatteryBadge, StatusPill } from "./status-pill";

export function MeterCard({ device }: { device: DeviceSummary }) {
  const hasPowerLoss = device.lastAlert === "power_loss_detected";

  return (
    <Link href={`/devices/${device.id}`} className="block group focus:outline-none">
      <Card className="p-5 h-full transition-all duration-200 hover:border-emerald-500/60 hover:shadow-md flex flex-col gap-4">
        {/* Top row */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Zap className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-[15px] text-[var(--text)] truncate group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                {device.displayName}
              </h3>
              <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] mt-0.5 truncate">
                {device.locationLabel ? (
                  <>
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span className="truncate">{device.locationLabel}</span>
                  </>
                ) : (
                  <span className="font-mono text-[11px]">{device.tbDeviceName}</span>
                )}
              </div>
            </div>
          </div>
          <StatusPill lastTs={device.lastTs} />
        </div>

        {/* Main reading */}
        <div className="grid grid-cols-2 gap-3 rounded-xl bg-[var(--surface-muted)] p-3.5">
          <div>
            <div className="text-[11px] font-medium text-[var(--text-muted)]">
              קריאה מצטברת
            </div>
            <div className="text-xl font-extrabold tabular-nums text-[var(--text)] mt-0.5">
              {formatKwh(device.lastTotalKwh, 1)}
              <span className="text-xs font-medium text-[var(--text-muted)] mr-1">
                קוט״ש
              </span>
            </div>
            {device.lastMonthRead !== null && (
              <div className="text-[11px] text-[var(--text-muted)] tabular-nums mt-0.5">
                בסיס: {formatKwh(device.lastMonthRead, 1)}
              </div>
            )}
          </div>
          <div className="border-r border-[var(--border)] pr-3">
            <div className="text-[11px] font-medium text-[var(--text-muted)]">
              נצבר מאז הדוח האחרון
            </div>
            <div className="text-xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
              {formatIls(device.monthCostIls)}
            </div>
            <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
              {formatKwh(device.monthConsumptionKwh, 1)} קוט״ש
            </div>
          </div>
        </div>

        {/* Alert banner if needed */}
        {(device.activeAlarmsCount > 0 || hasPowerLoss) && (
          <div className="flex items-center gap-2 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200/80 dark:border-rose-500/30 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {hasPowerLoss
                ? "הפסקת חשמל — מומלץ לוודא את ערך המונה"
                : `${device.activeAlarmsCount} התראות פעילות`}
            </span>
          </div>
        )}

        {/* Footer */}
        <div className="mt-auto pt-1 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-3">
            <BatteryBadge voltage={device.lastBatteryVoltage} />
            {!device.ownerEmail && (
              <Badge variant="info" className="text-[11px] px-2 py-0">
                ללא שיוך
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-1 text-[var(--text-muted)]">
            <span>{formatRelativeHe(device.lastTs)}</span>
            <ChevronLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
          </div>
        </div>
      </Card>
    </Link>
  );
}
