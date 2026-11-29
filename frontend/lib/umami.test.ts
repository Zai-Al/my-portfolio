// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import { describe, expect, it } from "vitest";
import { umamiSettings } from "@/lib/umami";

describe("umamiSettings (Umami script tag and CSP hosts)", () => {
  it("is off without a website id", () => {
    expect(umamiSettings({})).toBeNull();
    expect(umamiSettings({ NEXT_PUBLIC_UMAMI_WEBSITE_ID: " " })).toBeNull();
  });

  it("Umami Cloud: script from cloud.umami.is, events to its gateway, only the live domain counts", () => {
    expect(
      umamiSettings({
        NEXT_PUBLIC_UMAMI_WEBSITE_ID: "abc",
        NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL: "example.vercel.app",
      })
    ).toEqual({
      websiteId: "abc",
      src: "https://cloud.umami.is/script.js",
      hostUrl: undefined,
      scriptOrigin: "https://cloud.umami.is",
      sendOrigin: "https://gateway.umami.is",
      domains: "example.vercel.app",
    });
  });

  it("another script host sends to itself, unless a host url is given", () => {
    const own = {
      NEXT_PUBLIC_UMAMI_WEBSITE_ID: "abc",
      NEXT_PUBLIC_UMAMI_SCRIPT_URL: "https://stats.example/s.js",
    };
    expect(umamiSettings(own)?.sendOrigin).toBe("https://stats.example");
    expect(
      umamiSettings({ ...own, NEXT_PUBLIC_UMAMI_HOST_URL: "https://collect.example/" })?.sendOrigin
    ).toBe("https://collect.example");
  });
});
