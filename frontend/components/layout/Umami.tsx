// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import Script from "next/script";
import { umamiSettings } from "@/lib/umami";

/**
 * Umami Cloud: page views plus the custom events in lib/analytics.ts. No cookies; search
 * parameters left out; visitors whose browser asks not to be tracked aren't. Only on the public
 * site (not /admin), and only once NEXT_PUBLIC_UMAMI_WEBSITE_ID is set. next.config.js allows
 * the script's host in the CSP from the same settings.
 */
export default function Umami() {
  const umami = umamiSettings({
    NEXT_PUBLIC_UMAMI_WEBSITE_ID: process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID,
    NEXT_PUBLIC_UMAMI_SCRIPT_URL: process.env.NEXT_PUBLIC_UMAMI_SCRIPT_URL,
    NEXT_PUBLIC_UMAMI_HOST_URL: process.env.NEXT_PUBLIC_UMAMI_HOST_URL,
    NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL:
      process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL,
  });
  if (!umami) return null;
  return (
    <Script
      src={umami.src}
      data-website-id={umami.websiteId}
      data-host-url={umami.hostUrl}
      data-domains={umami.domains}
      data-exclude-search="true"
      data-do-not-track="true"
      strategy="afterInteractive"
    />
  );
}
