// Copyright (c) 2026 Zainab Alawi. All rights reserved.

// Turns Newman's JSON report into a short Markdown summary for the GitHub run page:
//   node tests/api/summary.mjs newman/api-check.json >> "$GITHUB_STEP_SUMMARY"

import { existsSync, readFileSync } from "node:fs";

const file = process.argv[2];
if (!file || !existsSync(file)) {
  console.log("### Live API check\n\nNo report: the checks did not run (see the step that failed).");
  process.exit(0);
}

const { run } = JSON.parse(readFileSync(file, "utf8"));
const { requests, assertions } = run.stats;
const failures = run.failures ?? [];
const ok = failures.length === 0;
const seconds = Math.round((run.timings.completed - run.timings.started) / 1000);

// Keeps a message on one table row.
const cell = (text) => String(text ?? "").replace(/\|/g, "\\|").replace(/\s+/g, " ").slice(0, 300);

const lines = [
  `### Live API check: ${ok ? "all passed ✅" : `${failures.length} failed ❌`}`,
  "",
  `${requests.total} requests, ${assertions.total - assertions.failed} of ${assertions.total} checks passed, ${seconds} s. The full HTML report is in the run's artifacts.`,
];

if (!ok) {
  lines.push("", "| Request | Check | Detail |", "|---|---|---|");
  for (const f of failures)
    lines.push(`| ${cell(f.source?.name)} | ${cell(f.error?.test ?? f.error?.name)} | ${cell(f.error?.message)} |`);
}

console.log(lines.join("\n"));
