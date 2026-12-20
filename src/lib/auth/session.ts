import { getAppConfig } from "@/lib/config";
import { getDemoProfile } from "@/lib/demo/data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DEFAULT_TARIFF_ILS } from "@/lib/telemetry/consumption";
import type { UserProfile } from "@/lib/types";

export interface SessionContext {
  mode: "demo" | "live";
  profile: UserProfile | null;
}

/**
 * Single helper for Server Components and Route Handlers to resolve the active user.
 * Never throws when unauthenticated — returns { mode, profile: null }.
 */
export async function getSessionContext(): Promise<SessionContext> {
  const cfg = getAppConfig();
  if (cfg.mode === "demo") {
    return { mode: "demo", profile: getDemoProfile() };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { mode: "live", profile: null };
  }

  const { data: row } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (!row) {
    return {
      mode: "live",
      profile: {
        id: user.id,
        email: (user.email ?? "").toLowerCase(),
        fullName: user.email?.split("@")[0] ?? "משתמש",
        phone: null,
        role: "customer",
        tariffIlsPerKwh: DEFAULT_TARIFF_ILS,
        notifyEmail: true,
        notifyBatteryThreshold: 3.35,
        notifyOfflineHours: 30,
        quietHoursStart: null,
        quietHoursEnd: null,
      },
    };
  }

  return {
    mode: "live",
    profile: {
      id: row.id as string,
      email: (row.email as string).toLowerCase(),
      fullName: (row.full_name as string | null) ?? (row.email as string),
      phone: (row.phone as string | null) ?? null,
      role: row.role === "admin" ? "admin" : "customer",
      tariffIlsPerKwh: Number(row.tariff_ils_per_kwh ?? DEFAULT_TARIFF_ILS),
      notifyEmail: Boolean(row.notify_email ?? true),
      notifyBatteryThreshold: Number(row.notify_battery_threshold ?? 3.35),
      notifyOfflineHours: Number(row.notify_offline_hours ?? 30),
      quietHoursStart: (row.quiet_hours_start as string | null) ?? null,
      quietHoursEnd: (row.quiet_hours_end as string | null) ?? null,
    },
  };
}
