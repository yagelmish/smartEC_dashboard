export type UserRole = "admin" | "customer";

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: UserRole;
  tariffIlsPerKwh: number;
  notifyEmail: boolean;
  notifyBatteryThreshold: number;
  notifyOfflineHours: number;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
}

export interface DeviceSummary {
  id: string;
  tbDeviceId: string;
  tbDeviceName: string; // MAC address
  ownerEmail: string | null;
  displayName: string;
  locationLabel: string | null;
  lastTotalKwh: number | null;
  lastBatteryVoltage: number | null;
  lastAlert: string | null;
  lastMonthRead: number | null;
  monthConsumptionKwh: number | null;
  monthCostIls: number | null;
  lastTs: string | null;
  activeAlarmsCount: number;
  hasActivePowerLoss?: boolean;
  syncedAt: string;
}

export interface TelemetryPoint {
  ts: number;
  value: number;
}

export interface DailyConsumption {
  date: string; // YYYY-MM-DD
  label: string; // DD/MM
  kwh: number;
  costIls: number;
  estimated?: boolean;
  gapDays?: number;
}

export interface BillingSummary {
  openingRead: number | null;
  openingTs: number | null;
  currentRead: number | null;
  consumptionKwh: number | null;
  costIls: number | null;
  tariffIls: number;
}

export interface DeviceTelemetryResponse {
  mode: "demo" | "live";
  deviceId: string;
  deviceName: string;
  from: number;
  to: number;
  tariffIls: number;
  billing: BillingSummary;
  series: {
    total_kwh: TelemetryPoint[];
    battery_voltage: TelemetryPoint[];
  };
  consumption: {
    daily: DailyConsumption[];
    totalKwh: number;
    avgDailyKwh: number;
    totalCostIls: number;
    peakDay: DailyConsumption | null;
  };
}

export type AlarmSeverity = "info" | "warning" | "critical";
export type AlarmStatus = "active" | "acked" | "cleared";
export type AlarmRuleType = "low_battery" | "offline" | "power_loss" | "high_daily_kwh";

export interface AlarmItem {
  id: string;
  deviceId: string;
  deviceName: string;
  ruleId: string | null;
  alarmType: string;
  titleHe: string;
  detailsHe: string | null;
  severity: AlarmSeverity;
  status: AlarmStatus;
  observedValue: string | null;
  startedAt: string;
  ackedAt: string | null;
  clearedAt: string | null;
}

export interface AlarmRuleItem {
  id: string;
  deviceId: string;
  name: string;
  ruleType: AlarmRuleType;
  threshold: number | null;
  severity: AlarmSeverity;
  enabled: boolean;
}

export interface HealthResponse {
  status: "ok" | "degraded";
  mode: "demo" | "live";
  timestamp: string;
  supabase: {
    configured: boolean;
    reachable: boolean;
    error?: string;
  };
  thingsboard: {
    baseUrl: string;
    authMethod: "api_key" | "password" | "none";
    reachable: boolean;
    deviceCount?: number;
    error?: string;
  };
}
