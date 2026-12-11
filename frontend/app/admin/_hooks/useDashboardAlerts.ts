// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import { useEffect, useMemo, useState } from "react";
import { getGitHubSummary, type GitHubSummary } from "@/lib/api/admin";
import type { ContactMessage, SystemLogEntry } from "@/lib/types";
import { dashboardAlerts } from "../_lib/dashboardAlerts";

/**
 * The Dashboard's alerts, for its Overview and the menu badge. The System log and the inbox are
 * already loaded by the portal; GitHub is asked once (the API answers from its one-minute cache),
 * so the alerts don't wait for the GitHub tab to be opened.
 */
export function useDashboardAlerts(
  token: string,
  enabled: boolean,
  systemLog: SystemLogEntry[],
  messages: ContactMessage[]
) {
  const [github, setGitHub] = useState<GitHubSummary | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    getGitHubSummary(token)
      .then((a) => !cancelled && setGitHub(a.configured ? a.summary : null))
      .catch(() => {}); // the GitHub tab shows the reason
    return () => {
      cancelled = true;
    };
  }, [token, enabled]);

  return useMemo(
    () => dashboardAlerts({ systemLog, messages, github }),
    [systemLog, messages, github]
  );
}
