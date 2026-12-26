import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth/session";
import { syncDevicesFromThingsBoard } from "@/lib/tb/sync";

export async function POST() {
  const { mode, profile } = await getSessionContext();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (profile.role !== "admin") {
    return NextResponse.json({ error: "Forbidden (admin only)" }, { status: 403 });
  }

  if (mode === "demo") {
    return NextResponse.json({
      mode: "demo",
      syncedDevices: 5,
      assignedDevices: 4,
      deletedDevices: 0,
      openedAlarms: 0,
      errors: [],
      message: "מצב הדגמה: סנכרון מדומה הושלם בהצלחה.",
    });
  }

  try {
    const result = await syncDevicesFromThingsBoard();
    return NextResponse.json({ mode: "live", ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Sync failed" },
      { status: 502 }
    );
  }
}
