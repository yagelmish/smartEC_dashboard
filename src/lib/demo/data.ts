import type {
  AlarmItem,
  AlarmRuleItem,
  DeviceSummary,
  DeviceTelemetryResponse,
  TelemetryPoint,
  UserProfile,
} from "@/lib/types";
import { computeDailyConsumption, DEFAULT_TARIFF_ILS } from "@/lib/telemetry/consumption";

/**
 * Deterministic, realistic demo data mirroring the real ESP32-C3 SmartEC meter schema.
 * Used automatically when NEXT_PUBLIC_DEMO_MODE=true or Supabase env vars are not set.
 */

export const DEMO_PROFILE: UserProfile = {
  id: "demo-user-001",
  email: "yagelmish@gmail.com",
  fullName: "יגל (מצב הדגמה)",
  phone: "050-0000000",
  role: "admin",
  tariffIlsPerKwh: DEFAULT_TARIFF_ILS,
  notifyEmail: true,
  notifyBatteryThreshold: 3.35,
  notifyOfflineHours: 30,
  quietHoursStart: "22:00",
  quietHoursEnd: "07:00",
};

// Simple seeded PRNG so numbers stay stable across refreshes
function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

interface DemoSeedDevice {
  id: string;
  tbDeviceId: string;
  tbDeviceName: string;
  ownerEmail: string | null;
  displayName: string;
  locationLabel: string;
  baseKwh: number;
  dailyMean: number;
  dailySpread: number;
  startVoltage: number;
  hoursAgo: number;
  alert: string | null;
  seed: number;
}

const DEMO_SEEDS: DemoSeedDevice[] = [
  {
    id: "dev-apt-4",
    tbDeviceId: "11111111-1111-4111-8111-111111111111",
    tbDeviceName: "7C:4F:AD:79:A5:D8",
    ownerEmail: "abcdefg@gmail.com",
    displayName: "דירה 4 - ניסוי",
    locationLabel: "תל אביב, הרצל 12",
    baseKwh: 4218.5,
    dailyMean: 16.4,
    dailySpread: 5.5,
    startVoltage: 3.92,
    hoursAgo: 2,
    alert: null,
    seed: 101,
  },
  {
    id: "dev-office",
    tbDeviceId: "22222222-2222-4222-8222-222222222222",
    tbDeviceName: "A4:CF:12:8B:41:2E",
    ownerEmail: "omerc0855@gmail.com",
    displayName: "משרד ראשי",
    locationLabel: "רמת גן, הבורסה",
    baseKwh: 12840.2,
    dailyMean: 28.6,
    dailySpread: 9.2,
    startVoltage: 3.74,
    hoursAgo: 5,
    alert: null,
    seed: 202,
  },
  {
    id: "dev-warehouse",
    tbDeviceId: "33333333-3333-4333-8333-333333333333",
    tbDeviceName: "EC:62:60:19:F3:A0",
    ownerEmail: "oref9311@gmail.com",
    displayName: "מחסן לוגיסטי",
    locationLabel: "פתח תקווה, אזור תעשייה",
    baseKwh: 8912.0,
    dailyMean: 11.2,
    dailySpread: 3.8,
    startVoltage: 3.28,
    hoursAgo: 14,
    alert: "power_loss_detected",
    seed: 303,
  },
  {
    id: "dev-unit-b",
    tbDeviceId: "44444444-4444-4444-8444-444444444444",
    tbDeviceName: "58:BF:25:C0:77:11",
    ownerEmail: "abab1@gmail.com",
    displayName: "יחידת דיור ב׳",
    locationLabel: "ראשון לציון, מערב",
    baseKwh: 2154.8,
    dailyMean: 9.5,
    dailySpread: 3.4,
    startVoltage: 3.51,
    hoursAgo: 38,
    alert: null,
    seed: 404,
  },
  {
    id: "dev-unassigned",
    tbDeviceId: "55555555-5555-4555-8555-555555555555",
    tbDeviceName: "D8:BC:38:04:1C:99",
    ownerEmail: null,
    displayName: "מונה במעבדה (ללא שיוך)",
    locationLabel: "מעבדת פיתוח",
    baseKwh: 312.4,
    dailyMean: 4.1,
    dailySpread: 1.9,
    startVoltage: 4.05,
    hoursAgo: 1,
    alert: null,
    seed: 505,
  },
];

