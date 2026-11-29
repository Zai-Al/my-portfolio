// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import { describe, expect, it } from "vitest";
import { codeOf, deleteDigit, emptyDigits, enterDigits } from "@/lib/codeDigits";

const d = (s: string) => s.split("").map((c) => (c === "_" ? "" : c));

describe("code boxes", () => {
  it("typing a digit fills the box and moves to the next", () => {
    expect(enterDigits(emptyDigits(), 0, "4")).toEqual({ digits: d("4_____"), focus: 1 });
    expect(enterDigits(d("4_____"), 1, "2")).toEqual({ digits: d("42____"), focus: 2 });
  });

  it("stays on the last box once it is filled", () => {
    expect(enterDigits(d("12345_"), 5, "6")).toEqual({ digits: d("123456"), focus: 5 });
  });

  it("ignores letters and spaces", () => {
    expect(enterDigits(emptyDigits(), 0, "a")).toEqual({ digits: emptyDigits(), focus: 0 });
  });

  it("a pasted or autofilled code fills every box from the first, wherever it lands", () => {
    expect(enterDigits(emptyDigits(), 3, "123 456")).toEqual({ digits: d("123456"), focus: 5 });
  });

  it("a shorter paste fills from the box it lands in", () => {
    expect(enterDigits(d("1_____"), 1, "23")).toEqual({ digits: d("123___"), focus: 3 });
  });

  it("typing into a box in the middle replaces just that digit", () => {
    expect(enterDigits(d("123456"), 2, "9")).toEqual({ digits: d("129456"), focus: 3 });
  });

  it("backspace clears the box, or the one before when it is already empty", () => {
    expect(deleteDigit(d("123___"), 2)).toEqual({ digits: d("12____"), focus: 2 });
    expect(deleteDigit(d("12____"), 2)).toEqual({ digits: d("1_____"), focus: 1 });
    expect(deleteDigit(d("123456"), 3)).toEqual({ digits: d("123_56"), focus: 3 });
    expect(deleteDigit(emptyDigits(), 0)).toEqual({ digits: emptyDigits(), focus: 0 });
  });

  it("only a complete code is sent", () => {
    expect(codeOf(d("123456"))).toBe("123456");
    expect(codeOf(d("123_56"))).toBe("");
  });
});
