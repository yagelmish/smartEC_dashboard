"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  RefreshCw,
  Server,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { DeviceSummary, HealthResponse } from "@/lib/types";
import { cn, formatKwh, formatRelativeHe } from "@/lib/utils";
import { Badge, Button, Card, Skeleton } from "@/components/ui/primitives";
import { BatteryBadge, StatusPill } from "@/components/dashboard/status-pill";

export default function AdminPage() {
  const queryClient = useQueryClient();
  const [deviceToDelete, setDeviceToDelete] = useState<DeviceSummary | null>(
    null
  );

  const healthQuery = useQuery<HealthResponse>({
    queryKey: ["health"],
    queryFn: async () => {
      const res = await fetch("/api/health");
      if (!res.ok) throw new Error("שגיאה בבדיקת בריאות");
      return res.json();
    },
  });

  const devicesQuery = useQuery<{ devices: DeviceSummary[]; syncing?: boolean }>({
    queryKey: ["devices"],
    queryFn: async () => {
      const res = await fetch("/api/devices");
      if (!res.ok) throw new Error("שגיאה בטעינת מונים");
      return res.json();
    },
    refetchInterval: (query) => (query.state.data?.syncing ? 5_000 : false),
  });

  const syncMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/admin/sync", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "שגיאה בסנכרון");
      return data as {
        syncedDevices: number;
        assignedDevices: number;
        deletedDevices?: number;
        openedAlarms: number;
        message?: string;
      };
    },
    onSuccess: (data) => {
      const deletedSuffix =
        data.deletedDevices && data.deletedDevices > 0
          ? ` · הוסרו ${data.deletedDevices} מונים שנמחקו`
          : "";
      toast.success(
        data.message ||
          `סונכרנו ${data.syncedDevices} מונים (${data.assignedDevices} משויכים)${deletedSuffix}`
      );
      queryClient.invalidateQueries({ queryKey: ["devices"] });
      queryClient.invalidateQueries({ queryKey: ["alarms"] });
      queryClient.invalidateQueries({ queryKey: ["health"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "שגיאה בסנכרון"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (device: DeviceSummary) => {
      const res = await fetch(`/api/admin/devices/${device.id}`, {
        method: "DELETE",
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        alreadyDeletedInTb?: boolean;
      };
      if (!res.ok) {
        throw new Error(data.error || "שגיאה במחיקת המונה");
      }
      return { device, alreadyDeletedInTb: Boolean(data.alreadyDeletedInTb) };
    },
    onSuccess: ({ device, alreadyDeletedInTb }) => {
      toast.success(
        alreadyDeletedInTb
          ? `המונה "${device.displayName}" כבר לא היה קיים ב-ThingsBoard והוסר מהאפליקציה`
          : `המונה "${device.displayName}" נמחק לצמיתות מ-ThingsBoard ומהאפליקציה`
      );
      setDeviceToDelete(null);
      queryClient.invalidateQueries({ queryKey: ["devices"] });
      queryClient.invalidateQueries({ queryKey: ["alarms"] });
      queryClient.invalidateQueries({ queryKey: ["health"] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "שגיאה במחיקת המונה"),
  });

  const health = healthQuery.data;
  const devices = devicesQuery.data?.devices ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            ניהול מערכת ואבחון API
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-0.5">
            גישה לא-פולשנית (קריאה בלבד) מול ThingsBoard REST API · ללא שינוי ב-Rule Chain
            או ב-Make
          </p>
        </div>
        <Button onClick={() => syncMutation.mutate()} disabled={syncMutation.isPending}>
          <RefreshCw
            className={cn("h-4 w-4", syncMutation.isPending && "animate-spin")}
          />
          {syncMutation.isPending ? "מסנכרן..." : "סנכרן מ-ThingsBoard"}
        </Button>
      </div>

      {/* Health Diagnostic Cards */}
      {healthQuery.isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      ) : health ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-bold">
                <Activity className="h-4 w-4 text-emerald-600" />
                מצב מערכת
              </span>
              <Badge variant={health.mode === "live" ? "success" : "warning"}>
                {health.mode === "live" ? "Live" : "Demo"}
              </Badge>
            </div>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              {health.mode === "live"
                ? "האפליקציה מחוברת לסביבה החיה."
                : "האפליקציה רצה עם נתוני הדגמה כי NEXT_PUBLIC_DEMO_MODE=true או שמפתחות Supabase חסרים."}
            </p>
          </Card>

          <Card className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-bold">
                <Database className="h-4 w-4 text-sky-600" />
                Supabase
              </span>
              {health.supabase.reachable ? (
                <Badge variant="success">
                  <CheckCircle2 className="h-3 w-3" />
                  תקין
                </Badge>
              ) : (
                <Badge variant="warning">
                  <XCircle className="h-3 w-3" />
                  לא מוגדר
                </Badge>
              )}
            </div>
            <div className="text-xs text-[var(--text-muted)] space-y-0.5">
              <div>משתני סביבה: {health.supabase.configured ? "מוגדרים" : "חסרים"}</div>
              {health.supabase.error && (
                <div className="text-rose-500 font-mono text-[11px]">
                  {health.supabase.error}
                </div>
              )}
            </div>
          </Card>

          <Card className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-bold">
                <Server className="h-4 w-4 text-teal-600" />
                ThingsBoard API
              </span>
              {health.thingsboard.reachable ? (
                <Badge variant="success">
                  <CheckCircle2 className="h-3 w-3" />
                  מחובר
                </Badge>
              ) : (
                <Badge variant="warning">
                  <XCircle className="h-3 w-3" />
                  {health.thingsboard.authMethod === "none" ? "ממתין למפתח" : "שגיאה"}
                </Badge>
              )}
            </div>
            <div className="text-xs text-[var(--text-muted)] space-y-0.5">
              <div className="font-mono text-[11px] truncate" dir="ltr">
                {health.thingsboard.baseUrl}
              </div>
              <div>שיטת אימות: {health.thingsboard.authMethod}</div>
              {health.thingsboard.deviceCount !== undefined && (
                <div>מכשירים ב-TB: {health.thingsboard.deviceCount}</div>
              )}
              {health.thingsboard.error && (
                <div className="text-rose-500 font-mono text-[11px]">
                  {health.thingsboard.error}
                </div>
              )}
            </div>
          </Card>
        </div>
      ) : null}

      {/* Non-invasive guarantee banner */}
      <Card className="p-4 flex items-start gap-3 bg-emerald-50/60 dark:bg-emerald-500/5 border-emerald-200 dark:border-emerald-500/25">
        <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
        <div className="text-xs leading-relaxed">
          <span className="font-bold text-emerald-800 dark:text-emerald-300">
            גישה לא-פולשנית:
          </span>{" "}
          סנכרון הנתונים והטלמטריה מתבצע בקריאה בלבד (<code className="font-mono">GET</code>)
          מול ThingsBoard ללא שינוי ב-Rule Chain או בתהליך Make. מחיקת מונה מתבצעת אך ורק
          בפעולה יזומה ומאושרת של מנהל מערכת.
        </div>
      </Card>

      {/* Full devices inventory table */}
      <Card className="overflow-hidden">
        <div className="p-4 border-b border-[var(--border)] flex items-center justify-between">
          <h2 className="font-bold text-base">רשימת כל המונים ({devices.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-[var(--surface-muted)] text-xs text-[var(--text-muted)]">
              <tr>
                <th className="py-3 px-4 font-semibold">שם מונה</th>
                <th className="py-3 px-4 font-semibold">MAC</th>
                <th className="py-3 px-4 font-semibold">לקוח (מייל)</th>
                <th className="py-3 px-4 font-semibold">קריאה אחרונה</th>
                <th className="py-3 px-4 font-semibold">סוללה</th>
                <th className="py-3 px-4 font-semibold">סטטוס</th>
                <th className="py-3 px-4 font-semibold">דיווח אחרון</th>
                <th className="py-3 px-4 font-semibold text-left">פעולות</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {devices.map((d) => (
                <tr key={d.id} className="hover:bg-[var(--surface-muted)]/60 transition-colors">
                  <td className="py-3 px-4 font-semibold">
                    <Link
                      href={`/devices/${d.id}`}
                      className="text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      {d.displayName}
                    </Link>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-[var(--text-muted)]">
                    {d.tbDeviceName}
                  </td>
                  <td className="py-3 px-4 text-xs">
                    {d.ownerEmail ? (
                      <span dir="ltr">{d.ownerEmail}</span>
                    ) : (
                      <Badge variant="info">ללא שיוך</Badge>
                    )}
                  </td>
                  <td className="py-3 px-4 tabular-nums font-medium">
                    {formatKwh(d.lastTotalKwh, 2)} קוט״ש
                  </td>
                  <td className="py-3 px-4">
                    <BatteryBadge voltage={d.lastBatteryVoltage} compact />
                  </td>
                  <td className="py-3 px-4">
                    <StatusPill lastTs={d.lastTs} />
                  </td>
                  <td className="py-3 px-4 text-xs text-[var(--text-muted)]">
                    {formatRelativeHe(d.lastTs)}
                  </td>
                  <td className="py-3 px-4 text-left">
                    <button
                      type="button"
                      onClick={() => setDeviceToDelete(d)}
                      disabled={deleteMutation.isPending}
                      title="מחק מונה מ-ThingsBoard ומהאפליקציה"
                      className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>מחק</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Delete Confirmation Modal */}
      {deviceToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          onClick={() => {
            if (!deleteMutation.isPending) setDeviceToDelete(null);
          }}
        >
          <Card
            className="w-full max-w-md p-6 space-y-4 shadow-xl border-rose-200 dark:border-rose-500/30"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <h3 className="text-base font-extrabold">
                  מחיקת מונה לצמיתות מ-ThingsBoard
                </h3>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  האם אתה בטוח שברצונך למחוק את המונה הבא? פעולה זו היא בלתי הפיכה.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] p-3.5 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-muted)]">שם מונה:</span>
                <span className="font-bold">{deviceToDelete.displayName}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-muted)]">כתובת MAC:</span>
                <span className="font-mono" dir="ltr">
                  {deviceToDelete.tbDeviceName}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-muted)]">לקוח משויך:</span>
                <span dir="ltr" className="font-medium">
                  {deviceToDelete.ownerEmail ?? "ללא שיוך"}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-rose-50/80 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 p-3 text-xs text-rose-800 dark:text-rose-300 leading-relaxed">
              המונה וכל היסטוריית הקריאות שלו יימחקו מ-<strong>ThingsBoard</strong>, ובמקביל
              יוסרו מהאפליקציה המונה, ההתראות שלו ושיוך הלקוח שלו.
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setDeviceToDelete(null)}
                disabled={deleteMutation.isPending}
              >
                ביטול
              </Button>
              <Button
                type="button"
                variant="danger"
                onClick={() => deleteMutation.mutate(deviceToDelete)}
                disabled={deleteMutation.isPending}
              >
                <Trash2 className="h-4 w-4" />
                {deleteMutation.isPending ? "מוחק מונה..." : "מחק לצמיתות"}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
