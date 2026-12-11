// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import type { IconType } from "react-icons";
import {
  FaBriefcase,
  FaClipboardList,
  FaGraduationCap,
  FaInbox,
  FaLayerGroup,
  FaProjectDiagram,
  FaRobot,
  FaTachometerAlt,
  FaUser,
} from "react-icons/fa";

// --- Side menu: one page per group of related content ---
export type AdminPageId =
  | "dashboard"
  | "profile"
  | "experience"
  | "education"
  | "skills"
  | "projects"
  | "chatbot"
  | "inbox"
  | "system-log";

// The first page is where the admin opens.
export const ADMIN_PAGES: { id: AdminPageId; label: string; hint: string; Icon: IconType }[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    hint: "Is everything working right now? Alerts and counts first; the AI guide, visitors, live checks and GitHub each have a tab.",
    Icon: FaTachometerAlt,
  },
  {
    id: "profile",
    label: "Profile & CV",
    hint: "Hero, About and Contact content, CV link and photo. Also used as AI context.",
    Icon: FaUser,
  },
  {
    id: "experience",
    label: "Experience",
    hint: "Jobs and internships shown in the Experience section.",
    Icon: FaBriefcase,
  },
  {
    id: "education",
    label: "Education & Certs",
    hint: "Degrees and awards, plus certificates with their verify links.",
    Icon: FaGraduationCap,
  },
  {
    id: "skills",
    label: "Skills",
    hint: "Skill categories and the skills inside them.",
    Icon: FaLayerGroup,
  },
  {
    id: "projects",
    label: "Projects",
    hint: "Project cards and their detail popups.",
    Icon: FaProjectDiagram,
  },
  {
    id: "chatbot",
    label: "AI Chatbot",
    hint: "The chatbot's guide answers. Its AI knowledge (status and rebuild) is on the Dashboard's AI guide tab.",
    Icon: FaRobot,
  },

  {
    id: "system-log",
    label: "System log",
    hint: "Problems the API logged (Gemini, Turnstile, crashes) and errors in visitors' browsers (labelled site), one row per problem with how often it happened.",
    Icon: FaClipboardList,
  },
  { id: "inbox", label: "Inbox", hint: "Messages sent through the contact form.", Icon: FaInbox },
];

// --- Tabs inside the Dashboard; each loads its data only when opened ---
export type DashboardTabId = "overview" | "ai" | "visitors" | "health" | "github";

export const DASHBOARD_TABS: { id: DashboardTabId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "ai", label: "AI guide" },
  { id: "visitors", label: "Visitors" },
  { id: "health", label: "Health" },
  { id: "github", label: "GitHub" },
];

/** Where the admin is: a page, and for the Dashboard also its tab. */
export type AdminLocation = { page: AdminPageId; tab: DashboardTabId };

const isAdminPage = (v: string): v is AdminPageId => ADMIN_PAGES.some((p) => p.id === v);
const isDashboardTab = (v: string): v is DashboardTabId => DASHBOARD_TABS.some((t) => t.id === v);

/** "#dashboard/health" → Dashboard, Health tab. Unknown parts fall back to the first page or tab. */
export function parseAdminHash(hash: string): AdminLocation {
  const [page = "", tab = ""] = hash.replace(/^#/, "").split("/");
  return {
    page: isAdminPage(page) ? page : ADMIN_PAGES[0].id,
    tab: isDashboardTab(tab) ? tab : DASHBOARD_TABS[0].id,
  };
}

/** The hash for a location: "#dashboard/health", or just "#skills" for other pages. */
export const adminHash = ({ page, tab }: AdminLocation) =>
  page === "dashboard" ? `#${page}/${tab}` : `#${page}`;
