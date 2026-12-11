// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import { describe, expect, it } from "vitest";
import { formatDuration, formatTimeLeft } from "@/lib/format";

describe("formatDuration", () => {
  it("shows seconds under a minute, then minutes and two-digit seconds", () => {
    expect(formatDuration(45)).toBe("45s");
    expect(formatDuration(76)).toBe("1m 16s");
    expect(formatDuration(605)).toBe("10m 05s");
  });

  it("rounds and never goes negative", () => {
    expect(formatDuration(59.6)).toBe("1m 00s");
    expect(formatDuration(-3)).toBe("0s");
  });
});

describe("formatTimeLeft", () => {
  it("says hours and minutes, or minutes alone", () => {
    expect(formatTimeLeft((5 * 60 + 12) * 60_000 + 30_000)).toBe("5 h 12 m");
    expect(formatTimeLeft(12 * 60_000)).toBe("12 m");
  });

  it("never says 0 m or a negative time", () => {
    expect(formatTimeLeft(30_000)).toBe("under a minute");
    expect(formatTimeLeft(-5_000)).toBe("under a minute");
  });
});
