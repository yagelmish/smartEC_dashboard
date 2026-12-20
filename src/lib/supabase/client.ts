import { createBrowserClient } from "@supabase/ssr";
import { getAppConfig } from "@/lib/config";

export function createSupabaseBrowserClient() {
  const cfg = getAppConfig();
  return createBrowserClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
}
