import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth/session";
import { addDemoAlarmRule, getDemoAlarmRules } from "@/lib/demo/data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const createRuleSchema = z.object({
  name: z.string().min(2).max(80),
  ruleType: z.enum(["low_battery", "offline", "power_loss", "high_daily_kwh"]),
  threshold: z.number().nullable().optional(),
  severity: z.enum(["info", "warning", "critical"]).default("warning"),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { mode, profile } = await getSessionContext();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (mode === "demo") {
    return NextResponse.json({ rules: getDemoAlarmRules(id) });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("alarm_rules")
    .select("*")
    .eq("device_id", id)
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const rules = (data ?? []).map((r) => ({
    id: r.id as string,
    deviceId: r.device_id as string,
    name: r.name as string,
    ruleType: r.rule_type as string,
    threshold: r.threshold !== null ? Number(r.threshold) : null,
    severity: r.severity as string,
    enabled: Boolean(r.enabled),
  }));

  return NextResponse.json({ rules });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { mode, profile } = await getSessionContext();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createRuleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid alarm rule payload" }, { status: 400 });
  }

  if (mode === "demo") {
    const created = addDemoAlarmRule({
      deviceId: id,
      name: parsed.data.name,
      ruleType: parsed.data.ruleType,
      threshold: parsed.data.threshold ?? null,
      severity: parsed.data.severity,
      enabled: true,
    });
    return NextResponse.json({ rule: created }, { status: 201 });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("alarm_rules")
    .insert({
      device_id: id,
      name: parsed.data.name,
      rule_type: parsed.data.ruleType,
      threshold: parsed.data.threshold ?? null,
      severity: parsed.data.severity,
      enabled: true,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ rule: data }, { status: 201 });
}
