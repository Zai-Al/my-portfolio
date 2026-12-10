// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import type { ReactNode } from "react";

/** A Dashboard panel's title, its own controls, a refresh button and one line about its source. */
export default function PanelHeader({
  title,
  loading,
  onRefresh,
  controls,
  children,
}: {
  title: string;
  loading: boolean;
  onRefresh: () => void;
  /** Extra buttons beside "refresh" (e.g. a date range). */
  controls?: ReactNode;
  /** The line under the title: where the numbers come from. */
  children: ReactNode;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-semibold">{title}</h2>
        <div className="flex flex-wrap items-center gap-2">
          {controls}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="rounded border border-border px-2 py-1 font-mono text-xs text-gray-300 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "loading…" : "refresh"}
          </button>
        </div>
      </div>
      <p className="mt-1 text-sm text-gray-400">{children}</p>
    </>
  );
}
