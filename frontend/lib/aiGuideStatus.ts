// Copyright (c) 2026 Zainab Alawi. All rights reserved.

// Whether the AI guide is "resting" (the day's free Gemini quota, or the site's own daily
// limit, is used up), shared by the chat widget and the home page terminal, so both say so
// before anyone types. Asked once per page load, by whichever needs it first; a "resting"
// answer mid-chat updates it too. At the reset it turns back on by itself.

import { useEffect, useSyncExternalStore } from "react";
import { getAskStatus } from "./api/ask";

export type AiGuideState = { resting: false } | { resting: true; resetsAt: string };

const AVAILABLE: AiGuideState = { resting: false };
let state: AiGuideState = AVAILABLE;
let asked = false;
let wakeTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(next: AiGuideState) {
  state = next;
  clearTimeout(wakeTimer);
  if (next.resting) {
    const wait = new Date(next.resetsAt).getTime() - Date.now();
    // Past the reset (or a bad time): available again; otherwise turn back on at the reset.
    if (!(wait > 0)) state = AVAILABLE;
    else wakeTimer = setTimeout(() => set(AVAILABLE), Math.min(wait, 2 ** 31 - 1));
  }
  listeners.forEach((l) => l());
}

/** The API said "resting" while answering: show it everywhere until resetsAt. */
export function markAiResting(resetsAt: string) {
  set({ resting: true, resetsAt });
}

/** Asks the API once per page load; a failure just leaves the guide "available" (asking will tell). */
function askOnce() {
  if (asked) return;
  asked = true;
  getAskStatus()
    .then((s) => set(s.available ? AVAILABLE : { resting: true, resetsAt: s.resetsAt }))
    .catch(() => {
      asked = false; // try again next time something needs it
    });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The guide's state; `ask` = this component wants it known now (e.g. the chat just opened). */
export function useAiGuideStatus(ask: boolean): AiGuideState {
  useEffect(() => {
    if (ask) askOnce();
  }, [ask]);
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => AVAILABLE
  );
}

/**
 * When the guide is back, in the visitor's own time and language: "11:00", or with the
 * weekday ("Sat 09:00") when that isn't today for them.
 */
export function formatResetTime(resetsAt: string, locale: string, now = new Date()): string {
  const at = new Date(resetsAt);
  const sameDay = at.toDateString() === now.toDateString();
  return new Intl.DateTimeFormat(locale === "ar" ? "ar" : "en-GB", {
    ...(sameDay ? {} : { weekday: "short" }),
    hour: "2-digit",
    minute: "2-digit",
  }).format(at);
}
