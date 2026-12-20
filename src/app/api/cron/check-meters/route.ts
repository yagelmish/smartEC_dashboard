import { NextRequest, NextResponse } from "next/server";
import { isDemoMode } from "@/lib/config";
import { syncDevicesFromThingsBoard } from "@/lib/tb/sync";

/**
 * Optional Vercel Cron endpoint (no changes needed in ThingsBoard!).
 * Protected by CRON_SECRET header when configured.
 */
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (cronSecret) {
    const auth = request.headers.get("authorization");
    if (auth !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  if (isDemoMode()) {
    return NextResponse.json({ mode: "demo", skipped: true });
  }

  try {
    const result = await syncDevicesFromThingsBoard();
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Cron sync failed" },
      { status: 500 }
    );
  }
}
