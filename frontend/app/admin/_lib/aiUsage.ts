// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import type { AiGuideStatus, AiUsageKind } from "@/lib/api/admin";

/** What each kind of Gemini call is, in the admin's words. */
export const AI_KIND_LABEL: Record<AiUsageKind, string> = {
  question: "visitor questions",
  translation: "translations (admin)",
  search: "AI search (finding content)",
  index: "AI knowledge rebuilds",
  "status-check": "Dashboard checks",
};

/** The bar turns yellow from here, red at the limit. */
export const WARN_AT = 0.8;

export type UsageLevel = "ok" | "warn" | "full";

/** How full today's question count is against the limit (no limit = always ok). */
export function usageLevel({
  questions,
  limit,
}: Pick<AiGuideStatus, "questions" | "limit">): UsageLevel {
  if (!limit) return "ok";
  if (questions >= limit) return "full";
  return questions >= limit * WARN_AT ? "warn" : "ok";
}

/** Why the guide is resting, for the admin. */
export const restingReason = (reason: AiGuideStatus["reason"]) =>
  reason === "limit" ? "daily question limit reached" : "Gemini says the free quota is used up";
