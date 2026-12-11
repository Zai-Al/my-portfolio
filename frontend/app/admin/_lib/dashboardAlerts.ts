// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import type { GitHubSummary } from "@/lib/api/admin";
import type { ContactMessage, SystemLogEntry } from "@/lib/types";
import type { AdminPageId, DashboardTabId } from "./adminPages";
import { latestFinished, runState } from "./workflowRuns";

/** Something on the Overview that needs a look, and where to go about it. */
export type DashboardAlert = {
  id: "problems" | "ci" | "api-check" | "unread";
  text: string;
  /** "fail" = something is broken; "info" = something is waiting for me. */
  tone: "fail" | "info";
  page: AdminPageId;
  tab?: DashboardTabId;
};

/** CI counts on the branches that go live; PR branches (e.g. Dependabot's) have their own checks. */
export const RELEASE_BRANCHES = ["development", "main"];

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * The alerts strip: open problems in the System log, the last CI run on development/main or the
 * last API check failed, unread messages. GitHub is null while it loads or when it can't be read
 * (then no GitHub alerts: the GitHub tab says why).
 */
export function dashboardAlerts({
  systemLog,
  messages,
  github,
}: {
  systemLog: SystemLogEntry[];
  messages: ContactMessage[];
  github: GitHubSummary | null;
}): DashboardAlert[] {
  const alerts: DashboardAlert[] = [];

  const open = systemLog.filter((e) => !e.resolved).length;
  if (open > 0)
    alerts.push({
      id: "problems",
      text: `${plural(open, "open problem")} in the System log`,
      tone: "fail",
      page: "system-log",
    });

  const ci = github && latestFinished(github.ciRuns, RELEASE_BRANCHES);
  if (ci && runState(ci) === "failed")
    alerts.push({
      id: "ci",
      text: `Last CI run on ${ci.branch} failed: ${ci.title}`,
      tone: "fail",
      page: "dashboard",
      tab: "github",
    });

  const apiCheck = github && latestFinished(github.apiCheckRuns);
  if (apiCheck && runState(apiCheck) === "failed")
    alerts.push({
      id: "api-check",
      text: "Last live API check failed",
      tone: "fail",
      page: "dashboard",
      tab: "health",
    });

  const unread = messages.filter((m) => !m.read).length;
  if (unread > 0)
    alerts.push({
      id: "unread",
      text: plural(unread, "unread message"),
      tone: "info",
      page: "inbox",
    });

  return alerts;
}
