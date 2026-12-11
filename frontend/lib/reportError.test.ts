// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import { describe, expect, it } from "vitest";
import { createReportGate, isNoise, toReport } from "./reportError";

describe("toReport", () => {
  it("takes name, message and stack from an Error", () => {
    const r = toReport("render", new TypeError("x is undefined"), "/projects/a", "123");
    expect(r).toMatchObject({ kind: "render", name: "TypeError", message: "x is undefined" });
    expect(r.path).toBe("/projects/a");
    expect(r.digest).toBe("123");
    expect(r.stack).toContain("TypeError");
  });

  it("copes with things that aren't Errors", () => {
    expect(toReport("unhandled", "plain text").message).toBe("plain text");
    expect(toReport("unhandled", { code: 1 }).message).toBe("[object Object]");
    expect(toReport("unhandled", undefined).message).toBe("?");
  });

  it("cuts long text to the API's limits", () => {
    const r = toReport("render", new Error("m".repeat(900)));
    expect(r.message).toHaveLength(500);
    expect(r.message.endsWith("…")).toBe(true);
  });
});

describe("isNoise", () => {
  const report = (over: object) => ({ kind: "unhandled" as const, message: "boom", ...over });

  it("skips errors that say nothing about the site", () => {
    expect(isNoise(report({ message: "ResizeObserver loop limit exceeded" }))).toBe(true);
    expect(isNoise(report({ message: "Script error." }))).toBe(true);
    expect(isNoise(report({ message: "Failed to fetch" }))).toBe(true);
    expect(isNoise(report({ message: "Load failed" }))).toBe(true);
    expect(isNoise(report({ name: "AbortError" }))).toBe(true);
    expect(isNoise(report({ stack: "at x (chrome-extension://abc/content.js:1:1)" }))).toBe(true);
    expect(isNoise(report({ stack: "at x (moz-extension://abc/x.js:1:1)" }))).toBe(true);
    expect(isNoise(report({ digest: "NEXT_REDIRECT;replace;/" }))).toBe(true);
  });

  it("keeps real errors", () => {
    expect(isNoise(report({ name: "TypeError", message: "x is undefined" }))).toBe(false);
    expect(isNoise(report({ name: "ChunkLoadError", message: "Loading chunk 12 failed." }))).toBe(
      false
    );
  });
});

describe("createReportGate", () => {
  it("sends each distinct error once", () => {
    const gate = createReportGate();
    const r = toReport("render", new Error("same"));
    expect(gate(r)).toBe(true);
    expect(gate(r)).toBe(false);
    expect(gate(toReport("unhandled", new Error("same")))).toBe(true); // other kind = other error
  });

  it("stops after the per-page maximum", () => {
    const gate = createReportGate(3);
    const sent = Array.from({ length: 5 }, (_, i) => gate(toReport("render", new Error(`e${i}`))));
    expect(sent).toEqual([true, true, true, false, false]);
  });

  it("doesn't count noise towards the maximum", () => {
    const gate = createReportGate(1);
    expect(gate(toReport("unhandled", "Failed to fetch"))).toBe(false);
    expect(gate(toReport("render", new Error("real")))).toBe(true);
  });
});
