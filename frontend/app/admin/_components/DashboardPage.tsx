// Copyright (c) 2026 Zainab Alawi. All rights reserved.

"use client";

import { useRef, type KeyboardEvent } from "react";
import { DASHBOARD_TABS, type AdminPageId, type DashboardTabId } from "../_lib/adminPages";
import type { DashboardAlert } from "../_lib/dashboardAlerts";
import AiKnowledgePanel from "./AiKnowledgePanel";
import AiUsagePanel from "./AiUsagePanel";
import ApiCheckPanel from "./ApiCheckPanel";
import GitHubPanel from "./GitHubPanel";
import LiveChecks from "./LiveChecks";
import OverviewTab from "./OverviewTab";
import VisitorsPanel from "./VisitorsPanel";

/**
 * Is everything working right now? One tab per question, kept in the URL (#dashboard/health).
 * Only the open tab is rendered, so each tab asks for its data only when it is opened.
 */
export default function DashboardPage({
  token,
  tab,
  alerts,
  onOpen,
  onChecked,
}: {
  token: string;
  tab: DashboardTabId;
  alerts: DashboardAlert[];
  onOpen: (page: AdminPageId, tab?: DashboardTabId) => void;
  /** After live checks ran: the System log may have new rows. */
  onChecked: () => void;
}) {
  const tabRefs = useRef<Partial<Record<DashboardTabId, HTMLButtonElement | null>>>({});

  // Arrow keys move between tabs (WAI-ARIA tabs pattern); Home / End jump to the ends.
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const i = DASHBOARD_TABS.findIndex((t) => t.id === tab);
    const last = DASHBOARD_TABS.length - 1;
    const next =
      e.key === "ArrowRight"
        ? i === last
          ? 0
          : i + 1
        : e.key === "ArrowLeft"
          ? i === 0
            ? last
            : i - 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? last
              : null;
    if (next === null) return;
    e.preventDefault();
    const id = DASHBOARD_TABS[next].id;
    onOpen("dashboard", id);
    tabRefs.current[id]?.focus();
  }

  const failing = alerts.filter((a) => a.tone === "fail").length;

  return (
    <section>
      <div
        role="tablist"
        aria-label="Dashboard"
        onKeyDown={onKeyDown}
        className="-mx-1 flex gap-1 overflow-x-auto border-b border-border px-1"
      >
        {DASHBOARD_TABS.map(({ id, label }) => {
          const active = id === tab;
          return (
            <button
              key={id}
              ref={(el) => {
                tabRefs.current[id] = el;
              }}
              type="button"
              role="tab"
              id={`dashboard-tab-${id}`}
              aria-selected={active}
              aria-controls="dashboard-panel"
              tabIndex={active ? 0 : -1}
              onClick={() => onOpen("dashboard", id)}
              className={`-mb-px flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2 font-mono text-sm transition-colors ${
                active
                  ? "border-accent text-accent"
                  : "border-transparent text-gray-400 hover:text-gray-200"
              }`}
            >
              {label}
              {id === "overview" && failing > 0 && (
                <span
                  className="rounded-full bg-red-500/80 px-1.5 text-xs font-semibold text-white"
                  aria-label={`${failing} alert${failing === 1 ? "" : "s"}`}
                >
                  {failing}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id="dashboard-panel"
        aria-labelledby={`dashboard-tab-${tab}`}
        className="mt-8 space-y-14"
      >
        {tab === "overview" && <OverviewTab token={token} alerts={alerts} onOpen={onOpen} />}
        {tab === "ai" && (
          <>
            <AiUsagePanel token={token} />
            <AiKnowledgePanel token={token} />
          </>
        )}
        {tab === "visitors" && <VisitorsPanel token={token} />}
        {tab === "health" && (
          <>
            <LiveChecks token={token} onChecked={onChecked} />
            <ApiCheckPanel token={token} />
          </>
        )}
        {tab === "github" && <GitHubPanel token={token} />}
      </div>
    </section>
  );
}
