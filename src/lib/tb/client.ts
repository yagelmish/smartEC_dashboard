import { getAppConfig } from "@/lib/config";
import {
  tbAttributeSchema,
  tbCustomerSchema,
  tbDeviceSchema,
  tbPageSchema,
  tbTimeseriesResponseSchema,
  type TbCustomer,
  type TbDevice,
  type TbTimeseriesResponse,
} from "./types";
import { z } from "zod";

/**
 * Server-only ThingsBoard REST API client.
 * Read-only for all sync/telemetry operations, plus explicit admin-only device deletion.
 * Zero changes are needed inside ThingsBoard or Make.
 *
 * Auth priority:
 *   1. TB_API_KEY  -> header `X-Authorization: ApiKey <key>` (preferred)
 *   2. TB_USERNAME + TB_PASSWORD -> cached JWT via POST /api/auth/login
 */

const TB_NULL_UUID = "13814000-1dd2-11b2-8080-808080808080";
const REQUEST_TIMEOUT_MS = 10_000;

let cachedJwt: { token: string; expiresAt: number } | null = null;

export function getTbAuthMethod(): "api_key" | "password" | "none" {
  const cfg = getAppConfig();
  if (cfg.hasTbApiKey) return "api_key";
  if (cfg.hasTbCredentials) return "password";
  return "none";
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
  } finally {
    clearTimeout(timer);
  }
}

