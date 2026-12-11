// Copyright (c) 2026 Zainab Alawi. All rights reserved.

"use client";

import { useCallback } from "react";
import { getGitHubSummary, type GitHubSummary } from "@/lib/api/admin";
import { usePanelData } from "../_lib/usePanelData";
import PanelHeader from "./PanelHeader";
import RunRow from "./RunRow";

/**
 * The daily live API check (Newman on GitHub Actions, workflow "API check"): its latest runs,
 * read from GitHub. A failed run shows which step failed; its HTML report is on the run's page.
 */
export default function ApiCheckPanel({ token }: { token: string }) {
  const load = useCallback((fresh: boolean) => getGitHubSummary(token, fresh), [token]);
  const { data, notSetUp, error, loading, refresh } = usePanelData<GitHubSummary>(load);

  return (
    <div>
      <PanelHeader title="Live API check" loading={loading} onRefresh={refresh}>
        Newman checks the live API and site once a day and after each release (GitHub Actions). The
        full report is on each run&apos;s page.
      </PanelHeader>

      {error && (
        <p role="alert" className="mt-3 font-mono text-sm text-red-400">
          {error}
        </p>
      )}
      {loading && !data && !error && (
        <p className="mt-3 font-mono text-sm text-gray-500">loading from GitHub…</p>
      )}
      {notSetUp && (
        <p className="mt-3 font-mono text-sm text-gray-400">
          Not set up: the API needs GitHub:Repository (Render sets it by itself).
        </p>
      )}

      {data && (
        <ul className="mt-3 space-y-2">
          {data.apiCheckRuns.map((run) => (
            <RunRow key={run.id} run={run} token={token} />
          ))}
          {data.apiCheckRuns.length === 0 && (
            <li className="font-mono text-sm text-gray-500">no runs yet</li>
          )}
        </ul>
      )}
    </div>
  );
}
