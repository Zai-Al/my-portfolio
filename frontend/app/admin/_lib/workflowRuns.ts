// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import type { WorkflowRun } from "@/lib/api/admin";

/** How a run shows: its badge text and colours (words and marks, never colour alone). */
export const RUN_BADGE = {
  passed: { mark: "✓ passed", className: "border-accent/50 text-accent" },
  failed: { mark: "✗ failed", className: "border-red-500/50 text-red-400" },
  running: { mark: "● running", className: "border-yellow-500/50 text-yellow-300" },
  other: { mark: "– skipped", className: "border-border text-gray-400" },
} as const;

export type RunState = keyof typeof RUN_BADGE;

export function runState(run: WorkflowRun): RunState {
  if (run.status !== "completed") return "running";
  if (run.conclusion === "success") return "passed";
  if (run.conclusion === "failure" || run.conclusion === "timed_out") return "failed";
  return "other"; // cancelled, skipped, neutral
}

/** The newest run that has finished (runs come newest first), optionally only on some branches. */
export function latestFinished(runs: WorkflowRun[], branches?: string[]): WorkflowRun | null {
  return (
    runs.find((r) => r.status === "completed" && (!branches || branches.includes(r.branch))) ?? null
  );
}
