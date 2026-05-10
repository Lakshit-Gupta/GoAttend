"use client";

import { useEffect } from "react";

/**
 * Registers the service worker once on the client, in production only.
 * Skipped in development so HMR isn't shadowed by stale cached assets.
 */
export function PwaRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") return;

    navigator.serviceWorker.register("/sw.js").catch((err) => {
      console.warn("[PWA] SW registration failed:", err);
    });
  }, []);

  return null;
}

export default PwaRegister;
