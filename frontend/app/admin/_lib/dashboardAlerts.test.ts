// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import { describe, expect, it } from "vitest";
import type { GitHubSummary, WorkflowRun } from "@/lib/api/admin";
import type { ContactMessage, SystemLogEntry } from "@/lib/types";
import { dashboardAlerts } from "./dashboardAlerts";
import { latestFinished } from "./workflowRuns";

let nextId = 1;
const run = (over: Partial<WorkflowRun> = {}): WorkflowRun => ({
  id: nextId++,
  workflow: "CI",
  branch: "development",
  title: "feat: something",
  trigger: "push",
  status: "completed",
  conclusion: "success",
  startedAt: "2026-12-01T10:00:00Z",
  seconds: 120,
  url: "https://example.test/run",
  ...over,
});

const github = (over: Partial<GitHubSummary> = {}): GitHubSummary => ({
  repository: "example/site",
  runs: [],
  ciRuns: [],
  apiCheckRuns: [],
  branches: null,
  release: null,
  pullRequests: [],
  fetchedAt: "2026-12-01T10:00:00Z",
  ...over,
});

const logEntry = (resolved: boolean) => ({ resolved }) as SystemLogEntry;
const message = (read: boolean) => ({ read }) as ContactMessage;

const ids = (alerts: ReturnType<typeof dashboardAlerts>) => alerts.map((a) => a.id);

describe("dashboardAlerts", () => {
  it("is quiet when all is well", () => {
    const alerts = dashboardAlerts({
      systemLog: [logEntry(true)],
      messages: [message(true)],
      github: github({ ciRuns: [run()], apiCheckRuns: [run({ workflow: "API check" })] }),
    });
    expect(alerts).toEqual([]);
  });

  it("counts open problems and unread messages, and links to their pages", () => {
    const alerts = dashboardAlerts({
      systemLog: [logEntry(false), logEntry(false), logEntry(true)],
      messages: [message(false)],
      github: null,
    });
    expect(alerts).toMatchObject([
      {
        id: "problems",
        text: "2 open problems in the System log",
        tone: "fail",
        page: "system-log",
      },
      { id: "unread", text: "1 unread message", tone: "info", page: "inbox" },
    ]);
  });

  it("flags a failed last CI run on a release branch, linking to the GitHub tab", () => {
    const alerts = dashboardAlerts({
      systemLog: [],
      messages: [],
      github: github({ ciRuns: [run({ conclusion: "failure", title: "fix: x" }), run()] }),
    });
    expect(alerts).toMatchObject([
      {
        id: "ci",
        text: "Last CI run on development failed: fix: x",
        page: "dashboard",
        tab: "github",
      },
    ]);
  });

  it("ignores failed CI on pull request branches and runs still going", () => {
    const alerts = dashboardAlerts({
      systemLog: [],
      messages: [],
      github: github({
        ciRuns: [
          run({ status: "in_progress", conclusion: null }),
          run({ branch: "dependabot/npm/x", conclusion: "failure" }),
          run({ branch: "main" }),
        ],
      }),
    });
    expect(alerts).toEqual([]);
  });

  it("flags a failed last API check, linking to the Health tab", () => {
    const alerts = dashboardAlerts({
      systemLog: [],
      messages: [],
      github: github({
        apiCheckRuns: [run({ workflow: "API check", branch: "main", conclusion: "timed_out" })],
      }),
    });
    expect(ids(alerts)).toEqual(["api-check"]);
    expect(alerts[0]).toMatchObject({ page: "dashboard", tab: "health" });
  });

  it("a passing run after a failure clears the alert", () => {
    const alerts = dashboardAlerts({
      systemLog: [],
      messages: [],
      github: github({ apiCheckRuns: [run(), run({ conclusion: "failure" })] }),
    });
    expect(alerts).toEqual([]);
  });
});

describe("dashboardAlerts: the AI guide", () => {
  const ai = { resetsAt: "2026-12-12T08:00:00Z", questions: 250, limit: 250 };

  it("flags a resting guide with the reason, linking to the AI guide tab", () => {
    const alerts = dashboardAlerts({
      systemLog: [],
      messages: [],
      github: null,
      ai: { ...ai, available: false, reason: "limit" },
    });
    expect(alerts).toMatchObject([
      { id: "ai-resting", tone: "fail", page: "dashboard", tab: "ai" },
    ]);
    expect(alerts[0].text).toContain("daily question limit reached");
  });

  it("is quiet while the guide answers", () => {
    const alerts = dashboardAlerts({
      systemLog: [],
      messages: [],
      github: null,
      ai: { ...ai, questions: 10, available: true, reason: null },
    });
    expect(alerts).toEqual([]);
  });
});

describe("latestFinished", () => {
  it("skips runs still going and other branches", () => {
    const wanted = run({ branch: "main" });
    const runs = [run({ status: "queued", conclusion: null }), run({ branch: "feature" }), wanted];
    expect(latestFinished(runs, ["development", "main"])).toBe(wanted);
    expect(latestFinished([])).toBeNull();
  });
});