// Mutable in-memory state for interactive demo actions (Ack alarms, update settings)
const demoState = {
  profile: { ...DEMO_PROFILE },
  ackedAlarmIds: new Set<string>(),
  clearedAlarmIds: new Set<string>(),
  deletedDeviceIds: new Set<string>(),
  customRules: [] as AlarmRuleItem[],
};

function generateHistoryForSeed(seed: DemoSeedDevice, days = 90) {
  const rand = seededRandom(seed.seed);
  const now = Date.now() - seed.hoursAgo * 3_600_000;
  const kwhSeries: TelemetryPoint[] = [];
  const battSeries: TelemetryPoint[] = [];

  let currentKwh = seed.baseKwh;
  let currentV = seed.startVoltage + 0.14;

  for (let i = days; i >= 0; i--) {
    const ts = now - i * 86_400_000;
    const dayOfWeek = new Date(ts).getDay();
    const weekendFactor = dayOfWeek === 5 || dayOfWeek === 6 ? 1.18 : 1.0;
    const usage = Math.max(
      1.2,
      (seed.dailyMean + (rand() - 0.5) * seed.dailySpread * 2) * weekendFactor
    );
    currentKwh = Math.round((currentKwh + usage) * 1000) / 1000;
    currentV = Math.max(3.05, Math.min(4.18, currentV - 0.0014 + (rand() - 0.5) * 0.03));

    kwhSeries.push({ ts, value: currentKwh });
    battSeries.push({ ts, value: Math.round(currentV * 100) / 100 });
  }

  return { kwhSeries, battSeries };
}

export function getDemoDevices(tariffIls = demoState.profile.tariffIlsPerKwh): DeviceSummary[] {
  const alarms = getDemoAlarms();
  return DEMO_SEEDS.filter((seed) => !demoState.deletedDeviceIds.has(seed.id)).map((seed) => {
    const { kwhSeries, battSeries } = generateHistoryForSeed(seed, 35);
    const lastKwh = kwhSeries[kwhSeries.length - 1]?.value ?? seed.baseKwh;
    const lastMonthKwh = kwhSeries[Math.max(0, kwhSeries.length - 31)]?.value ?? seed.baseKwh;
    const monthConsumptionKwh = Math.round((lastKwh - lastMonthKwh) * 10) / 10;
    const lastV = battSeries[battSeries.length - 1]?.value ?? seed.startVoltage;
    const lastTs = new Date(Date.now() - seed.hoursAgo * 3_600_000).toISOString();
    const activeAlarmsCount = alarms.filter(
      (a) => a.deviceId === seed.id && a.status === "active"
    ).length;
    const hasActivePowerLoss = alarms.some(
      (a) =>
        a.deviceId === seed.id &&
        a.status === "active" &&
        a.alarmType === "power_loss"
    );

    return {
      id: seed.id,
      tbDeviceId: seed.tbDeviceId,
      tbDeviceName: seed.tbDeviceName,
      ownerEmail: seed.ownerEmail,
      displayName: seed.displayName,
      locationLabel: seed.locationLabel,
      lastTotalKwh: lastKwh,
      lastBatteryVoltage: lastV,
      lastAlert: seed.alert,
      lastMonthRead: lastMonthKwh,
      monthConsumptionKwh,
      monthCostIls: Math.round(monthConsumptionKwh * tariffIls * 100) / 100,
      lastTs,
      activeAlarmsCount,
      hasActivePowerLoss,
      syncedAt: new Date().toISOString(),
    };
  });
}

