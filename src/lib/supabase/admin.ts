import { createClient } from "@supabase/supabase-js";
import { getAppConfig } from "@/lib/config";

/**
 * Server-only Supabase client with service_role key.
 * Used exclusively by admin sync & cron endpoints.
 */
export function createSupabaseAdminClient() {
  const cfg = getAppConfig();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!cfg.supabaseUrl || !serviceKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_URL is missing");
  }
  return createClient(cfg.supabaseUrl, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
