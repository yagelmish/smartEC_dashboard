import { NextResponse } from "next/server";
import { getAppConfig } from "@/lib/config";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getTbAuthMethod, listAllTbDevices } from "@/lib/tb/client";
import type { HealthResponse } from "@/lib/types";

export async function GET() {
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

  return NextResponse.json(response);
}
