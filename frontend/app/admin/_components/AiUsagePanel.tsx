// Copyright (c) 2026 Zainab Alawi. All rights reserved.

"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { getAiUsage, type AiUsageSummary, type PanelAnswer } from "@/lib/api/admin";
import { formatDateTime, formatTimeLeft } from "@/lib/format";
import { colors } from "@/lib/theme";
import { AI_KIND_LABEL, restingReason, usageLevel, type UsageLevel } from "../_lib/aiUsage";
import { usePanelData } from "../_lib/usePanelData";
import PanelHeader from "./PanelHeader";

// The chart library loads only when the chart is shown, so the rest of the page appears sooner.
const TimeSeriesChart = dynamic(() => import("@/components/charts/TimeSeriesChart"), {
  loading: () => <p className="font-mono text-xs text-gray-500">loading chart…</p>,
});

const SERIES = [
  { key: "answered", label: "answered", color: colors.chart.teal },
  { key: "quotaHits", label: "quota used up", color: colors.chart.purple },
];

const BAR: Record<UsageLevel, string> = {
  ok: "bg-accent",
  warn: "bg-yellow-400",
  full: "bg-red-500",
};

const TEXT: Record<UsageLevel, string> = {
  ok: "text-white",
  warn: "text-yellow-300",
  full: "text-red-400",
};

/**
 * How much of Gemini's free quota the site used today. Gemini doesn't say what's left, so the
 * API counts its own calls: visitor questions against Ai:DailyQuestionLimit, every kind of call,
 * when the quota day resets (midnight Pacific), and the last 30 days of questions.
 */
export default function AiUsagePanel({ token }: { token: string }) {
  // Always "configured": the counts are the API's own.
  const load = useCallback(
    async (): Promise<PanelAnswer<AiUsageSummary>> => ({
      configured: true,
      summary: await getAiUsage(token),
    }),
    [token]
  );
  const { data, error, loading, refresh } = usePanelData<AiUsageSummary>(load);

  return (
    <div>
      <PanelHeader title="AI usage today" loading={loading} onRefresh={refresh}>
        Counted by the API itself (Gemini doesn&apos;t report what&apos;s left). The day is
        Gemini&apos;s quota day: it resets at midnight Pacific time.
      </PanelHeader>

      {error && (
        <p role="alert" className="mt-3 font-mono text-sm text-red-400">
          {error}
        </p>
      )}
      {loading && !data && !error && (
        <p className="mt-3 font-mono text-sm text-gray-500">loading…</p>
      )}

      {data && <UsageBody data={data} />}
    </div>
  );
}

function UsageBody({ data }: { data: AiUsageSummary }) {
  const { status } = data;
  const level = usageLevel(status);
  const percent = status.limit ? Math.round((status.questions / status.limit) * 100) : null;
  // "resets in …" counts down while the tab is open.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const left = new Date(status.resetsAt).getTime() - now;

  return (
    <div className="mt-3 space-y-6">
      <div className="rounded border border-border bg-panel/40 px-4 py-3">
        <p className="font-mono text-sm text-gray-300">
          <span className={`font-display text-2xl font-bold ${TEXT[level]}`}>
            {status.questions.toLocaleString("en")}
            {status.limit && ` / ${status.limit.toLocaleString("en")}`}
          </span>{" "}
          visitor questions today
          {percent !== null && <span className="text-gray-500"> ({percent} %)</span>}
        </p>

        {status.limit ? (
          <div
            role="progressbar"
            aria-label="Visitor questions against the daily limit"
            aria-valuemin={0}
            aria-valuemax={status.limit}
            aria-valuenow={Math.min(status.questions, status.limit)}
            className="mt-2 h-2 overflow-hidden rounded bg-white/10"
          >
            <div
              className={`h-full ${BAR[level]}`}
              style={{ width: `${Math.min(100, percent ?? 0)}%` }}
            />
          </div>
        ) : (
          <p className="mt-1 font-mono text-xs text-gray-500">
            No daily limit set: add Ai:DailyQuestionLimit (a little under the model&apos;s free
            requests per day in Google AI Studio → Usage).
          </p>
        )}

        <p className="mt-3 font-mono text-xs">
          {status.available ? (
            <span className="text-accent">✓ answering</span>
          ) : (
            <span className="text-red-400">
              ✗ resting: {restingReason(status.reason)}. Visitors see &quot;resting until …&quot;.
            </span>
          )}
          <span className="text-gray-400">
            {" "}
            · resets in {formatTimeLeft(left)} ({formatDateTime(status.resetsAt)})
          </span>
        </p>
      </div>

      <div className="overflow-x-auto rounded border border-border">
        <table className="w-full font-mono text-xs">
          <caption className="px-4 pt-3 text-left font-display text-base font-semibold text-ink">
            Today&apos;s Gemini calls by kind
          </caption>
          <thead className="text-gray-500">
            <tr>
              <th scope="col" className="px-4 py-2 text-left font-normal">
                kind
              </th>
              {["calls", "answered", "quota used up", "busy", "failed"].map((h) => (
                <th key={h} scope="col" className="px-3 py-2 text-right font-normal">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.kinds.map((k) => {
              const failed = k.calls - k.answered - k.quotaHits - k.busy;
              return (
                <tr key={k.kind} className="border-t border-border text-gray-300">
                  <th scope="row" className="px-4 py-2 text-left font-normal text-gray-100">
                    {AI_KIND_LABEL[k.kind] ?? k.kind}
                  </th>
                  <td className="px-3 py-2 text-right tabular-nums">{k.calls}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{k.answered}</td>
                  <td
                    className={`px-3 py-2 text-right tabular-nums ${k.quotaHits ? "text-red-400" : ""}`}
                  >
                    {k.quotaHits}
                  </td>
                  <td
                    className={`px-3 py-2 text-right tabular-nums ${k.busy ? "text-yellow-300" : ""}`}
                  >
                    {k.busy}
                  </td>
                  <td
                    className={`px-3 py-2 text-right tabular-nums ${failed ? "text-red-400" : ""}`}
                  >
                    {failed}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="rounded border border-border bg-panel/40 p-4">
        <TimeSeriesChart
          title="Visitor questions, last 30 days"
          data={data.days.map((d) => ({
            date: d.day,
            answered: d.answered,
            quotaHits: d.quotaHits,
          }))}
          series={SERIES}
        />
      </div>
    </div>
  );
}
