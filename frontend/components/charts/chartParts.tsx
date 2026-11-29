// Copyright (c) 2026 Zainab Alawi. All rights reserved.

// Pieces every chart shares, so they all look and behave the same.

import { colors } from "@/lib/theme";

/** Axis labels: small mono text in a text colour (never a series colour). */
export const AXIS_TICK = { fill: "#9ca3af", fontSize: 11, fontFamily: "JetBrains Mono, monospace" };

/** Hairline, solid, one step off the panel. */
export const GRID_STROKE = colors.border;

/** The terminal-style tooltip box: "$ <heading>" then rows of key · label · value. */
export function TooltipBox({
  heading,
  rows,
}: {
  heading: string;
  rows: { key: string; label: string; value: string; color?: string }[];
}) {
  return (
    <div className="max-w-xs rounded border border-accent/40 bg-void/95 px-3 py-2 font-mono text-xs text-gray-300 shadow-lg">
      <p className="truncate text-accent">$ {heading}</p>
      {rows.map((r) => (
        <p key={r.key} className="mt-1 flex items-center gap-2">
          {r.color && (
            <span
              aria-hidden="true"
              className="h-0.5 w-3 shrink-0 rounded-full"
              style={{ backgroundColor: r.color }}
            />
          )}
          <span className="text-gray-400">{r.label}</span>
          <span className="ms-auto ps-4 tabular-nums text-ink">{r.value}</span>
        </p>
      ))}
    </div>
  );
}
