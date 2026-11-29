// Copyright (c) 2026 Zainab Alawi. All rights reserved.

// Building blocks shared by the login and two-factor screens.

"use client";

import { useRef, useState } from "react";
import { CODE_LENGTH, codeOf, deleteDigit, emptyDigits, enterDigits } from "@/lib/codeDigits";

export const authInputClass =
  "mt-3 w-full rounded border border-border bg-void px-3 py-2 font-mono text-sm text-white outline-none focus:border-accent";

export function AuthCard({
  title,
  children,
  onSubmit,
}: {
  title: string;
  children: React.ReactNode;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-sm rounded-lg border border-border bg-panel/80 p-6 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.6)] backdrop-blur-md"
      >
        <h1 className="font-display text-xl font-semibold text-white">{title}</h1>
        {children}
      </form>
    </main>
  );
}

/**
 * Six boxes, one digit each. Typing moves to the next box; Backspace clears the box (or the one
 * before when it is empty); click or use ←/→ to fix any digit; a pasted or phone-filled code
 * fills them all. Reports the code once every box has a digit, else "".
 */
export function CodeInput({ onChange }: { onChange: (code: string) => void }) {
  const [digits, setDigits] = useState(emptyDigits);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  function update(next: { digits: string[]; focus: number }) {
    setDigits(next.digits);
    onChange(codeOf(next.digits));
    const box = boxes.current[next.focus];
    box?.focus();
    box?.select();
  }

  function onType(i: number, value: string) {
    // The box's text is selected on focus, so typing replaces it; if the caret was placed
    // beside the old digit instead, keep only the new one.
    const old = digits[i];
    const text = old && value.length === 2 ? value.replace(old, "") || old : value;
    update(enterDigits(digits, i, text));
  }

  function onKey(i: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace") {
      e.preventDefault();
      update(deleteDigit(digits, i));
    } else if (e.key === "Delete") {
      e.preventDefault();
      update({ digits: digits.map((d, j) => (j === i ? "" : d)), focus: i });
    } else if (e.key === "ArrowLeft" && i > 0) {
      e.preventDefault();
      update({ digits, focus: i - 1 });
    } else if (e.key === "ArrowRight" && i < CODE_LENGTH - 1) {
      e.preventDefault();
      update({ digits, focus: i + 1 });
    }
  }

  return (
    <div
      role="group"
      aria-label="6-digit code from your authenticator app"
      className="mt-3 grid grid-cols-6 gap-2"
    >
      {digits.map((digit, i) => (
        <input
          key={i}
          ref={(el) => {
            boxes.current[i] = el;
          }}
          value={digit}
          onChange={(e) => onType(i, e.target.value)}
          onKeyDown={(e) => onKey(i, e)}
          onPaste={(e) => {
            e.preventDefault();
            update(enterDigits(digits, i, e.clipboardData.getData("text")));
          }}
          onFocus={(e) => e.target.select()}
          inputMode="numeric"
          // Lets the phone offer the code from an SMS/app; it lands in the first box and fills all.
          autoComplete={i === 0 ? "one-time-code" : "off"}
          autoFocus={i === 0}
          maxLength={CODE_LENGTH}
          aria-label={`Digit ${i + 1} of ${CODE_LENGTH}`}
          className="h-12 w-full rounded border border-border bg-void text-center font-mono text-lg text-white caret-accent outline-none focus:border-accent"
        />
      ))}
    </div>
  );
}

/**
 * The full-width submit button (like "log in"), and a small link that cancels the half-done
 * sign-in. Going back in the browser doesn't: the password-only session stays, and /admin would
 * open on this screen again.
 */
export function AuthActions({
  busy,
  ready,
  label,
  onLogout,
}: {
  busy: boolean;
  /** All six digits entered. */
  ready: boolean;
  label: string;
  onLogout: () => void;
}) {
  return (
    <>
      <button
        disabled={busy || !ready}
        className="mt-4 w-full rounded bg-accent py-2 font-mono text-sm text-void disabled:opacity-50"
      >
        {busy ? "checking..." : label}
      </button>
      <button
        type="button"
        onClick={onLogout}
        className="mt-3 block w-full text-center font-mono text-xs text-gray-400 hover:text-gray-200"
      >
        ← back to sign in
      </button>
    </>
  );
}
