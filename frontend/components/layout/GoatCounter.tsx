// Copyright (c) 2026 Zainab Alawi. All rights reserved.

"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import Script from "next/script";
import { usePathname } from "next/navigation";
import { shouldCount } from "@/lib/analytics";
import { goatCounterSettings } from "@/lib/goatcounter";

const settings = goatCounterSettings({
  NEXT_PUBLIC_GOATCOUNTER_CODE: process.env.NEXT_PUBLIC_GOATCOUNTER_CODE,
  NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL: process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL,
});

type Counter = { count: (vars: { path: string }) => void };

const noChange = () => () => {};
const countsHere = () =>
  shouldCount({
    hostname: location.hostname,
    productionHost: settings?.productionHost,
    doNotTrack: navigator.doNotTrack,
  });

/**
 * GoatCounter: page views plus the custom events in lib/analytics.ts. No cookies; the path only
 * (never search parameters). Only on the public site (not /admin), only on the live address, and
 * not for browsers that ask not to be tracked. Its script counts just the first page, so each page
 * the visitor moves to inside the site is counted here. next.config.js allows its hosts in the CSP.
 */
export default function GoatCounter() {
  const pathname = usePathname();
  // Decided in the browser (the server can't know the address or the setting); false on the server.
  const counts = useSyncExternalStore(noChange, countsHere, () => false);
  const loaded = useRef(false);

  // Every page change after the script is in (the first page is counted when it loads).
  useEffect(() => {
    if (loaded.current) countPage(pathname);
  }, [pathname]);

  if (!settings || !counts) return null;
  return (
    <Script
      src={settings.src}
      data-goatcounter={settings.endpoint}
      data-goatcounter-settings='{"no_onload": true}'
      strategy="afterInteractive"
      onLoad={() => {
        loaded.current = true;
        countPage(location.pathname);
      }}
    />
  );
}

function countPage(path: string) {
  try {
    (globalThis as { goatcounter?: Partial<Counter> }).goatcounter?.count?.({ path });
  } catch {
    // Analytics must never break the page.
  }
}
