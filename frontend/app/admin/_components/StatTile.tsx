// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import type { ReactNode } from "react";

/** One number with a label (and an optional note under it); opens the page it's about when given one. */
export default function StatTile({
  label,
  value,
  note,
  onOpen,
}: {
  label: string;
  value: number;
  note?: ReactNode;
  onOpen?: () => void;
}) {
  const body = (
    <>
      <span className="block font-display text-2xl font-bold text-white">
        {value.toLocaleString("en")}
      </span>
      <span className="block font-mono text-xs text-gray-400">{label}</span>
      {note && <span className="mt-1 block font-mono text-xs">{note}</span>}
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
