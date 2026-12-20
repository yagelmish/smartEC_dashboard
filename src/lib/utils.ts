import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatKwh(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("he-IL", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatIls(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("he-IL", {
    style: "currency",
    currency: "ILS",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatVoltage(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${value.toFixed(2)}V`;
}

export function formatDateTimeHe(ts: string | number | null | undefined): string {
  if (!ts) return "לא דווח עדיין";
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("he-IL", {
    timeZone: "Asia/Jerusalem",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatRelativeHe(ts: string | number | null | undefined): string {
  if (!ts) return "מעולם לא";
  const date = new Date(ts);
  const diffMs = Date.now() - date.getTime();
  if (Number.isNaN(diffMs)) return "—";
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "עכשיו";
  if (diffMin < 60) return `לפני ${diffMin} דק׳`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `לפני ${diffHours} שע׳`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "אתמול";
  return `לפני ${diffDays} ימים`;
}

export function getDeviceStatus(
  lastTs: string | number | null | undefined,
  offlineThresholdHours = 30
): "online" | "stale" | "offline" {
  if (!lastTs) return "offline";
  const date = new Date(lastTs);
  if (Number.isNaN(date.getTime())) return "offline";
  const hours = (Date.now() - date.getTime()) / 3600000;
  if (hours <= offlineThresholdHours) return "online";
  if (hours <= offlineThresholdHours * 2) return "stale";
  return "offline";
}

export function getBatteryLevel(voltage: number | null | undefined): {
  percent: number;
  status: "good" | "medium" | "low" | "unknown";
} {
  if (voltage === null || voltage === undefined || Number.isNaN(voltage)) {
    return { percent: 0, status: "unknown" };
  }
  // Typical Li-ion / LiFePO4 / 3xAA curve clamped nicely for 3.0V..4.2V
  const percent = Math.max(0, Math.min(100, Math.round(((voltage - 3.0) / 1.2) * 100)));
  if (voltage >= 3.6) return { percent, status: "good" };
  if (voltage >= 3.35) return { percent, status: "medium" };
  return { percent, status: "low" };
}
