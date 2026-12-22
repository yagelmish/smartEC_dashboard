"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, LogOut, Save, User, Zap } from "lucide-react";
import { toast } from "sonner";
import type { UserProfile } from "@/lib/types";
import { useSignOut } from "@/lib/auth/use-sign-out";
import { Button, Card, Skeleton } from "@/components/ui/primitives";

export default function SettingsPage() {
  const queryClient = useQueryClient();

  const settingsQuery = useQuery<{ mode: "demo" | "live"; profile: UserProfile }>({
    queryKey: ["settings"],
    queryFn: async () => {
      const res = await fetch("/api/settings");
      if (!res.ok) throw new Error("שגיאה בטעינת הגדרות");
      return res.json();
    },
  });

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [tariff, setTariff] = useState("0.64");
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [batteryThreshold, setBatteryThreshold] = useState("3.35");
  const [offlineHours, setOfflineHours] = useState("30");

  useEffect(() => {
    const p = settingsQuery.data?.profile;
    if (p) {
      setFullName(p.fullName);
      setPhone(p.phone ?? "");
      setTariff(String(p.tariffIlsPerKwh));
      setNotifyEmail(p.notifyEmail);
      setBatteryThreshold(String(p.notifyBatteryThreshold));
      setOfflineHours(String(p.notifyOfflineHours));
    }
  }, [settingsQuery.data]);

  const isAdmin = settingsQuery.data?.profile.role === "admin";
  const { signOut, isSigningOut } = useSignOut(settingsQuery.data?.mode);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {
        fullName: fullName.trim(),
        phone: phone.trim() || null,
        notifyEmail,
        notifyBatteryThreshold: Number(batteryThreshold),
        notifyOfflineHours: Math.round(Number(offlineHours)),
      };
      if (isAdmin) {
        payload.tariffIlsPerKwh = Number(tariff);
      }
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("שגיאה בשמירת ההגדרות");
      return res.json();
    },
    onSuccess: () => {
      toast.success("ההגדרות נשמרו בהצלחה");
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      queryClient.invalidateQueries({ queryKey: ["devices"] });
      queryClient.invalidateQueries({ queryKey: ["telemetry"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "שגיאה"),
  });

  if (settingsQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-48" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveMutation.mutate();
        }}
        className="space-y-6"
      >
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">הגדרות</h1>
        <p className="text-sm text-[var(--text-muted)] mt-0.5">
          התאם את תעריף החשמל, פרטי הפרופיל וספי ההתראה שלך
        </p>
      </div>

      {/* Profile */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-2 font-bold">
          <User className="h-4.5 w-4.5 text-emerald-600" />
          פרטי משתמש
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold">שם מלא</label>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full h-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm outline-none focus:ring-2 focus:ring-emerald-500/35"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold">טלפון</label>
            <input
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="050-0000000"
              className="w-full h-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm outline-none focus:ring-2 focus:ring-emerald-500/35 text-left"
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs font-semibold">אימייל (מזהה השיוך למונים)</label>
            <input
              disabled
              dir="ltr"
              value={settingsQuery.data?.profile.email ?? ""}
              className="w-full h-10 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm text-[var(--text-muted)] text-left"
            />
          </div>
        </div>
      </Card>

      {/* Tariff */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-2 font-bold">
          <Zap className="h-4.5 w-4.5 text-emerald-600" />
          חישוב צריכה ועלות
        </div>
        <div className="max-w-sm space-y-1.5">
          <label className="text-xs font-semibold">תעריף חשמל (₪ לקוט״ש)</label>
          <input
            type="number"
            step="0.01"
            min="0.05"
            max="10"
            dir="ltr"
            disabled={!isAdmin}
            value={tariff}
            onChange={(e) => setTariff(e.target.value)}
            className="w-full h-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm tabular-nums outline-none focus:ring-2 focus:ring-emerald-500/35 text-left disabled:bg-[var(--surface-muted)] disabled:text-[var(--text-muted)] disabled:cursor-not-allowed"
          />
          <p className="text-[11px] text-[var(--text-muted)]">
            {isAdmin
              ? "ברירת מחדל: 0.64 ₪ לקוט״ש (זהה לחישוב הדוח החודשי ב-ThingsBoard). שינוי התעריף מעדכן מיד את כל הגרפים."
              : "התעריף נקבע ע״י מנהל המערכת כך שיתאים בדיוק לדוח החיוב החודשי במייל."}
          </p>
        </div>
      </Card>

      {/* Alert Defaults */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-2 font-bold">
          <Bell className="h-4.5 w-4.5 text-emerald-600" />
          ברירות מחדל להתראות
        </div>

        <label className="flex items-center justify-between gap-3 cursor-pointer py-1">
          <div>
            <div className="text-sm font-semibold">קבלת התראות במייל</div>
            <div className="text-xs text-[var(--text-muted)]">
              התראה במקרה של הפסקת חשמל, סוללה חלשה או מונה לא מדווח
            </div>
          </div>
          <input
            type="checkbox"
            checked={notifyEmail}
            onChange={(e) => setNotifyEmail(e.target.checked)}
            className="h-5 w-5 accent-emerald-600 rounded cursor-pointer"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold">סף סוללת גיבוי חלשה (V)</label>
            <input
              type="number"
              step="0.05"
              min="2.5"
              max="4.2"
              dir="ltr"
              value={batteryThreshold}
              onChange={(e) => setBatteryThreshold(e.target.value)}
              className="w-full h-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm tabular-nums text-left outline-none focus:ring-2 focus:ring-emerald-500/35"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold">סף התראת חוסר דיווח (שעות)</label>
            <input
              type="number"
              min="1"
              max="168"
              dir="ltr"
              value={offlineHours}
              onChange={(e) => setOfflineHours(e.target.value)}
              className="w-full h-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm tabular-nums text-left outline-none focus:ring-2 focus:ring-emerald-500/35"
            />
          </div>
        </div>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" disabled={saveMutation.isPending} size="lg">
          <Save className="h-4 w-4" />
          {saveMutation.isPending ? "שומר..." : "שמור הגדרות"}
        </Button>
      </div>
      </form>

      {/* Account / Sign Out */}
      <Card className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-0.5 min-w-0">
          <div className="font-bold">התנתקות מהחשבון</div>
          <div className="text-xs text-[var(--text-muted)] truncate">
            מחובר כ-
            <span dir="ltr" className="inline-block font-medium">
              {settingsQuery.data?.profile.email ?? ""}
            </span>
          </div>
        </div>
        <Button
          type="button"
          variant="danger"
          onClick={signOut}
          disabled={isSigningOut}
          className="w-full sm:w-auto shrink-0"
        >
          <LogOut className="h-4 w-4" />
          {isSigningOut ? "מתנתק..." : "התנתקות מהחשבון"}
        </Button>
      </Card>
    </div>
  );
}
