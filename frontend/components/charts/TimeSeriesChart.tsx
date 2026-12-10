// Copyright (c) 2026 Zainab Alawi. All rights reserved.

"use client";

import { useReducedMotion } from "framer-motion";
import { useId, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
  type TooltipValueType,
} from "recharts";
import { formatDate } from "@/lib/format";
import { colors } from "@/lib/theme";
import { AXIS_TICK, GRID_STROKE, TooltipBox } from "./chartParts";

export type Series = {
  /** The field in each data point. */
  key: string;
  label: string;
  /** From colors.chart, in its fixed order. */
  color: string;
};

/** One point per day: "date" is an ISO date (2026-11-29), the rest are the series' values. */
export type TimePoint = { date: string } & Record<string, number | string>;

const dayMonth = (iso: string) => formatDate(iso).slice(0, 5); // "29/11"

/**
 * Values over time in the site's terminal look: 2px lines on hairline gridlines, a crosshair
 * with a terminal-style tooltip, each series' latest value at its line end, and a legend whose
 * keys turn a series off and on. A table view holds every value, and animation follows the
 * visitor's reduced-motion setting.
 */
export default function TimeSeriesChart({
  title,
  data,
  series,
  height = 260,
}: {
  title: string;
  data: TimePoint[];
  series: Series[];
  height?: number;
}) {
  const reduceMotion = useReducedMotion();
  const [hidden, setHidden] = useState<string[]>([]);
  const [asTable, setAsTable] = useState(false);
  const tableId = useId();
  const visible = series.filter((s) => !hidden.includes(s.key));
  const last = data.at(-1);

  // Never hide the last visible series: an empty chart says nothing.
  const toggle = (key: string) =>
    setHidden((h) =>
      h.includes(key) ? h.filter((k) => k !== key) : visible.length > 1 ? [...h, key] : h
    );

  return (
    <figure className="rounded border border-border bg-panel/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <figcaption className="font-display text-base font-semibold text-ink">{title}</figcaption>
        <div className="flex flex-wrap items-center gap-2">
          {series.map((s) => {
            const on = !hidden.includes(s.key);
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => toggle(s.key)}
                aria-pressed={on}
                title={on ? `Hide ${s.label}` : `Show ${s.label}`}
                className={`flex items-center gap-2 rounded border px-2 py-1 font-mono text-xs transition-colors ${
                  on
                    ? "border-border text-gray-300 hover:bg-white/5"
                    : "border-border/50 text-gray-500 line-through"
                }`}
              >
                <span
                  aria-hidden="true"
                  className="h-0.5 w-4 rounded-full"
                  style={{ backgroundColor: on ? s.color : colors.border }}
                />
                {s.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setAsTable((t) => !t)}
            aria-expanded={asTable}
            aria-controls={tableId}
            className="rounded border border-border px-2 py-1 font-mono text-xs text-gray-400 hover:bg-white/5"
          >
            {asTable ? "chart" : "table"}
          </button>
        </div>
      </div>

      {asTable ? (
        <div id={tableId} className="mt-3 max-h-72 overflow-auto">
          <table className="w-full font-mono text-xs text-gray-300">
            <thead className="sticky top-0 bg-panel text-gray-500">
              <tr>
                <th className="py-1 text-left font-normal">date</th>
                {series.map((s) => (
                  <th key={s.key} className="py-1 text-right font-normal">
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {data.map((p) => (
                <tr key={p.date} className="border-t border-border/60">
                  <td className="py-1">{formatDate(p.date)}</td>
                  {series.map((s) => (
                    <td key={s.key} className="py-1 text-right">
                      {Number(p[s.key]).toLocaleString("en")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          className="mt-3"
          style={{ height }}
          role="img"
          aria-label={`${title}: ${series
            .map((s) => `${s.label} ${last ? Number(last[s.key]).toLocaleString("en") : 0}`)
            .join(
              ", "
            )} on ${last ? formatDate(last.date) : "the last day"}. Use "table" for every value.`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 44, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke={GRID_STROKE} strokeWidth={1} />
              <XAxis
                dataKey="date"
                tickFormatter={dayMonth}
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={false}
                minTickGap={24}
              />
              <YAxis
                allowDecimals={false}
                width={36}
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                content={(props) => <TerminalTooltip {...props} series={visible} />}
                cursor={{ stroke: colors.ink, strokeOpacity: 0.25, strokeWidth: 1 }}
                isAnimationActive={false}
              />
              {visible.map((s) => (
                <Line
                  key={s.key}
                  dataKey={s.key}
                  name={s.label}
                  type="monotone"
                  stroke={s.color}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  dot={false}
                  // The hovered point: 8px, ringed in the panel colour so it reads over the other line.
                  activeDot={{ r: 4, fill: s.color, stroke: colors.panel, strokeWidth: 2 }}
                  isAnimationActive={!reduceMotion}
                  label={(props: {
                    index?: number;
                    x?: number | string;
                    y?: number | string;
                    value?: unknown;
                  }) =>
                    props.index === data.length - 1 ? (
                      <text
                        x={Number(props.x) + 8}
                        y={Number(props.y)}
                        dy={4}
                        fill={colors.ink}
                        fontSize={11}
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {Number(props.value).toLocaleString("en")}
                      </text>
                    ) : (
                      <g />
                    )
                  }
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </figure>
  );
}

/** "$ 29/11/2026" then one row per series: its line key, name and value (text stays in text colours). */
function TerminalTooltip({
  active,
  payload,
  label,
  series,
}: TooltipContentProps<TooltipValueType, string | number> & { series: Series[] }) {
  if (!active || !payload?.length) return null;
  return (
    <TooltipBox
      heading={formatDate(String(label))}
      rows={series.map((s) => {
        const value = payload.find((p) => p.dataKey === s.key)?.value;
        return {
          key: s.key,
          label: s.label,
          color: s.color,
          value: value === undefined ? "–" : Number(value).toLocaleString("en"),
        };
      })}
    />
  );
}
