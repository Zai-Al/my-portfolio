// Copyright (c) 2026 Zainab Alawi. All rights reserved.

// What visitors do on the site, sent to GoatCounter: page views (components/layout/GoatCounter.tsx)
// and the custom events below. Cookieless, and only public facts: a command name, a project slug,
// never what a visitor typed to the AI guide. Does nothing until NEXT_PUBLIC_GOATCOUNTER_CODE is
// set (the script is then on the page), and never on /admin (its own layout has no GoatCounter).

/**
 * Every event the site sends, with the details each one carries. GoatCounter events have a name
 * only, so the details go into it in this order: "project-link:my-app:repo" (the admin's Visitors
 * panel splits them again at the first ":").
 */
export type AnalyticsEvents = {
  /** A known terminal command ran ("whoami", "open my-project"); anything else is "other". */
  "terminal-command": { command: string };
  /** The AI guide opened: its own button, a question from the terminal, or a project's "ask" button. */
  "ai-guide-open": { from: "button" | "request" };
  /** A question was sent to the AI guide (the text itself is never sent). */
  "ai-question": Record<string, never>;
  /** A project card was clicked; it opens the project's page (also counted as a page view). */
  "project-open": { slug: string };
  /** A project's repo or demo link was clicked. */
  "project-link": { slug: string; kind: "repo" | "demo" | "website" };
  /** The CV was opened or downloaded. */
  "cv-download": { from: "terminal" | "contact" };
  /** The language button switched the site. */
  "language-switch": { to: string };
};

type GoatCounter = { count: (vars: { path: string; title?: string; event?: boolean }) => void };

/** The name GoatCounter stores for an event: its name, then each detail, joined by ":". */
export function eventPath(event: string, data?: Record<string, string>): string {
  return [event, ...Object.values(data ?? {})].join(":");
}

/**
 * Whether this visit is counted: only on the live site (when its address is known; previews and
 * localhost never count), and never when the browser asks not to be tracked.
 */
export function shouldCount(where: {
  hostname: string;
  productionHost?: string;
  doNotTrack?: string | null;
}): boolean {
  if (where.doNotTrack === "1" || where.doNotTrack === "yes") return false;
  return !where.productionHost || where.hostname === where.productionHost;
}

/** Sends one event to GoatCounter if its script is on the page; otherwise (local, not set up yet) nothing happens. */
export function track<E extends keyof AnalyticsEvents>(
  event: E,
  ...[data]: AnalyticsEvents[E] extends Record<string, never> ? [] : [AnalyticsEvents[E]]
): void {
  const goatcounter = (globalThis as { goatcounter?: Partial<GoatCounter> }).goatcounter;
  try {
    goatcounter?.count?.({
      path: eventPath(event, data as Record<string, string> | undefined),
      title: event,
      event: true,
    });
  } catch {
    // Analytics must never break the page.
  }
}
