import { NextRequest, NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth/session";
import { getAppConfig } from "@/lib/config";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getTbAuthMethod, listAllTbDevices } from "@/lib/tb/client";
import type { HealthResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Access is allowed only for:
 *  1. A logged-in admin (the admin page uses this), or
 *  2. External monitoring with `Authorization: Bearer <HEALTH_CHECK_SECRET>`
 *     (falls back to CRON_SECRET when HEALTH_CHECK_SECRET is not set).
 * Everyone else gets 401/403 so infra details (TB URL, auth method, errors) never leak.
 */
async function isAuthorized(request: NextRequest): Promise<{ ok: true } | { ok: false; status: 401 | 403 }> {
  const secret = (process.env.HEALTH_CHECK_SECRET || process.env.CRON_SECRET)?.trim();
  if (secret && request.headers.get("authorization") === `Bearer ${secret}`) {
    return { ok: true };
  }

  const { profile } = await getSessionContext();
  if (!profile) return { ok: false, status: 401 };
  if (profile.role !== "admin") return { ok: false, status: 403 };
  return { ok: true };
}

export async function GET(request: NextRequest) {
  const auth = await isAuthorized(request);
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.status === 401 ? "Unauthorized" : "Forbidden (admin only)" },
      { status: auth.status, headers: { "Cache-Control": "no-store" } }
    );
  }

  const cfg = getAppConfig();
  const authMethod = getTbAuthMethod();

  const response: HealthResponse = {
    status: "ok",
    mode: cfg.mode,
    timestamp: new Date().toISOString(),
    supabase: {
      configured: Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey),
      reachable: cfg.mode === "demo",
    },
    thingsboard: {
      baseUrl: cfg.tbBaseUrl,
      authMethod,
      reachable: false,
    },
  };

  if (cfg.mode === "live" && cfg.hasServiceRole) {
    try {
      const admin = createSupabaseAdminClient();
      const { error } = await admin.from("devices").select("id").limit(1);
      response.supabase.reachable = !error;
      if (error) response.supabase.error = error.message;
    } catch (err) {
      response.supabase.reachable = false;
      response.supabase.error = err instanceof Error ? err.message : String(err);
    }
  }

  if (authMethod !== "none") {
    try {
      const devices = await listAllTbDevices();
      response.thingsboard.reachable = true;
      response.thingsboard.deviceCount = devices.length;
    } catch (err) {
      response.thingsboard.reachable = false;
      response.thingsboard.error = err instanceof Error ? err.message : String(err);
    }
  }

  if (cfg.mode === "live" && (!response.supabase.reachable || !response.thingsboard.reachable)) {
    response.status = "degraded";
  }

  return NextResponse.json(response, { headers: { "Cache-Control": "no-store" } });
}
