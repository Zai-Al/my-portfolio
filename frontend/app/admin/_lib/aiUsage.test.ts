// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import { describe, expect, it } from "vitest";
import { usageLevel } from "./aiUsage";

describe("usageLevel", () => {
  it("is ok without a limit, however many questions", () => {
    expect(usageLevel({ questions: 9999, limit: null })).toBe("ok");
  });

  it("turns yellow from 80 % and red at the limit", () => {
    expect(usageLevel({ questions: 199, limit: 250 })).toBe("ok");
    expect(usageLevel({ questions: 200, limit: 250 })).toBe("warn");
    expect(usageLevel({ questions: 250, limit: 250 })).toBe("full");
    expect(usageLevel({ questions: 260, limit: 250 })).toBe("full");
  });
});
