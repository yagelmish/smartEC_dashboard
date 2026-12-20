export type AppMode = "demo" | "live";

export interface AppConfig {
  mode: AppMode;
  supabaseUrl: string;
  supabaseAnonKey: string;
  hasServiceRole: boolean;
  tbBaseUrl: string;
  hasTbApiKey: boolean;
  hasTbCredentials: boolean;
}

/**
 * Single source of truth for runtime configuration.
 * - Defaults to 'demo' if NEXT_PUBLIC_DEMO_MODE === 'true' OR if Supabase env vars are missing.
 * - This makes local preview & debugging effortless.
 */
export function getAppConfig(): AppConfig {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  const tbBaseUrl = (process.env.TB_BASE_URL?.trim() || "https://smart-power-meter.duckdns.org").replace(/\/+$/, "");
  const hasTbApiKey = Boolean(process.env.TB_API_KEY?.trim());
  const hasTbCredentials = Boolean(process.env.TB_USERNAME?.trim() && process.env.TB_PASSWORD?.trim());
  const hasServiceRole = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());

  const explicitDemo = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
  const hasSupabase = Boolean(supabaseUrl && supabaseAnonKey);
  const mode: AppMode = explicitDemo || !hasSupabase ? "demo" : "live";

  return {
    mode,
    supabaseUrl,
    supabaseAnonKey,
    hasServiceRole,
    tbBaseUrl,
    hasTbApiKey,
    hasTbCredentials,
  };
}

export function isDemoMode(): boolean {
  return getAppConfig().mode === "demo";
}
