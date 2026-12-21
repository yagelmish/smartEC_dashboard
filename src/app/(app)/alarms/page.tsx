"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Info,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { AlarmItem, AlarmStatus } from "@/lib/types";
import { cn, formatDateTimeHe } from "@/lib/utils";
import { Badge, Button, Card, Skeleton } from "@/components/ui/primitives";

type TabKey = "all" | AlarmStatus;

export default function AlarmsPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabKey>("all");

  const alarmsQuery = useQuery<{ alarms: AlarmItem[] }>({
    queryKey: ["alarms"],
    queryFn: async () => {
      const res = await fetch("/api/alarms");
      if (!res.ok) throw new Error("שגיאה בטעינת התראות");
      return res.json();
    },
  });

  const ackMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/alarms/${id}/ack`, { method: "POST" });
      if (!res.ok) throw new Error("שגיאה באישור התראה");
    },
    onSuccess: () => {
      toast.success("ההתראה סומנה כנקראה");
      queryClient.invalidateQueries({ queryKey: ["alarms"] });
      queryClient.invalidateQueries({ queryKey: ["devices"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "שגיאה"),
  });

  const clearMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/alarms/${id}/clear`, { method: "POST" });
      if (!res.ok) throw new Error("שגיאה בניקוי ההתראה");
    },
    onSuccess: () => {
      toast.success("ההתראה נוקתה — תופיע שוב רק אם יתקבל דיווח חדש");
      queryClient.invalidateQueries({ queryKey: ["alarms"] });
      queryClient.invalidateQueries({ queryKey: ["devices"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "שגיאה"),
  });

  const alarms = alarmsQuery.data?.alarms ?? [];
  const filtered =
    tab === "all" ? alarms : alarms.filter((a) => a.status === tab);

  const counts = {
    active: alarms.filter((a) => a.status === "active").length,
    acked: alarms.filter((a) => a.status === "acked").length,
    cleared: alarms.filter((a) => a.status === "cleared").length,
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">מרכז התראות</h1>
        <p className="text-sm text-[var(--text-muted)] mt-0.5">
          מעקב אחר הפסקות חשמל, סוללות גיבוי חלשות ומונים שלא מדווחים
        </p>
      </div>

      {/* Tabs */}
      <div className="inline-flex flex-wrap rounded-xl bg-[var(--surface-muted)] p-1 border border-[var(--border)]">
        {(
          [
            { key: "all", label: `הכל (${alarms.length})` },
            { key: "active", label: `פעילות (${counts.active})` },
            { key: "acked", label: `אושרו (${counts.acked})` },
            { key: "cleared", label: `נסגרו (${counts.cleared})` },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              "px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer",
              tab === t.key
                ? "bg-[var(--surface)] text-emerald-600 dark:text-emerald-400 shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text)]"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {alarmsQuery.isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card className="p-10 text-center space-y-2">
          <CheckCircle2 className="h-9 w-9 mx-auto text-emerald-500" />
          <div className="font-bold">אין התראות בקטגוריה זו</div>
          <p className="text-xs text-[var(--text-muted)]">כל המונים פועלים כסדרם.</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((alarm) => {
            const Icon =
              alarm.severity === "critical"
                ? ShieldAlert
                : alarm.severity === "warning"
                  ? AlertTriangle
                  : Info;

            const iconBg =
              alarm.severity === "critical"
                ? "bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400"
                : alarm.severity === "warning"
                  ? "bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400"
                  : "bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400";

            return (
              <Card key={alarm.id} className="p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={cn(
                        "h-10 w-10 rounded-xl flex items-center justify-center shrink-0",
                        iconBg
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-sm sm:text-base">
                          {alarm.titleHe}
                        </h3>
                        <Badge
                          variant={
                            alarm.status === "active"
                              ? "danger"
                              : alarm.status === "acked"
                                ? "warning"
                                : "success"
                          }
                        >
                          {alarm.status === "active"
                            ? "פעילה"
                            : alarm.status === "acked"
                              ? "אושרה"
                              : "נסגרה"}
                        </Badge>
                      </div>
                      {alarm.detailsHe && (
                        <p className="text-xs text-[var(--text-muted)]">
                          {alarm.detailsHe}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--text-muted)] pt-0.5">
                        <Link
                          href={`/devices/${alarm.deviceId}`}
                          className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                        >
                          {alarm.deviceName}
                        </Link>
                        <span>נפתחה: {formatDateTimeHe(alarm.startedAt)}</span>
                        {alarm.observedValue && (
                          <span className="font-mono bg-[var(--surface-muted)] px-1.5 py-0.5 rounded">
                            {alarm.observedValue}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {alarm.status !== "cleared" && (
                    <div className="flex items-center gap-2">
                      {alarm.status === "active" && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => ackMutation.mutate(alarm.id)}
                          disabled={ackMutation.isPending || clearMutation.isPending}
                        >
                          <Check className="h-4 w-4" />
                          סמן כנקרא
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10"
                        onClick={() => clearMutation.mutate(alarm.id)}
                        disabled={clearMutation.isPending || ackMutation.isPending}
                      >
                        <XCircle className="h-4 w-4" />
                        נקה התראה
                      </Button>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
