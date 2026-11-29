// Copyright (c) 2026 Zainab Alawi. All rights reserved.

"use client";

import { useReducedMotion } from "framer-motion";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatDateTime, formatDuration } from "@/lib/format";
import { colors } from "@/lib/theme";
import { AXIS_TICK, GRID_STROKE, TooltipBox } from "./chartParts";

export type RunBar = {
  id: number;
  title: string;
  startedAt: string;
  /** Minutes the run took. */
  minutes: number;
  failed: boolean;
};

/**
 * One bar per run, oldest on the left: its height is how long the run took, and a failed run is
 * red. Hover a bar for the commit, time, duration and result; the legend names both colours.
 */
export default function RunsChart({ runs, height = 180 }: { runs: RunBar[]; height?: number }) {
  const reduceMotion = useReducedMotion();
  const failures = runs.filter((r) => r.failed).length;
  return (
    <div>
      <div className="flex flex-wrap gap-4 font-mono text-xs text-gray-400">
        <span className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 rounded-sm"
            style={{ background: colors.chart.teal }}
          />
          ✓ passed
        </span>
        <span className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 rounded-sm"
            style={{ background: colors.chart.failed }}
          />
          ✗ failed
        </span>
      </div>
      <div
        className="mt-2"
        style={{ height }}
        role="img"
        aria-label={`Last ${runs.length} CI runs: ${failures} failed. Durations are in the runs list below.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={runs}
            margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            barCategoryGap={2}
          >
            <CartesianGrid vertical={false} stroke={GRID_STROKE} strokeWidth={1} />
            <XAxis dataKey="id" tick={false} tickLine={false} axisLine={{ stroke: GRID_STROKE }} />
            <YAxis
              width={36}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
              tickFormatter={(m: number) => `${m}m`}
              allowDecimals={false}
            />
            <Tooltip
              cursor={{ fill: colors.ink, fillOpacity: 0.05 }}
              isAnimationActive={false}
              content={({ active, payload }) => {
                const run = payload?.[0]?.payload as RunBar | undefined;
                if (!active || !run) return null;
                return (
                  <TooltipBox
                    heading={run.title}
                    rows={[
                      {
                        key: "result",
                        label: "result",
                        value: run.failed ? "✗ failed" : "✓ passed",
                      },
                      {
                        key: "time",
                        label: "took",
                        value: formatDuration(Math.round(run.minutes * 60)),
                      },
                      { key: "when", label: "started", value: formatDateTime(run.startedAt) },
                    ]}
                  />
                );
              }}
            />
            <Bar
              dataKey="minutes"
              maxBarSize={24}
              radius={[4, 4, 0, 0]}
              isAnimationActive={!reduceMotion}
            >
              {runs.map((r) => (
                <Cell key={r.id} fill={r.failed ? colors.chart.failed : colors.chart.teal} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
