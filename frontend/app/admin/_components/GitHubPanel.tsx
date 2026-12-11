// Copyright (c) 2026 Zainab Alawi. All rights reserved.

"use client";

import { useCallback } from "react";
import dynamic from "next/dynamic";
import { getGitHubSummary, type GitHubSummary } from "@/lib/api/admin";
import { formatDate, formatDateTime } from "@/lib/format";
import { usePanelData } from "../_lib/usePanelData";
import { RUN_BADGE, runState } from "../_lib/workflowRuns";
import PanelHeader from "./PanelHeader";
import RunRow, { Badge } from "./RunRow";

// The chart library loads only when the chart is shown, so the rest of the page appears sooner.
const RunsChart = dynamic(() => import("@/components/charts/RunsChart"), {
  loading: () => <p className="font-mono text-xs text-gray-500">loading chart…</p>,
});

const CHECKS = {
  passing: RUN_BADGE.passed,
  failing: RUN_BADGE.failed,
  pending: { mark: "● pending", className: RUN_BADGE.running.className },
  none: { mark: "– no checks", className: RUN_BADGE.other.className },
} as const;

const linkClass = "text-accent hover:underline";

/**
 * The repo's CI and merge state, read from GitHub (admin only, read only): whether development
 * is released, the latest release, the last CI runs as a chart, recent runs of every workflow
 * (a failed one shows which job and step failed), and open pull requests with their checks.
 */
export default function GitHubPanel({ token }: { token: string }) {
  const load = useCallback((fresh: boolean) => getGitHubSummary(token, fresh), [token]);
  const { data, notSetUp, error, loading, refresh } = usePanelData<GitHubSummary>(load);

  const repoUrl = data ? `https://github.com/${data.repository}` : null;

  return (
    <div>
      <PanelHeader title="GitHub" loading={loading} onRefresh={refresh}>
        CI and merges, read from GitHub (refreshes at most once a minute).
        {data && (
          <>
            {" "}
            <a href={repoUrl!} target="_blank" rel="noreferrer" className={linkClass}>
              {data.repository} ↗
            </a>
          </>
        )}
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
        <div className="mt-3 space-y-6">
          <dl className="grid gap-x-6 gap-y-1 rounded border border-border bg-panel/40 px-4 py-3 font-mono text-xs text-gray-300 sm:grid-cols-[auto_1fr]">
            <dt className="text-gray-500">branches</dt>
            <dd>
              {!data.branches
                ? "couldn't compare development and main"
                : data.branches.developmentAheadBy === 0 && data.branches.developmentBehindBy === 0
                  ? "development = main (everything is released)"
                  : `development is ${data.branches.developmentAheadBy} commit${data.branches.developmentAheadBy === 1 ? "" : "s"} ahead of main (not released yet)`}
              {data.branches && data.branches.developmentBehindBy > 0 && (
                <span className="text-yellow-300">
                  {" "}
                  · {data.branches.developmentBehindBy} behind (main has commits development lacks)
                </span>
              )}
            </dd>
            <dt className="text-gray-500">release</dt>
            <dd>
              {data.release ? (
                <a href={data.release.url} target="_blank" rel="noreferrer" className={linkClass}>
                  {data.release.tag} · {formatDate(data.release.publishedAt)} ↗
                </a>
              ) : (
                "none yet"
              )}
            </dd>
            <dt className="text-gray-500">checked</dt>
            <dd>{formatDateTime(data.fetchedAt)}</dd>
          </dl>

          {data.ciRuns.length > 0 && (
            <div className="rounded border border-border bg-panel/40 p-4">
              <p className="font-display text-base font-semibold text-ink">
                CI: last {data.ciRuns.length} runs, time taken
              </p>
              <div className="mt-3">
                <RunsChart
                  runs={[...data.ciRuns]
                    .filter((r) => r.seconds !== null)
                    .reverse()
                    .map((r) => ({
                      id: r.id,
                      title: r.title,
                      startedAt: r.startedAt,
                      minutes: Math.round(((r.seconds ?? 0) / 60) * 10) / 10,
                      failed: runState(r) === "failed",
                    }))}
                />
              </div>
            </div>
          )}

          <div>
            <h3 className="font-display text-base font-semibold">Recent runs</h3>
            <ul className="mt-2 space-y-2">
              {data.runs.map((run) => (
                <RunRow key={run.id} run={run} token={token} />
              ))}
              {data.runs.length === 0 && (
                <li className="font-mono text-sm text-gray-500">no runs yet</li>
              )}
            </ul>
          </div>

          <div>
            <h3 className="font-display text-base font-semibold">
              Open pull requests ({data.pullRequests.length})
            </h3>
            <ul className="mt-2 space-y-2">
              {data.pullRequests.map((pr) => (
                <li
                  key={pr.number}
                  className="flex items-start justify-between gap-3 rounded border border-border p-3 font-mono text-sm"
                >
                  <div className="min-w-0">
                    <p className="text-gray-100">
                      #{pr.number} {pr.title}
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      {pr.author} · opened {formatDate(pr.openedAt)} ·{" "}
                      <a href={pr.url} target="_blank" rel="noreferrer" className={linkClass}>
                        open ↗
                      </a>
                    </p>
                  </div>
                  <Badge {...CHECKS[pr.checks]} />
                </li>
              ))}
              {data.pullRequests.length === 0 && (
                <li className="font-mono text-sm text-gray-500">none open</li>
              )}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