async function getAuthHeader(): Promise<string> {
  const cfg = getAppConfig();
  const apiKey = process.env.TB_API_KEY?.trim();
  if (apiKey) {
    return `ApiKey ${apiKey}`;
  }

  const username = process.env.TB_USERNAME?.trim();
  const password = process.env.TB_PASSWORD?.trim();
  if (!username || !password) {
    throw new Error("ThingsBoard credentials are missing (set TB_API_KEY or TB_USERNAME/TB_PASSWORD)");
  }

  if (cachedJwt && cachedJwt.expiresAt > Date.now() + 60_000) {
    return `Bearer ${cachedJwt.token}`;
  }

  const res = await fetchWithTimeout(`${cfg.tbBaseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });

  if (!res.ok) {
    throw new Error(`ThingsBoard login failed (HTTP ${res.status})`);
  }

  const json = (await res.json()) as { token?: string };
  if (!json.token) {
    throw new Error("ThingsBoard login response did not include a token");
  }

  // Decode JWT exp claim when possible, otherwise cache for 1 hour
  let expiresAt = Date.now() + 3600_000;
  try {
    const payloadPart = json.token.split(".")[1];
    if (payloadPart) {
      const payload = JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf8")) as {
        exp?: number;
      };
      if (typeof payload.exp === "number") {
        expiresAt = payload.exp * 1000;
      }
    }
  } catch {
    // Fallback TTL is already set
  }

  cachedJwt = { token: json.token, expiresAt };
  return `Bearer ${json.token}`;
}

async function tbGet<T>(path: string, schema: z.ZodType<T>, retried = false): Promise<T> {
  const cfg = getAppConfig();
  const authHeader = await getAuthHeader();
  const res = await fetchWithTimeout(`${cfg.tbBaseUrl}${path}`, {
    method: "GET",
    headers: {
      "X-Authorization": authHeader,
      Accept: "application/json",
    },
  });

  // If cached JWT expired early, clear and retry once
  if (res.status === 401 && !retried && getTbAuthMethod() === "password") {
    cachedJwt = null;
    return tbGet(path, schema, true);
  }

  if (!res.ok) {
    throw new Error(`ThingsBoard API error ${res.status} on ${path}`);
  }

  const raw = await res.json();
  return schema.parse(raw);
}

const MAX_TB_PAGES = 50;

export async function listAllTbDevices(): Promise<TbDevice[]> {
  const devices: TbDevice[] = [];
  let page = 0;
  let hasNext = true;

  while (hasNext && page < MAX_TB_PAGES) {
    const res = await tbGet(
      `/api/tenant/devices?pageSize=100&page=${page}`,
      tbPageSchema(tbDeviceSchema)
    );
    devices.push(...res.data);
    hasNext = Boolean(res.hasNext);
    page++;
  }
  if (hasNext) {
    throw new Error(
      `ThingsBoard returned more than ${MAX_TB_PAGES * 100} devices; aborting sync to avoid partial data`
    );
  }
  return devices;
}

export async function listAllTbCustomers(): Promise<TbCustomer[]> {
  const customers: TbCustomer[] = [];
  let page = 0;
  let hasNext = true;

  while (hasNext && page < MAX_TB_PAGES) {
    const res = await tbGet(
      `/api/customers?pageSize=100&page=${page}`,
      tbPageSchema(tbCustomerSchema)
    );
    customers.push(...res.data);
    hasNext = Boolean(res.hasNext);
    page++;
  }
  return customers;
}

export interface TbAttributeEntry {
  key: string;
  value?: unknown;
  lastUpdateTs?: number;
}

export async function getDeviceServerAttributesWithMeta(
  tbDeviceId: string
): Promise<Record<string, TbAttributeEntry>> {
  const attrs = await tbGet(
    `/api/plugins/telemetry/DEVICE/${encodeURIComponent(tbDeviceId)}/values/attributes/SERVER_SCOPE`,
    z.array(tbAttributeSchema)
  );
  const map: Record<string, TbAttributeEntry> = {};
  for (const attr of attrs) {
    map[attr.key] = attr;
  }
  return map;
}

export async function getDeviceServerAttributes(
  tbDeviceId: string
): Promise<Record<string, unknown>> {
  const withMeta = await getDeviceServerAttributesWithMeta(tbDeviceId);
  const map: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(withMeta)) {
    map[key] = entry.value;
  }
  return map;
}

export async function getDeviceLatestTelemetry(
  tbDeviceId: string,
  keys: string[] = ["total_kwh", "battery_voltage", "alert"]
): Promise<TbTimeseriesResponse> {
  const qs = new URLSearchParams({ keys: keys.join(",") });
  return tbGet(
    `/api/plugins/telemetry/DEVICE/${encodeURIComponent(tbDeviceId)}/values/timeseries?${qs.toString()}`,
    tbTimeseriesResponseSchema
  );
}

export async function getDeviceTelemetryHistory(params: {
  tbDeviceId: string;
  keys: string[];
  startTs: number;
  endTs: number;
  agg: "NONE" | "AVG" | "MAX" | "MIN";
  interval?: number;
  limit?: number;
}): Promise<TbTimeseriesResponse> {
  const qs = new URLSearchParams({
    keys: params.keys.join(","),
    startTs: String(Math.floor(params.startTs)),
    endTs: String(Math.floor(params.endTs)),
    agg: params.agg,
    limit: String(params.limit ?? 1000),
    orderBy: "ASC",
  });
  if (params.agg !== "NONE" && params.interval) {
    qs.set("interval", String(Math.floor(params.interval)));
  }

  return tbGet(
    `/api/plugins/telemetry/DEVICE/${encodeURIComponent(params.tbDeviceId)}/values/timeseries?${qs.toString()}`,
    tbTimeseriesResponseSchema
  );
}

export function isAssignedCustomerId(customerId?: { id: string } | null): boolean {
  return Boolean(customerId?.id && customerId.id !== TB_NULL_UUID);
}

export async function deleteTbDevice(
  tbDeviceId: string,
  retried = false
): Promise<{ alreadyDeleted: boolean }> {
  const cfg = getAppConfig();
  const authHeader = await getAuthHeader();
  const res = await fetchWithTimeout(
    `${cfg.tbBaseUrl}/api/device/${encodeURIComponent(tbDeviceId)}`,
    {
      method: "DELETE",
      headers: {
        "X-Authorization": authHeader,
        Accept: "application/json",
      },
    }
  );

  if (res.status === 401 && !retried && getTbAuthMethod() === "password") {
    cachedJwt = null;
    return deleteTbDevice(tbDeviceId, true);
  }

  // If the device was already removed in ThingsBoard, proceed to clean up local DB
  if (res.status === 404) {
    return { alreadyDeleted: true };
  }

  if (res.status === 403) {
    throw new Error(
      "למפתח ה-API של ThingsBoard אין הרשאת מחיקת מכשירים (HTTP 403)"
    );
  }

  if (!res.ok) {
    throw new Error(
      `מחיקת המונה ב-ThingsBoard נכשלה (HTTP ${res.status})`
    );
  }

  return { alreadyDeleted: false };
}
