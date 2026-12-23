"use client";

import { useEffect } from "react";

/** Registers /sw.js in production only (in dev it would cache HMR chunks and confuse debugging). */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    const register = () => {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch(() => {
          // Non-fatal: the app works fine without a service worker.
        });
    };

    // Don't compete with the initial page load for bandwidth.
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);

  return null;
}

/** Drops cached pages that may contain the previous user's data (call on sign-out). */
export async function clearUserPageCache() {
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: "CLEAR_USER_CACHE" });
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith("smartec-pages-")).map((k) => caches.delete(k)));
    }
  } catch {
    // ignore
  }
}
