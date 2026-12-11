// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import { describe, expect, it } from "vitest";
import { formatResetTime } from "./aiGuideStatus";

describe("formatResetTime", () => {
  // Built from local times, so the test passes in any time zone.
  const now = new Date(2026, 11, 11, 15, 30);

  it("gives only the time when the reset is later today", () => {
    expect(formatResetTime(new Date(2026, 11, 11, 23, 0).toISOString(), "en", now)).toBe("23:00");
  });

  it("adds the weekday when the reset is another day", () => {
    expect(formatResetTime(new Date(2026, 11, 12, 9, 0).toISOString(), "en", now)).toBe(
      "Sat 09:00"
    );
  });

  it("speaks Arabic on the Arabic site", () => {
    const text = formatResetTime(new Date(2026, 11, 11, 23, 0).toISOString(), "ar", now);
    expect(text).not.toBe("23:00");
    expect(text.length).toBeGreaterThan(0);
  });
});
