// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import { useEffect, useMemo, useState } from "react";
import {
  getAiUsage,
  getGitHubSummary,
  type AiGuideStatus,
  type GitHubSummary,
} from "@/lib/api/admin";
import type { ContactMessage, SystemLogEntry } from "@/lib/types";
import { dashboardAlerts } from "../_lib/dashboardAlerts";

/**
 * The Dashboard's alerts, for its Overview and the menu badge. The System log and the inbox are
 * already loaded by the portal; GitHub (from the API's one-minute cache) and the AI guide's state
 * are asked once, so the alerts don't wait for their tabs to be opened.
 */
export function useDashboardAlerts(
  token: string,
  enabled: boolean,
  systemLog: SystemLogEntry[],
  messages: ContactMessage[]
) {
  const [github, setGitHub] = useState<GitHubSummary | null>(null);
  const [ai, setAi] = useState<AiGuideStatus | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    getGitHubSummary(token)
      .then((a) => !cancelled && setGitHub(a.configured ? a.summary : null))
      .catch(() => {}); // the GitHub tab shows the reason
    getAiUsage(token)
      .then((u) => !cancelled && setAi(u.status))
      .catch(() => {}); // the AI guide tab shows the reason
    return () => {
      cancelled = true;
    };
  }, [token, enabled]);

  return useMemo(
    () => dashboardAlerts({ systemLog, messages, github, ai }),
    [systemLog, messages, github, ai]
  );
}
