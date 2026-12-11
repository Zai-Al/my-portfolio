// Copyright (c) 2026 Zainab Alawi. All rights reserved.

// Admin-only calls. Each needs the Supabase access token (password + authenticator code);
// the API rejects anything else with 401/403. All of them throw ApiError on failure.

import type { ContactMessage, SiteSettings, SystemLogEntry } from "@/lib/types";
import { request } from "./http";

/**
 * A content table with every field (GET <basePath>/full). The public list leaves out what the
 * admin chose to hide, and saving sends the whole row back, so the forms must start from this.
 */
export const adminList = <T>(basePath: string, token: string) =>
  request<T[]>(`${basePath}/full`, { token, init: { cache: "no-store" } });

export const adminCreate = (path: string, token: string, body: unknown) =>
  request(path, { method: "POST", token, body });
export const adminUpdate = (path: string, token: string, body: unknown) =>
  request(path, { method: "PUT", token, body });
export const adminPatch = (path: string, token: string, body: unknown) =>
  request(path, { method: "PATCH", token, body });
export const adminDelete = (path: string, token: string) =>
  request(path, { method: "DELETE", token });
/** Saves a new display order: SortOrder becomes each id's position in the list. */
export const adminReorder = (basePath: string, token: string, ids: number[]) =>
  request(`${basePath}/order`, { method: "PUT", token, body: ids });

export const getMessages = (token: string) =>
  request<ContactMessage[]>("/api/contact", { token, init: { cache: "no-store" } });

/** The System log: problems the API logged, open ones first. */
export const getSystemLog = (token: string) =>
  request<SystemLogEntry[]>("/api/system-log", { token, init: { cache: "no-store" } });

/** The full settings, email and phone included (the public read leaves them out). */
export const getFullSiteSettings = (token: string) =>
  request<SiteSettings>("/api/site-settings/full", { token, init: { cache: "no-store" } });

export const saveSiteSettings = (token: string, settings: SiteSettings) =>
  adminUpdate("/api/site-settings", token, { ...settings, id: 1 });

/** The admin Dashboard (GET /api/status): where the API runs, a few counts, the live checks. */
export type ApiStatus = {
  origin: string;
  commit: string | null;
  startedAt: string;
  counts: {
    openProblems: number;
    openGeminiProblems: number;
    messagesLast7Days: number;
    unreadMessages: number;
  };
  checks: { id: string; name: string; description: string }[];
};

/** One live check's result (POST /api/status/checks/{id}). */
export type CheckResult = {
  id: string;
  status: "ok" | "warn" | "fail";
  detail: string;
  ms: number;
  checkedAt: string;
};

export const getStatus = (token: string) =>
  request<ApiStatus>("/api/status", { token, init: { cache: "no-store" } });

/** Runs one check on the API now; a failure is also written to the System log. */
export const runStatusCheck = (token: string, id: string) =>
  request<CheckResult>(`/api/status/checks/${encodeURIComponent(id)}`, { method: "POST", token });

/** One GitHub Actions run, for the Dashboard's GitHub panel. */
export type WorkflowRun = {
  id: number;
  workflow: string;
  branch: string;
  title: string;
  trigger: string;
  status: string; // "completed", "in_progress", "queued"…
  conclusion: string | null; // "success", "failure", "cancelled"…
  startedAt: string;
  seconds: number | null;
  url: string;
};

export type GitHubSummary = {
  repository: string;
  runs: WorkflowRun[];
  ciRuns: WorkflowRun[];
  /** The live API check's latest runs (asked for on their own, newest first). */
  apiCheckRuns: WorkflowRun[];
  branches: { developmentAheadBy: number; developmentBehindBy: number } | null;
  release: { tag: string; name: string; publishedAt: string; url: string } | null;
  pullRequests: {
    number: number;
    title: string;
    author: string;
    openedAt: string;
    checks: "passing" | "failing" | "pending" | "none";
    url: string;
  }[];
  fetchedAt: string;
};

/**
 * The GitHub panel (GET /api/status/github); read only. Answers at once with the last result
 * (see fetchedAt); `fresh` ("refresh") waits for a new one if the last is over a minute old.
 */
