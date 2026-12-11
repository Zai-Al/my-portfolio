// Copyright (c) 2026 Zainab Alawi. All rights reserved.

"use client";

import { useState } from "react";
import { getRunFailures, type WorkflowRun } from "@/lib/api/admin";
import { formatDateTime, formatDuration } from "@/lib/format";
import { describeError } from "../_lib/describeError";
import { RUN_BADGE, runState } from "../_lib/workflowRuns";

export function Badge({ mark, className }: { mark: string; className: string }) {
  return (
    <span className={`shrink-0 rounded border px-1.5 py-0.5 text-xs ${className}`}>{mark}</span>
  );
}

const linkClass = "text-accent hover:underline";

/** One GitHub Actions run; a failed one can show which job and step failed (asked for on demand). */
export default function RunRow({ run, token }: { run: WorkflowRun; token: string }) {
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
        <Badge {...RUN_BADGE[state]} />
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
