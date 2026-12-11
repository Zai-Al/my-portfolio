// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import { describe, expect, it } from "vitest";
import { adminHash, parseAdminHash } from "./adminPages";

describe("parseAdminHash", () => {
  it("reads a page and a Dashboard tab", () => {
    expect(parseAdminHash("#dashboard/health")).toEqual({ page: "dashboard", tab: "health" });
  });

  it("opens the Overview when the Dashboard has no tab (old #dashboard links)", () => {
    expect(parseAdminHash("#dashboard")).toEqual({ page: "dashboard", tab: "overview" });
  });

  it("keeps other pages as they were", () => {
    expect(parseAdminHash("#skills").page).toBe("skills");
  });

  it("falls back to the Dashboard Overview for anything unknown", () => {
    expect(parseAdminHash("")).toEqual({ page: "dashboard", tab: "overview" });
    expect(parseAdminHash("#nope/whatever")).toEqual({ page: "dashboard", tab: "overview" });
    expect(parseAdminHash("#dashboard/nope")).toEqual({ page: "dashboard", tab: "overview" });
  });
});

describe("adminHash", () => {
  it("adds the tab only for the Dashboard", () => {
    expect(adminHash({ page: "dashboard", tab: "github" })).toBe("#dashboard/github");
    expect(adminHash({ page: "inbox", tab: "github" })).toBe("#inbox");
  });

  it("round-trips through parseAdminHash", () => {
    const where = { page: "dashboard", tab: "visitors" } as const;
    expect(parseAdminHash(adminHash(where))).toEqual(where);
  });
});