export const getGitHubSummary = (token: string, fresh = false) =>
  request<PanelAnswer<GitHubSummary>>(`/api/status/github${fresh ? "?fresh=true" : ""}`, {
    token,
    init: { cache: "no-store" },
  });

/** For a failed run: which job failed and at which step. */
export const getRunFailures = (token: string, runId: number) =>
  request<{ job: string; step: string }[]>(`/api/status/github/runs/${runId}/failures`, {
    token,
    init: { cache: "no-store" },
  });

/** What an admin panel reading an outside service gets: nothing when it isn't set up. */
export type PanelAnswer<T> = { configured: false } | { configured: true; summary: T };

export type NamedCount = { name: string; count: number };

/** The Visitors panel's numbers, read from GoatCounter (counts are visitors, not page views). */
export type VisitorSummary = {
  days: number;
  from: string;
  to: string;
  visitors: number;
  previousVisitors: number;
  events: number;
  previousEvents: number;
  daily: { date: string; visitors: number; events: number }[];
  pages: NamedCount[];
  referrers: NamedCount[];
  countries: NamedCount[];
  eventCounts: (NamedCount & { details: NamedCount[] })[];
  /** GoatCounter had more paths than one answer holds: pages and events may be incomplete. */
  partial: boolean;
  dashboardUrl: string;
  fetchedAt: string;
};

export const VISITOR_RANGES = [7, 30, 90] as const;
export type VisitorRange = (typeof VISITOR_RANGES)[number];

/**
 * The Visitors panel (GET /api/status/visitors); read only. Answers at once with the last result
 * (see fetchedAt); `fresh` ("refresh") waits for a new one if the last is over 5 minutes old.
 */
export const getVisitorSummary = (token: string, days: VisitorRange, fresh = false) =>
  request<PanelAnswer<VisitorSummary>>(
    `/api/status/visitors?days=${days}${fresh ? "&fresh=true" : ""}`,
    { token, init: { cache: "no-store" } }
  );

/** Is the AI guide answering? reason: "limit" = our daily limit, "quota" = Gemini said it's used up. */
export type AiGuideStatus = {
  available: boolean;
  resetsAt: string;
  reason: "limit" | "quota" | null;
  questions: number;
  limit: number | null;
};

export type AiUsageKind = "question" | "translation" | "search" | "index" | "status-check";

/** The Dashboard's AI guide tab (GET /api/status/ai-usage): the API counts its own Gemini calls. */
export type AiUsageSummary = {
  status: AiGuideStatus;
  /** Gemini's quota day (Pacific time), e.g. "2026-12-11". */
  today: string;
  kinds: { kind: AiUsageKind; calls: number; answered: number; quotaHits: number; busy: number }[];
  /** Visitor questions per day, the last 30 days, oldest first. */
  days: { day: string; answered: number; quotaHits: number; busy: number; failed: number }[];
};

export const getAiUsage = (token: string) =>
  request<AiUsageSummary>("/api/status/ai-usage", { token, init: { cache: "no-store" } });

/** The AI guide's knowledge (GET /api/knowledge/status). */
export type KnowledgeStatus = {
  state: "idle" | "queued" | "running";
  lastStartedAt: string | null;
  lastFinishedAt: string | null;
  lastMessage: string | null;
  chunks: number;
  embedded: number;
};

export const getKnowledgeStatus = (token: string) =>
  request<KnowledgeStatus>("/api/knowledge/status", { token, init: { cache: "no-store" } });

/** Queues a rebuild; it runs in the background on the API. */
export const rebuildKnowledge = (token: string) =>
  request("/api/knowledge/reindex", { method: "POST", token });

/**
 * "Translate to Arabic": English texts by field name in, Arabic by field name out
 * (POST /api/translate, Gemini). Nothing is saved; the form shows the result for review.
 */
export const translateToArabic = (token: string, fields: Record<string, string | string[]>) =>
  request<{ fields: Record<string, string | string[]> }>("/api/translate", {
    method: "POST",
    token,
    body: { fields },
  });
