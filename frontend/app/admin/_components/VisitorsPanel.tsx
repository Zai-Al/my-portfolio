// Copyright (c) 2026 Zainab Alawi. All rights reserved.

"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import {
  getVisitorSummary,
  VISITOR_RANGES,
  type NamedCount,
  type VisitorRange,
  type VisitorSummary,
} from "@/lib/api/admin";
import { formatDate, formatDateTime } from "@/lib/format";
import { colors } from "@/lib/theme";
import { usePanelData } from "../_lib/usePanelData";
import PanelHeader from "./PanelHeader";
import StatTile from "./StatTile";

// The chart library loads only when the chart is shown, so the rest of the page appears sooner.
const TimeSeriesChart = dynamic(() => import("@/components/charts/TimeSeriesChart"), {
  loading: () => <p className="font-mono text-xs text-gray-500">loading chart…</p>,
});

const SERIES = [
  { key: "visitors", label: "visitors", color: colors.chart.teal },
  { key: "events", label: "events", color: colors.chart.purple },
];

const linkClass = "text-accent hover:underline";

/** "▲ 3 vs the 7 days before" (arrow and words, never colour alone). */
function Change({ now, before, days }: { now: number; before: number; days: number }) {
  const diff = now - before;
  const mark = diff > 0 ? "▲" : diff < 0 ? "▼" : "=";
  return (
    <span className="text-gray-400">
      {mark} {Math.abs(diff).toLocaleString("en")} vs the {days} days before (
      {before.toLocaleString("en")})
    </span>
  );
}

/** A short ranked list with a faint bar behind each row, sized against the first. */
function CountList({
  title,
  items,
  empty,
  detail,
}: {
  title: string;
  items: NamedCount[];
  empty: string;
  /** Extra text under a row (e.g. an event's most used details). */
  detail?: (item: NamedCount) => string | null;
}) {
  const top = Math.max(1, ...items.map((i) => i.count));
  return (
    <div className="rounded border border-border bg-panel/40 p-4">
      <h3 className="font-display text-base font-semibold">{title}</h3>
      <ul className="mt-2 space-y-1 font-mono text-xs">
        {items.map((item) => {
          const more = detail?.(item);
          return (
            <li key={item.name} className="relative overflow-hidden rounded px-2 py-1">
              <span
                aria-hidden="true"
                className="absolute inset-y-0 start-0 bg-accent/10"
                style={{ width: `${(item.count / top) * 100}%` }}
              />
              <span className="relative flex justify-between gap-3">
                <span className="truncate text-gray-200" title={item.name}>
                  {item.name}
                </span>
                <span className="tabular-nums text-ink">{item.count.toLocaleString("en")}</span>
              </span>
              {more && <span className="relative block truncate text-gray-500">{more}</span>}
            </li>
          );
        })}
        {items.length === 0 && <li className="text-gray-500">{empty}</li>}
      </ul>
    </div>
  );
}

/**
 * Who visits the site and what they do, read from GoatCounter (admin only, read only): visitors
 * and events against the period before, a chart per day, top pages, referrers, countries and the
 * custom events (terminal commands, AI guide, projects, CV, language). Counts are visitors.
 */
export default function VisitorsPanel({ token }: { token: string }) {
  const [days, setDays] = useState<VisitorRange>(30);
  const load = useCallback(
    (fresh: boolean) => getVisitorSummary(token, days, fresh),
    [token, days]
  );
  const { data, notSetUp, error, loading, refresh } = usePanelData<VisitorSummary>(load);
  // While a new range loads, the last numbers stay on screen; this says which range they are.
  const shown = data && data.days === days ? data : null;

  const range = (
    <div role="group" aria-label="Date range" className="flex gap-1">
      {VISITOR_RANGES.map((d) => (
        <button
          key={d}
          type="button"
          onClick={() => setDays(d)}
          aria-pressed={d === days}
          className={`rounded border px-2 py-1 font-mono text-xs ${
            d === days
              ? "border-accent text-accent"
              : "border-border text-gray-300 hover:bg-white/5"
          }`}
        >
          {d}d
        </button>
      ))}
    </div>
  );

  return (
    <div>
      <PanelHeader title="Visitors" loading={loading} onRefresh={refresh} controls={range}>
        Read from GoatCounter (refreshes at most every 5 minutes). Counts are visitors, not page
        views; only the live site counts.
        {data && (
          <>
            {" "}
            <a href={data.dashboardUrl} target="_blank" rel="noreferrer" className={linkClass}>
              open GoatCounter ↗
            </a>
          </>
        )}
      </PanelHeader>

      {error && (
        <p role="alert" className="mt-3 font-mono text-sm text-red-400">
          {error}
        </p>
      )}
      {loading && !shown && !error && !notSetUp && (
        <p className="mt-3 font-mono text-sm text-gray-500">loading from GoatCounter…</p>
      )}
      {notSetUp && (
        <p className="mt-3 font-mono text-sm text-gray-400">
          Not set up: the API needs GoatCounter:Code and GoatCounter:ApiKey.
        </p>
      )}

      {shown && (
        <div className="mt-3 space-y-6">
          <div className="grid gap-3 sm:grid-cols-2">
            <StatTile
              label={`visitors, last ${shown.days} days`}
              value={shown.visitors}
              note={
                <Change now={shown.visitors} before={shown.previousVisitors} days={shown.days} />
              }
            />
            <StatTile
              label={`events, last ${shown.days} days`}
              value={shown.events}
              note={<Change now={shown.events} before={shown.previousEvents} days={shown.days} />}
            />
          </div>

          {shown.visitors + shown.events === 0 ? (
            <p className="font-mono text-sm text-gray-500">
              No visits counted from {formatDate(shown.from)} to {formatDate(shown.to)} yet.
            </p>
          ) : (
            <>
              <TimeSeriesChart
                title="Per day"
                data={shown.daily.map((d) => ({ ...d }))}
                series={SERIES}
              />
              <div className="grid gap-3 lg:grid-cols-2">
                <CountList title="Top pages" items={shown.pages} empty="no page views" />
                <CountList
                  title="Events"
                  items={shown.eventCounts}
                  empty="no events"
                  detail={(item) => {
                    const event = shown.eventCounts.find((e) => e.name === item.name);
                    return event?.details.length
                      ? event.details.map((d) => `${d.name} ${d.count}`).join(" · ")
                      : null;
                  }}
                />
                <CountList title="Referrers" items={shown.referrers} empty="no referrers" />
                <CountList title="Countries" items={shown.countries} empty="no countries" />
              </div>
            </>
          )}

          <p className="font-mono text-xs text-gray-500">
            checked {formatDateTime(shown.fetchedAt)}
            {shown.partial &&
              " · more pages and events than one answer holds: lists may be incomplete"}
          </p>
        </div>
      )}
    </div>
  );
}
