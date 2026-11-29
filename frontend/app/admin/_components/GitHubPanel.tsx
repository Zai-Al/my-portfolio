// Copyright (c) 2026 Zainab Alawi. All rights reserved.

"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  getGitHubSummary,
  getRunFailures,
  type GitHubSummary,
  type WorkflowRun,
} from "@/lib/api/admin";
import { formatDate, formatDateTime, formatDuration } from "@/lib/format";
import { describeError } from "../_lib/describeError";

// The chart library loads only when the chart is shown, so the rest of the page appears sooner.
const RunsChart = dynamic(() => import("@/components/charts/RunsChart"), {
  loading: () => <p className="font-mono text-xs text-gray-500">loading chart…</p>,
});

const BADGE = {
  passed: { mark: "✓ passed", className: "border-accent/50 text-accent" },
  failed: { mark: "✗ failed", className: "border-red-500/50 text-red-400" },
  running: { mark: "● running", className: "border-yellow-500/50 text-yellow-300" },
  other: { mark: "– skipped", className: "border-border text-gray-400" },
} as const;

function runState(run: WorkflowRun): keyof typeof BADGE {
  if (run.status !== "completed") return "running";
  if (run.conclusion === "success") return "passed";
  if (run.conclusion === "failure" || run.conclusion === "timed_out") return "failed";
  return "other"; // cancelled, skipped, neutral
}

const CHECKS = {
  passing: BADGE.passed,
  failing: BADGE.failed,
  pending: { mark: "● pending", className: BADGE.running.className },
  none: { mark: "– no checks", className: BADGE.other.className },
} as const;

function Badge({ mark, className }: { mark: string; className: string }) {
  return (
    <span className={`shrink-0 rounded border px-1.5 py-0.5 text-xs ${className}`}>{mark}</span>
  );
}

const linkClass = "text-accent hover:underline";

/**
 * The repo's CI and merge state, read from GitHub (admin only, read only): whether development
 * is released, the latest release, the last CI runs as a chart, recent runs of every workflow
 * (a failed one shows which job and step failed), and open pull requests with their checks.
 */
export default function GitHubPanel({ token }: { token: string }) {
  const [data, setData] = useState<GitHubSummary | null>(null);
  const [notSetUp, setNotSetUp] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getGitHubSummary(token, true);
      if (result.configured) setData(result.summary);
      else setNotSetUp(true);
      setError("");
    } catch (e) {
      setError(describeError(e));
    } finally {
      setLoading(false);
    }
  }, [token]);

  // First load (callbacks, not the effect body, set the state).
  useEffect(() => {
    let cancelled = false;
    getGitHubSummary(token)
      .then((r) => {
        if (cancelled) return;
        if (r.configured) setData(r.summary);
        else setNotSetUp(true);
      })
      .catch((e) => !cancelled && setError(describeError(e)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [token]);

  const repoUrl = data ? `https://github.com/${data.repository}` : null;

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-xl font-semibold">GitHub</h2>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="rounded border border-border px-2 py-1 font-mono text-xs text-gray-300 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "loading…" : "refresh"}
        </button>
      </div>
      <p className="mt-1 text-sm text-gray-400">
        CI and merges, read from GitHub (refreshes at most once a minute).
        {data && (
          <>
            {" "}
            <a href={repoUrl!} target="_blank" rel="noreferrer" className={linkClass}>
              {data.repository} ↗
            </a>
          </>
        )}
      </p>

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

/** One run; a failed one can show which job and step failed (asked for on demand). */
function RunRow({ run, token }: { run: WorkflowRun; token: string }) {
  const state = runState(run);
  const [failures, setFailures] = useState<{ job: string; step: string }[] | null>(null);
  const [error, setError] = useState("");

  async function why() {
    try {
      setFailures(await getRunFailures(token, run.id));
    } catch (e) {
      setError(describeError(e));
    }
  }

  return (
    <li className="rounded border border-border p-3 font-mono text-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-gray-100" title={run.title}>
            {run.title}
          </p>
          <p className="mt-1 text-xs text-gray-500">
            {run.workflow} · {run.branch} · {run.trigger} · {formatDateTime(run.startedAt)}
            {run.seconds !== null && ` · ${formatDuration(run.seconds)}`} ·{" "}
            <a href={run.url} target="_blank" rel="noreferrer" className={linkClass}>
              open ↗
            </a>
          </p>
        </div>
        <Badge {...BADGE[state]} />
      </div>
      {state === "failed" && (
        <div className="mt-2 text-xs">
          {failures === null && !error && (
            <button type="button" onClick={why} className="text-gray-400 hover:text-gray-200">
              ▸ what failed?
            </button>
          )}
          {error && <p className="text-red-400">{error}</p>}
          {failures && (
            <ul className="space-y-1 text-gray-300">
              {failures.map((f) => (
                <li key={`${f.job}|${f.step}`}>
                  <span className="text-red-400">✗</span> {f.job} → {f.step}
                </li>
              ))}
              {failures.length === 0 && <li className="text-gray-500">no failed step reported</li>}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}
