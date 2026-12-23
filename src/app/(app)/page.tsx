"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Banknote,
  BatteryLow,
  ChevronLeft,
  Cpu,
  RefreshCw,
  Search,
  Wifi,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import type { AlarmItem, DeviceSummary } from "@/lib/types";
import { cn, formatIls, formatKwh, formatRelativeHe, getDeviceStatus } from "@/lib/utils";
import { MeterCard } from "@/components/dashboard/meter-card";
import { Badge, Button, Card, Skeleton } from "@/components/ui/primitives";

type FilterKey = "all" | "online" | "attention";

export default function DashboardPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [isRefreshing, setIsRefreshing] = useState(false);

  const devicesQuery = useQuery<{
    mode: "demo" | "live";
    tariffIls: number;
    devices: DeviceSummary[];
    syncing?: boolean;
  }>({
    queryKey: ["devices"],
    queryFn: async () => {
      const res = await fetch("/api/devices");
      if (!res.ok) throw new Error("שגיאה בטעינת המונים");
      return res.json();
    },
    // While the server syncs in the background, poll sooner to pick up fresh data.
    refetchInterval: (query) => (query.state.data?.syncing ? 8_000 : 60_000),
  });

  const alarmsQuery = useQuery<{ alarms: AlarmItem[] }>({
    queryKey: ["alarms"],
    queryFn: async () => {
      const res = await fetch("/api/alarms");
      if (!res.ok) throw new Error("שגיאה בטעינת התראות");
      return res.json();
    },
  });

  const devices = devicesQuery.data?.devices ?? [];
  const tariffIls = devicesQuery.data?.tariffIls ?? 0.64;
  const activeAlarms = (alarmsQuery.data?.alarms ?? []).filter(
    (a) => a.status === "active"
  );

  const kpis = useMemo(() => {
    const onlineCount = devices.filter(
      (d) => getDeviceStatus(d.lastTs) === "online"
    ).length;
    const totalMonthKwh = devices.reduce(
      (sum, d) => sum + (d.monthConsumptionKwh ?? 0),
      0
    );
    const totalMonthIls = devices.reduce((sum, d) => sum + (d.monthCostIls ?? 0), 0);
    const lowBatteryCount = devices.filter(
      (d) => d.lastBatteryVoltage !== null && d.lastBatteryVoltage < 3.35
    ).length;
    return {
      onlineCount,
      totalCount: devices.length,
      totalMonthKwh,
      totalMonthIls,
      lowBatteryCount,
    };
  }, [devices]);

  const filteredDevices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return devices.filter((d) => {
      if (filter === "online" && getDeviceStatus(d.lastTs) !== "online") return false;
      if (
        filter === "attention" &&
        d.activeAlarmsCount === 0 &&
        getDeviceStatus(d.lastTs) === "online" &&
        (d.lastBatteryVoltage === null || d.lastBatteryVoltage >= 3.35)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        d.displayName.toLowerCase().includes(q) ||
        (d.locationLabel ?? "").toLowerCase().includes(q) ||
        d.tbDeviceName.toLowerCase().includes(q) ||
        (d.ownerEmail ?? "").toLowerCase().includes(q)
      );
    });
  }, [devices, filter, search]);

  const lastSyncedAt = useMemo(() => {
    const times = devices
      .map((d) => (d.syncedAt ? new Date(d.syncedAt).getTime() : 0))
      .filter((t) => Number.isFinite(t) && t > 0);
    return times.length > 0 ? new Date(Math.max(...times)).toISOString() : null;
  }, [devices]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch("/api/devices?refresh=1");
      if (!res.ok) throw new Error("שגיאה ברענון הנתונים");
      const data = await res.json();
      queryClient.setQueryData(["devices"], data);
      await alarmsQuery.refetch();
      toast.success("הנתונים סונכרנו מ-ThingsBoard");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "שגיאה ברענון");
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">לוח בקרה</h1>
          <p className="text-sm text-[var(--text-muted)] mt-0.5">
            תמונת מצב עדכנית של כל מוני החשמל שלך · תעריף נוכחי{" "}
            <span className="font-semibold tabular-nums text-[var(--text)]">
              ₪{tariffIls.toFixed(2)}
            </span>{" "}
            לקוט״ש
            {lastSyncedAt && (
              <>
                {" · "}
                סונכרן {formatRelativeHe(lastSyncedAt)}
              </>
            )}
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={handleRefresh}
          disabled={isRefreshing || devicesQuery.isFetching}
        >
          <RefreshCw
            className={cn("h-4 w-4", (isRefreshing || devicesQuery.isFetching) && "animate-spin")}
          />
          {isRefreshing ? "מסנכרן..." : "רענן נתונים"}
        </Button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
            <span>מונים מחוברים</span>
            <span className="h-8 w-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Wifi className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl sm:text-3xl font-extrabold tabular-nums">
              {kpis.onlineCount}
            </span>
            <span className="text-sm text-[var(--text-muted)] tabular-nums">
              / {kpis.totalCount}
            </span>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
            <span>צריכה מאז הדוח האחרון</span>
            <span className="h-8 w-8 rounded-lg bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Zap className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl sm:text-3xl font-extrabold tabular-nums">
              {formatKwh(kpis.totalMonthKwh, 0)}
            </span>
            <span className="text-xs text-[var(--text-muted)]">קוט״ש</span>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
            <span>נצבר מאז הדוח האחרון</span>
            <span className="h-8 w-8 rounded-lg bg-teal-50 dark:bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center">
              <Banknote className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatIls(kpis.totalMonthIls)}
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
            <span>התראות פעילות</span>
            <span
              className={cn(
                "h-8 w-8 rounded-lg flex items-center justify-center",
                activeAlarms.length > 0
                  ? "bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-500"
              )}
            >
              <AlertTriangle className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold tabular-nums">
              {activeAlarms.length}
            </span>
            {kpis.lowBatteryCount > 0 && (
              <Badge variant="warning" className="text-[11px]">
                <BatteryLow className="h-3 w-3" />
                {kpis.lowBatteryCount} סוללה
              </Badge>
            )}
          </div>
        </Card>
      </div>

      {/* Active alarms quick banner */}
      {activeAlarms.length > 0 && (
        <Card className="p-4 border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-9 w-9 rounded-xl bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-rose-900 dark:text-rose-200">
                  ישנן {activeAlarms.length} התראות פעילות שדורשות תשומת לב
                </div>
                <div className="text-xs text-rose-700/90 dark:text-rose-300/80 truncate mt-0.5">
                  {activeAlarms[0].deviceName}: {activeAlarms[0].titleHe}
                  {activeAlarms.length > 1 ? ` ועוד ${activeAlarms.length - 1}` : ""}
                </div>
              </div>
            </div>
            <Link href="/alarms">
              <Button size="sm" variant="danger">
                לכל ההתראות
                <ChevronLeft className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </Card>
      )}

      {/* Search + Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="h-4 w-4 text-[var(--text-muted)] absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="חיפוש לפי שם, מיקום, MAC או מייל..."
            className="w-full h-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] pr-9 pl-3 text-sm outline-none focus:ring-2 focus:ring-emerald-500/35 focus:border-emerald-500"
          />
        </div>

        <div className="inline-flex rounded-xl bg-[var(--surface-muted)] p-1 border border-[var(--border)]">
          {(
            [
              { key: "all", label: `הכל (${devices.length})` },
              { key: "online", label: `מחוברים (${kpis.onlineCount})` },
              { key: "attention", label: "דורשים בדיקה" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              onClick={() => setFilter(tab.key)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer",
                filter === tab.key
                  ? "bg-[var(--surface)] text-emerald-600 dark:text-emerald-400 shadow-xs"
                  : "text-[var(--text-muted)] hover:text-[var(--text)]"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Meters Grid */}
      {devicesQuery.isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-56" />
          ))}
        </div>
      ) : devicesQuery.isError ? (
        <Card className="p-8 text-center space-y-2">
          <div className="text-rose-600 font-bold">שגיאה בטעינת הנתונים</div>
          <p className="text-xs text-[var(--text-muted)]">
            {devicesQuery.error instanceof Error ? devicesQuery.error.message : "נסה שוב"}
          </p>
          <Button variant="secondary" size="sm" onClick={() => devicesQuery.refetch()}>
            נסה שוב
          </Button>
        </Card>
      ) : filteredDevices.length === 0 ? (
        <Card className="p-10 text-center space-y-2">
          <Cpu className="h-8 w-8 mx-auto text-[var(--text-muted)]" />
          <div className="font-bold">לא נמצאו מונים תואמים</div>
          <p className="text-xs text-[var(--text-muted)]">
            נסה לשנות את מסנן החיפוש, או לבצע סנכרון מ-ThingsBoard במסך הניהול.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredDevices.map((device) => (
            <MeterCard key={device.id} device={device} />
          ))}
        </div>
      )}
    </div>
  );
}
