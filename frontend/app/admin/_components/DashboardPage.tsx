// Copyright (c) 2026 Zainab Alawi. All rights reserved.

"use client";

import { useCallback, useEffect, useState } from "react";
import { getStatus, runStatusCheck, type ApiStatus, type CheckResult } from "@/lib/api/admin";
import { formatDateTime } from "@/lib/format";
import { commitUrl } from "@/lib/site";
import type { AdminPageId } from "../_lib/adminPages";
import { describeError } from "../_lib/describeError";
import GitHubPanel from "./GitHubPanel";

// This site's own build (Vercel exposes these to the browser at build time; a local build has none).
const SITE_COMMIT = process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA;
const REPO = {
  VERCEL_GIT_PROVIDER: process.env.NEXT_PUBLIC_VERCEL_GIT_PROVIDER,
  VERCEL_GIT_REPO_OWNER: process.env.NEXT_PUBLIC_VERCEL_GIT_REPO_OWNER,
  VERCEL_GIT_REPO_SLUG: process.env.NEXT_PUBLIC_VERCEL_GIT_REPO_SLUG,
};

const RESULT_STYLE: Record<CheckResult["status"], { mark: string; className: string }> = {
  ok: { mark: "✓ ok", className: "border-accent/50 text-accent" },
  warn: { mark: "! warn", className: "border-yellow-500/50 text-yellow-300" },
  fail: { mark: "✗ fail", className: "border-red-500/50 text-red-400" },
};

/** "c5b3a5e…" linked to GitHub when the repo is known; "local build" / "unknown" otherwise. */
function Commit({ sha, fallback }: { sha: string | null | undefined; fallback: string }) {
  if (!sha) return <span className="text-gray-500">{fallback}</span>;
  const url = commitUrl(sha, REPO);
  const short = sha.slice(0, 7);
  return url ? (
    <a href={url} target="_blank" rel="noreferrer" className="text-accent hover:underline">
      {short}
    </a>
  ) : (
    <span>{short}</span>
  );
}

/** One number with a label; opens the page it's about when given one. */
function StatTile({ label, value, onOpen }: { label: string; value: number; onOpen?: () => void }) {
  const body = (
    <>
      <span className="block font-display text-2xl font-bold text-white">{value}</span>
      <span className="block font-mono text-xs text-gray-400">{label}</span>
    </>
  );
  const className = "rounded border border-border bg-panel/40 px-4 py-3 text-left";
  return onOpen ? (
    <button type="button" onClick={onOpen} className={`${className} hover:border-accent/50`}>
      {body}
    </button>
  ) : (
    <div className={className}>{body}</div>
  );
}

/**
 * Is everything working right now? Which version runs where, a few counts from our own
 * database, and one button per service the site depends on. A failed check is also written
 * to the System log, so it is on record even after this page is closed.
 */
export default function DashboardPage({
  token,
  onOpen,
  onChecked,
}: {
  token: string;
  onOpen: (page: AdminPageId) => void;
  /** After checks ran: the System log may have new rows. */
  onChecked: () => void;
}) {
  const [status, setStatus] = useState<ApiStatus | null>(null);
  const [results, setResults] = useState<Record<string, CheckResult>>({});
  const [running, setRunning] = useState<string[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setStatus(await getStatus(token));
      setError("");
    } catch (e) {
      setError(describeError(e));
    }
  }, [token]);

  // First load (callbacks, not the effect body, set the state).
  useEffect(() => {
    let cancelled = false;
    getStatus(token)
      .then((s) => !cancelled && setStatus(s))
      .catch((e) => !cancelled && setError(describeError(e)));
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function runOne(id: string) {
    setRunning((r) => [...r, id]);
    try {
      const result = await runStatusCheck(token, id);
      setResults((r) => ({ ...r, [id]: result }));
    } catch (e) {
      setError(describeError(e));
    } finally {
      setRunning((r) => r.filter((x) => x !== id));
    }
  }

  // One after another, so each result appears as it comes in and the rate limit isn't hit at once.
  async function run(ids: string[]) {
    for (const id of ids) await runOne(id);
    await load(); // counts may have changed (a failure adds a System log row)
    onChecked();
  }

  const busy = running.length > 0;

  return (
    <section className="space-y-10">
      {error && (
        <p role="alert" className="font-mono text-sm text-red-400">
          {error}
        </p>
      )}

      {!status && !error && <p className="font-mono text-sm text-gray-500">loading…</p>}

      {status && (
        <>
          <div>
            <h2 className="font-display text-xl font-semibold">Running now</h2>
            <dl className="mt-3 grid gap-x-6 gap-y-1 rounded border border-border bg-panel/40 px-4 py-3 font-mono text-xs text-gray-300 sm:grid-cols-[auto_1fr]">
              <dt className="text-gray-500">api</dt>
              <dd>
                {status.origin} · <Commit sha={status.commit} fallback="no commit (local)" /> · up
                since {formatDateTime(status.startedAt)}
              </dd>
              <dt className="text-gray-500">site</dt>
              <dd>
                <Commit sha={SITE_COMMIT} fallback="local build" />
              </dd>
            </dl>
          </div>

          <div>
            <h2 className="font-display text-xl font-semibold">At a glance</h2>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatTile
                label="open problems"
                value={status.counts.openProblems}
                onOpen={() => onOpen("system-log")}
              />
              <StatTile
                label="Gemini warnings (open)"
                value={status.counts.openGeminiProblems}
                onOpen={() => onOpen("system-log")}
              />
              <StatTile
                label="messages, last 7 days"
                value={status.counts.messagesLast7Days}
                onOpen={() => onOpen("inbox")}
              />
              <StatTile
                label="unread messages"
                value={status.counts.unreadMessages}
                onOpen={() => onOpen("inbox")}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-xl font-semibold">Live checks</h2>
              <button
                type="button"
                onClick={() => run(status.checks.map((c) => c.id))}
                disabled={busy}
                className="rounded border border-accent px-3 py-1 font-mono text-xs text-accent hover:bg-accent/10 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? "running…" : "run all"}
              </button>
            </div>
            <p className="mt-1 text-sm text-gray-400">
              Each check talks to the real service now. Failures also go to the System log.
            </p>

            <ul className="mt-3 space-y-2">
              {status.checks.map((check) => {
                const result = results[check.id];
                const isRunning = running.includes(check.id);
                return (
                  <li key={check.id} className="rounded border border-border p-3 font-mono text-sm">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2">
                          <span className="text-gray-100">{check.name}</span>
                          {result && !isRunning && (
                            <span
                              className={`rounded border px-1.5 py-0.5 text-xs ${RESULT_STYLE[result.status].className}`}
                            >
                              {RESULT_STYLE[result.status].mark}
                            </span>
                          )}
                        </p>
                        <p className="mt-1 text-xs text-gray-500">{check.description}</p>
                        {result && !isRunning && (
                          <p className="mt-2 text-xs text-gray-300" aria-live="polite">
                            {result.detail}{" "}
                            <span className="text-gray-500">
                              ({result.ms} ms · {formatDateTime(result.checkedAt)})
                            </span>
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => run([check.id])}
                        disabled={busy}
                        className="shrink-0 rounded border border-border px-2 py-1 text-xs text-gray-300 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isRunning ? "running…" : "run"}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <GitHubPanel token={token} />
        </>
      )}
    </section>
  );
}
