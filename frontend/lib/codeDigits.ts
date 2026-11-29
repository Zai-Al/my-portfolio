// Copyright (c) 2026 Zainab Alawi. All rights reserved.

// The six code boxes on the admin's two-factor screens: what typing, pasting and deleting do.
// Kept apart from the component so the rules are unit-tested.

export const CODE_LENGTH = 6;

export const emptyDigits = (): string[] => Array<string>(CODE_LENGTH).fill("");

/**
 * Typing or pasting `text` into box `index`. Digits fill that box and the ones after it; a
 * whole code (a paste, or the phone filling it in) always starts at the first box. Returns the
 * new digits and the box to focus next.
 */
export function enterDigits(
  digits: string[],
  index: number,
  text: string
): { digits: string[]; focus: number } {
  const typed = text.replace(/\D/g, "");
  if (!typed) return { digits, focus: index };
  const start = typed.length >= CODE_LENGTH ? 0 : index;
  const chars = typed.slice(0, CODE_LENGTH - start).split("");
  const next = [...digits];
  chars.forEach((d, i) => (next[start + i] = d));
  return { digits: next, focus: Math.min(start + chars.length, CODE_LENGTH - 1) };
}

/** Backspace in box `index`: clears it, or, if it is already empty, clears the box before and moves there. */
export function deleteDigit(digits: string[], index: number): { digits: string[]; focus: number } {
  const next = [...digits];
  if (next[index]) {
    next[index] = "";
    return { digits: next, focus: index };
  }
  if (index === 0) return { digits, focus: 0 };
  next[index - 1] = "";
  return { digits: next, focus: index - 1 };
}

/** The code once every box has a digit, else "" (so "verify" stays off until it's complete). */
export const codeOf = (digits: string[]): string => (digits.every(Boolean) ? digits.join("") : "");