export function getDemoDeviceTelemetry(
  deviceId: string,
  fromMs: number,
  toMs: number,
  tariffIls = demoState.profile.tariffIlsPerKwh
): DeviceTelemetryResponse | null {
  const seed = DEMO_SEEDS.find(
    (s) => s.id === deviceId && !demoState.deletedDeviceIds.has(s.id)
  );
  if (!seed) return null;

  const { kwhSeries, battSeries } = generateHistoryForSeed(seed, 120);
  const filteredKwh = kwhSeries.filter((p) => p.ts >= fromMs && p.ts <= toMs);
  // Always keep at least 90 days for battery trend so short ranges aren't a flat 2-point line
  const battFromMs = Math.min(fromMs, toMs - 90 * 86_400_000);
  const filteredBatt = battSeries.filter((p) => p.ts >= battFromMs && p.ts <= toMs);

  const consumption = computeDailyConsumption(filteredKwh, tariffIls);

  // Simulate billing cycle starting at the 1st of the current month
  const nowDate = new Date();
  const monthStartMs = Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), 1);
  const openingPoint =
    kwhSeries.find((p) => p.ts >= monthStartMs) ?? kwhSeries[Math.max(0, kwhSeries.length - 31)];
  const currentPoint = kwhSeries[kwhSeries.length - 1];
  const openingRead = openingPoint?.value ?? null;
  const currentRead = currentPoint?.value ?? null;
  const billingKwh =
    openingRead !== null && currentRead !== null
      ? Math.max(0, Math.round((currentRead - openingRead) * 1000) / 1000)
      : null;

  return {
    mode: "demo",
    deviceId: seed.id,
    deviceName: seed.displayName,
    from: fromMs,
    to: toMs,
    tariffIls,
    billing: {
      openingRead,
      openingTs: openingPoint?.ts ?? monthStartMs,
      currentRead,
      consumptionKwh: billingKwh,
      costIls:
        billingKwh !== null ? Math.round(billingKwh * tariffIls * 100) / 100 : null,
      tariffIls,
    },
    series: {
      total_kwh: filteredKwh,
      battery_voltage: filteredBatt,
    },
    consumption,
  };
}

export function getDemoAlarms(): AlarmItem[] {
  const now = Date.now();
  const base: AlarmItem[] = [
    {
      id: "alarm-1",
      deviceId: "dev-warehouse",
      deviceName: "מחסן לוגיסטי",
      ruleId: "rule-pl-1",
      alarmType: "power_loss",
      titleHe: "זוהתה הפסקת חשמל",
      detailsHe:
        "בעקבות נפילת המתח ייתכן אי-דיוק בקריאת המונה. מומלץ לוודא את הערך מול המונה הפיזי.",
      severity: "critical",
      status: demoState.clearedAlarmIds.has("alarm-1")
        ? "cleared"
        : demoState.ackedAlarmIds.has("alarm-1")
          ? "acked"
          : "active",
      observedValue: "power_loss_detected",
      startedAt: new Date(now - 14 * 3_600_000).toISOString(),
      ackedAt: demoState.ackedAlarmIds.has("alarm-1") ? new Date().toISOString() : null,
      clearedAt: demoState.clearedAlarmIds.has("alarm-1") ? new Date().toISOString() : null,
    },
    {
      id: "alarm-2",
      deviceId: "dev-warehouse",
      deviceName: "מחסן לוגיסטי",
      ruleId: "rule-bat-1",
      alarmType: "low_battery",
      titleHe: "סוללת גיבוי חלשה",
      detailsHe: "מתח הסוללה ירד מתחת לסף 3.35V — מומלץ להחליף בקרוב.",
      severity: "warning",
      status: demoState.clearedAlarmIds.has("alarm-2")
        ? "cleared"
        : demoState.ackedAlarmIds.has("alarm-2")
          ? "acked"
          : "active",
      observedValue: "3.28V",
      startedAt: new Date(now - 26 * 3_600_000).toISOString(),
      ackedAt: demoState.ackedAlarmIds.has("alarm-2") ? new Date().toISOString() : null,
      clearedAt: demoState.clearedAlarmIds.has("alarm-2") ? new Date().toISOString() : null,
    },
    {
      id: "alarm-3",
      deviceId: "dev-unit-b",
      deviceName: "יחידת דיור ב׳",
      ruleId: "rule-off-1",
      alarmType: "offline",
      titleHe: "המונה לא מדווח",
      detailsHe: "לא התקבל שידור חדש מהמונה מזה 38 שעות (סף מוגדר: 30 שעות).",
      severity: "warning",
      status: demoState.clearedAlarmIds.has("alarm-3")
        ? "cleared"
        : demoState.ackedAlarmIds.has("alarm-3")
          ? "acked"
          : "active",
      observedValue: "38 שעות",
      startedAt: new Date(now - 8 * 3_600_000).toISOString(),
      ackedAt: demoState.ackedAlarmIds.has("alarm-3") ? new Date().toISOString() : null,
      clearedAt: demoState.clearedAlarmIds.has("alarm-3") ? new Date().toISOString() : null,
    },
    {
      id: "alarm-4",
      deviceId: "dev-apt-4",
      deviceName: "דירה 4 - ניסוי",
      ruleId: null,
      alarmType: "power_loss",
      titleHe: "זוהתה הפסקת חשמל",
      detailsHe: "נפילת מתח קצרה — המונה חזר לשדר באופן תקין.",
      severity: "info",
      status: "cleared",
      observedValue: "power_loss_detected",
      startedAt: new Date(now - 5 * 86_400_000).toISOString(),
      ackedAt: new Date(now - 4 * 86_400_000).toISOString(),
      clearedAt: new Date(now - 4 * 86_400_000).toISOString(),
    },
  ];
  return base.filter((a) => !demoState.deletedDeviceIds.has(a.deviceId));
}

