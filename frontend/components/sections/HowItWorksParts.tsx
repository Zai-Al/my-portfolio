// Copyright (c) 2026 Zainab Alawi. All rights reserved.

// The pieces of a "How it works" section: the diagram frame, a layer's box, the arrow between
// layers, a service chip, and a point card. The project page fills them with text; the admin's
// editor fills the same pieces with editable boxes, so it looks exactly like the live page.
// No hooks, so they work in server and client components alike.

import type { ReactNode } from "react";
import { CARD_HOVER } from "@/components/ui/cardStyles";

export function SectionHeading({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h2 id={id} className="type-section-title">
      {children}
    </h2>
  );
}

export const introClass = "mt-2 text-gray-300";

export function DiagramFrame({
  caption,
  describedBy,
  summary,
  children,
}: {
  caption: ReactNode;
  /** Id of the one-line summary for screen readers (the public page). */
  describedBy?: string;
  summary?: string;
  children: ReactNode;
}) {
  return (
    <figure
      aria-describedby={describedBy}
      className="mt-6 rounded-xl border border-border bg-panel/40 p-6"
    >
      <figcaption className="type-label">{caption}</figcaption>
      {describedBy && (
        <p id={describedBy} className="sr-only">
          {summary}
        </p>
      )}
      {children}
    </figure>
  );
}

/** The line and label between two layers (the label says how they talk, e.g. "HTTPS"). */
export function LayerArrow({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-2 ps-6 font-mono text-[11px] text-gray-500">
      <span aria-hidden="true" className="relative h-6 w-px shrink-0 bg-accent/50">
        {/* Data on its way down (only for those who don't ask for reduced motion). */}
        <span className="absolute -start-[2px] top-0 hidden h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_6px_rgba(0,255,157,0.8)] motion-safe:block motion-safe:animate-flow" />
      </span>
      <span aria-hidden="true">↓</span>
      {children}
    </div>
  );
}

export function LayerBox({
  name,
  host,
  children,
}: {
  name: ReactNode;
  host?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className={`group rounded-lg border border-accent/30 bg-void/60 p-4 ${CARD_HOVER}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="min-w-0 flex-1 type-card-title text-ink transition-colors group-hover:text-accent">
          {name}
        </span>
        {host && <span className="font-mono text-xs text-accent">{host}</span>}
      </div>
      {children}
    </div>
  );
}

export const layerRoleClass = "mt-1 text-sm text-gray-300";

export const chipListClass = "mt-3 flex flex-wrap gap-2";

export function ServiceChip({ children }: { children: ReactNode }) {
  return (
    <li className="flex items-center gap-1 rounded border border-border px-2 py-1 font-mono text-[11px] text-gray-400">
      {children}
    </li>
  );
}

export function PointsHeading({ children }: { children: ReactNode }) {
  return <h3 className="mt-8 type-subsection-title">{children}</h3>;
}

export const pointsGridClass = "mt-3 grid gap-3 sm:grid-cols-2";

export function PointCard({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <li className={`flex flex-col rounded-lg border border-border bg-panel/40 p-4 ${CARD_HOVER}`}>
      <div className="type-card-title text-base text-accent">{title}</div>
      {children}
    </li>
  );
}

export const pointTextClass = "mt-1 text-sm leading-relaxed text-gray-300";
