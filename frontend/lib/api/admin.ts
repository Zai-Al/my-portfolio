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

/** The admin Status page (GET /api/status): where the API runs, a few counts, the live checks. */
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
