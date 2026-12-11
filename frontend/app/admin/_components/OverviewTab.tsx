// Copyright (c) 2026 Zainab Alawi. All rights reserved.

"use client";

import { formatDateTime } from "@/lib/format";
import { commitUrl } from "@/lib/site";
import { useApiStatus } from "../_hooks/useApiStatus";
import type { AdminPageId, DashboardTabId } from "../_lib/adminPages";
import type { DashboardAlert } from "../_lib/dashboardAlerts";
import LoadState from "./LoadState";
import StatTile from "./StatTile";

// This site's own build (Vercel exposes these to the browser at build time; a local build has none).
const SITE_COMMIT = process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA;
const REPO = {
  VERCEL_GIT_PROVIDER: process.env.NEXT_PUBLIC_VERCEL_GIT_PROVIDER,
  VERCEL_GIT_REPO_OWNER: process.env.NEXT_PUBLIC_VERCEL_GIT_REPO_OWNER,
  VERCEL_GIT_REPO_SLUG: process.env.NEXT_PUBLIC_VERCEL_GIT_REPO_SLUG,
};

const ALERT_STYLE: Record<DashboardAlert["tone"], { mark: string; className: string }> = {
  fail: { mark: "✗", className: "border-red-500/40 bg-red-500/10 text-red-300" },
  info: { mark: "●", className: "border-accent/40 bg-accent/10 text-accent" },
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

/** The Dashboard's first tab: what needs a look, a few counts, and which version runs where. */
export default function OverviewTab({
  token,
  alerts,
  onOpen,
}: {
  token: string;
  alerts: DashboardAlert[];
  onOpen: (page: AdminPageId, tab?: DashboardTabId) => void;
}) {
  const { status, error } = useApiStatus(token);

  return (
    <div className="space-y-10">
      <div>
        <h2 className="font-display text-xl font-semibold">Needs a look</h2>
        {alerts.length === 0 ? (
          <p className="mt-3 font-mono text-sm text-accent">✓ nothing right now</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {alerts.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => onOpen(a.page, a.tab)}
                  className={`flex w-full items-center gap-3 rounded border px-4 py-2 text-left font-mono text-sm hover:brightness-125 ${ALERT_STYLE[a.tone].className}`}
                >
                  <span aria-hidden="true">{ALERT_STYLE[a.tone].mark}</span>
                  <span className="min-w-0 flex-1 truncate" title={a.text}>
                    {a.text}
                  </span>
                  <span aria-hidden="true" className="text-xs opacity-70">
                    open →
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <LoadState error={error} loading={!status} />

      {status && (
        <>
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
        </>
      )}
    </div>
  );
}
