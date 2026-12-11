// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import type { AiGuideStatus, GitHubSummary } from "@/lib/api/admin";
import { formatDateTime } from "@/lib/format";
import type { ContactMessage, SystemLogEntry } from "@/lib/types";
import type { AdminPageId, DashboardTabId } from "./adminPages";
import { restingReason } from "./aiUsage";
import { latestFinished, runState } from "./workflowRuns";

/** Something on the Overview that needs a look, and where to go about it. */
export type DashboardAlert = {
  id: "problems" | "ai-resting" | "ci" | "api-check" | "unread";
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
 * The alerts strip: open problems in the System log, the AI guide resting (daily limit or quota
 * used up), the last CI run on development/main or the last API check failed, unread messages.
 * GitHub and the AI status are null while they load or when they can't be read (then no alert
 * about them: their tabs say why).
 */
export function dashboardAlerts({
  systemLog,
  messages,
  github,
  ai = null,
}: {
  systemLog: SystemLogEntry[];
  messages: ContactMessage[];
  github: GitHubSummary | null;
  ai?: AiGuideStatus | null;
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

  if (ai && !ai.available)
    alerts.push({
      id: "ai-resting",
      text: `AI guide is resting until ${formatDateTime(ai.resetsAt)}: ${restingReason(ai.reason)}`,
      tone: "fail",
      page: "dashboard",
      tab: "ai",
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
