// Copyright (c) 2026 Zainab Alawi. All rights reserved.

"use client";

import { useState } from "react";
import { runStatusCheck, type CheckResult } from "@/lib/api/admin";
import { formatDateTime } from "@/lib/format";
import { useApiStatus } from "../_hooks/useApiStatus";
import { describeError } from "../_lib/describeError";
import LoadState from "./LoadState";

const RESULT_STYLE: Record<CheckResult["status"], { mark: string; className: string }> = {
  ok: { mark: "✓ ok", className: "border-accent/50 text-accent" },
  warn: { mark: "! warn", className: "border-yellow-500/50 text-yellow-300" },
  fail: { mark: "✗ fail", className: "border-red-500/50 text-red-400" },
};

/**
 * One button per service the site depends on; each talks to the real service now. A failed
 * check is also written to the System log, so it is on record even after this page is closed.
 */
export default function LiveChecks({
  token,
  onChecked,
}: {
  token: string;
  /** After checks ran: the System log may have new rows. */
  onChecked: () => void;
}) {
  const { status, error, setError } = useApiStatus(token);
  const [results, setResults] = useState<Record<string, CheckResult>>({});
  const [running, setRunning] = useState<string[]>([]);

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
    onChecked();
  }

  const busy = running.length > 0;

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-xl font-semibold">Live checks</h2>
        {status && (
          <button
            type="button"
            onClick={() => run(status.checks.map((c) => c.id))}
            disabled={busy}
            className="rounded border border-accent px-3 py-1 font-mono text-xs text-accent hover:bg-accent/10 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? "running…" : "run all"}
          </button>
        )}
      </div>
      <p className="mt-1 text-sm text-gray-400">
        Each check talks to the real service now. Failures also go to the System log.
      </p>

      <div className="mt-3">
        <LoadState error={error} loading={!status} />
      </div>

      {status && (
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
      )}
    </div>
  );
}