export function deleteDemoDevice(deviceId: string): boolean {
  const exists = DEMO_SEEDS.some((s) => s.id === deviceId);
  if (!exists) return false;
  demoState.deletedDeviceIds.add(deviceId);
  demoState.customRules = demoState.customRules.filter((r) => r.deviceId !== deviceId);
  return true;
}

export function ackDemoAlarm(alarmId: string): boolean {
  demoState.ackedAlarmIds.add(alarmId);
  return true;
}

export function clearDemoAlarm(alarmId: string): boolean {
  demoState.clearedAlarmIds.add(alarmId);
  demoState.ackedAlarmIds.delete(alarmId);
  return true;
}

export function getDemoAlarmRules(deviceId?: string): AlarmRuleItem[] {
  const defaults: AlarmRuleItem[] = [
    {
      id: "rule-bat-default",
      deviceId: deviceId ?? "dev-apt-4",
      name: "סוללת גיבוי חלשה",
      ruleType: "low_battery",
      threshold: 3.35,
      severity: "warning",
      enabled: true,
    },
    {
      id: "rule-off-default",
      deviceId: deviceId ?? "dev-apt-4",
      name: "היעדר דיווח (Offline)",
      ruleType: "offline",
      threshold: 30,
      severity: "warning",
      enabled: true,
    },
    {
      id: "rule-pl-default",
      deviceId: deviceId ?? "dev-apt-4",
      name: "התראת הפסקת חשמל",
      ruleType: "power_loss",
      threshold: null,
      severity: "critical",
      enabled: true,
    },
  ];
  return [
    ...defaults,
    ...demoState.customRules.filter((r) => !deviceId || r.deviceId === deviceId),
  ];
}

export function addDemoAlarmRule(rule: Omit<AlarmRuleItem, "id">): AlarmRuleItem {
  const created: AlarmRuleItem = {
    ...rule,
    id: `rule-custom-${Date.now()}`,
  };
  demoState.customRules.push(created);
  return created;
}

export function getDemoProfile(): UserProfile {
  return { ...demoState.profile };
}

export function updateDemoProfile(patch: Partial<UserProfile>): UserProfile {
  demoState.profile = { ...demoState.profile, ...patch };
  return { ...demoState.profile };
}
