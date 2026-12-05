// Copyright (c) 2026 Zainab Alawi. All rights reserved.

// What visitors do on the site, sent to Umami Cloud as custom events (page views are counted by
// Umami itself). Cookieless, and only public facts: a command name, a project slug, never what a
// visitor typed to the AI guide. Does nothing until NEXT_PUBLIC_UMAMI_WEBSITE_ID is set (the
// script is then on the page) and never on /admin (its own layout has no Umami).

/** Every event the site sends, with the details each one carries. Names ≤ 50 characters (Umami's limit). */
export type AnalyticsEvents = {
  /** A known terminal command ran ("whoami", "open my-project"); anything else is "other". */
  "terminal-command": { command: string };
  /** The AI guide opened: its own button, a question from the terminal, or a project's "ask" button. */
  "ai-guide-open": { from: "button" | "request" };
  /** A question was sent to the AI guide (the text itself is never sent). */
  "ai-question": Record<string, never>;
  /** A project's popup opened. (Its own page is a normal page view.) */
  "project-open": { slug: string };
  /** A project's repo or demo link was clicked. */
  "project-link": { slug: string; kind: "repo" | "demo" | "website" };
  /** The CV was opened or downloaded. */
  "cv-download": { from: "terminal" | "contact" };
  /** The language button switched the site. */
  "language-switch": { to: string };
};

type Umami = { track: (event: string, data?: Record<string, string>) => void };

/** Sends one event to Umami if its script is on the page; otherwise (local, not set up yet) nothing happens. */
export function track<E extends keyof AnalyticsEvents>(
  event: E,
  ...[data]: AnalyticsEvents[E] extends Record<string, never> ? [] : [AnalyticsEvents[E]]
): void {
  const umami = (globalThis as { umami?: Umami }).umami;
  try {
    umami?.track(event, data);
  } catch {
    // Analytics must never break the page.
  }
}
