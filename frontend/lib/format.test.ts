// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import { describe, expect, it } from "vitest";
import { formatDuration } from "@/lib/format";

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
