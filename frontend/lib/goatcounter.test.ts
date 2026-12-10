// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import { describe, expect, it } from "vitest";
import { goatCounterSettings } from "@/lib/goatcounter";

describe("goatCounterSettings (script tag and CSP hosts)", () => {
  it("is off without a code, or with one that isn't a plain name", () => {
    expect(goatCounterSettings({})).toBeNull();
    expect(goatCounterSettings({ NEXT_PUBLIC_GOATCOUNTER_CODE: " " })).toBeNull();
    expect(goatCounterSettings({ NEXT_PUBLIC_GOATCOUNTER_CODE: "evil.com/x" })).toBeNull();
  });

  it("script from gc.zgo.at, counts sent to the site's own host, only the live domain counts", () => {
    expect(
      goatCounterSettings({
        NEXT_PUBLIC_GOATCOUNTER_CODE: " My-Site ",
        NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL: "example.vercel.app",
      })
    ).toEqual({
      src: "https://gc.zgo.at/count.js",
      scriptOrigin: "https://gc.zgo.at",
      endpoint: "https://my-site.goatcounter.com/count",
      sendOrigin: "https://my-site.goatcounter.com",
      productionHost: "example.vercel.app",
    });
  });
});
