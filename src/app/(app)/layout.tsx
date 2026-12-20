import { redirect } from "next/navigation";
import { getSessionContext } from "@/lib/auth/session";
import { getDemoAlarms } from "@/lib/demo/data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { mode, profile } = await getSessionContext();
  if (!profile) {
    redirect("/login");
  }

  let activeAlarmsCount = 0;
  if (mode === "demo") {
    activeAlarmsCount = getDemoAlarms().filter((a) => a.status === "active").length;
  } else {
    const supabase = await createSupabaseServerClient();
    const { count } = await supabase
      .from("alarms")
      .select("id", { count: "exact", head: true })
      .eq("status", "active");
    activeAlarmsCount = count ?? 0;
  }

  return (
    <AppShell mode={mode} profile={profile} activeAlarmsCount={activeAlarmsCount}>
      {children}
    </AppShell>
  );
}
