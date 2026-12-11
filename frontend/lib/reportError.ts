// Copyright (c) 2026 Zainab Alawi. All rights reserved.

// Sends crashes in the visitor's browser to the API, which puts them in the admin's
// System log (source "Frontend"). Only the error itself is sent: kind, name, message,
// stack and the page path, never what the visitor typed. Best effort: if sending fails,
// nothing else happens.

import { request } from "./api/http";

export type ErrorKind = "render" | "layout" | "unhandled";

export type ErrorReport = {
  kind: ErrorKind;
  message: string;
  name?: string;
  stack?: string;
  path?: string;
  digest?: string;
};

/** A page sends at most this many reports until it is reloaded (the API also limits per visitor). */
export const MAX_REPORTS_PER_PAGE = 5;

// Same caps as the API (ClientErrorsController); longer text is cut, not refused.
const MAX = { message: 500, name: 100, stack: 4000, path: 300, digest: 100 };

const cut = (text: string | undefined, max: number) =>
  text === undefined ? undefined : text.length <= max ? text : text.slice(0, max - 1) + "…";

/** Turns whatever was thrown (an Error, a string, anything) into a report. */
export function toReport(
  kind: ErrorKind,
  error: unknown,
  path?: string,
  digest?: string
): ErrorReport {
  const e = error instanceof Error ? error : null;
  const message = e?.message || (typeof error === "string" ? error : String(error ?? "")) || "?";
  return {
    kind,
    message: cut(message, MAX.message)!,
    name: cut(e?.name, MAX.name),
    stack: cut(e?.stack, MAX.stack),
    path: cut(path, MAX.path),
    digest: cut(digest, MAX.digest),
  };
}

// Errors that say nothing about this site: browser extensions, the browser's own harmless
// warnings, cancelled or failed network requests (the visitor went offline or left the page),
// cross-origin scripts that hide their details, and Next.js's own control-flow signals.
const NOISE_MESSAGES = [
  /ResizeObserver loop/i,
  /^Script error\.?$/i,
  /^(Failed to fetch|Load failed|NetworkError when attempting to fetch resource\.?)$/i,
];
const NOISE_NAMES = new Set(["AbortError"]);
const EXTENSION_URL = /\b(chrome|moz|safari(-web)?|ms-browser)-extension:\/\//i;

export function isNoise(report: ErrorReport): boolean {
  if (report.name && NOISE_NAMES.has(report.name)) return true;
  if (NOISE_MESSAGES.some((re) => re.test(report.message))) return true;
  if (report.stack && EXTENSION_URL.test(report.stack)) return true;
  if (report.digest?.startsWith("NEXT_")) return true; // redirect() / notFound()
  return false;
}

/** Decides which reports go out: no noise, each distinct error once, at most `max` per page. */
export function createReportGate(max = MAX_REPORTS_PER_PAGE) {
  const seen = new Set<string>();
  return (report: ErrorReport): boolean => {
    if (isNoise(report) || seen.size >= max) return false;
    const key = `${report.kind}|${report.name ?? ""}|${report.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  };
}

const gate = createReportGate();

// Production builds report; `npm run dev` only when asked to (so half-written code while
// developing doesn't fill the live System log).
const enabled =
  process.env.NODE_ENV === "production" || process.env.NEXT_PUBLIC_REPORT_DEV_ERRORS === "true";

/** Reports one error, if it is worth it. Never throws. */
export function reportError(kind: ErrorKind, error: unknown, digest?: string) {
  if (!enabled || typeof window === "undefined") return;
  const report = toReport(kind, error, window.location.pathname, digest);
  if (!gate(report)) return;
  // keepalive: still sent if the visitor leaves the page right away.
  request("/api/client-errors", {
    method: "POST",
    body: report,
    init: { keepalive: true, cache: "no-store" },
  }).catch(() => {});
}
