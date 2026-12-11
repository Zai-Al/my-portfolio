// Copyright (c) 2026 Zainab Alawi. All rights reserved.

"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { IconType } from "react-icons";
import { FaGithub, FaGlobe, FaPlay } from "react-icons/fa";
import Modal from "@/components/ui/Modal";
import type { Project } from "@/lib/types";
import { track } from "@/lib/analytics";

/** One link: a row in the side panel. The icon carries the link's colour. */
const LINK_ROW =
  "group flex w-full items-center gap-3 rounded-lg border border-border bg-void/40 px-3 py-2.5 text-start font-mono text-sm text-gray-200 transition duration-200 hover:border-accent/50 hover:bg-accent/5 hover:text-accent motion-safe:hover:translate-x-0.5 rtl:motion-safe:hover:-translate-x-0.5";

const BLUE = "text-aurora-blue";
const GREEN = "text-accent";

/** A project's Website / Demo / Repo links, one row each (so any number looks tidy); nothing without any. */
export default function ProjectLinks({
  project,
  columns = false,
}: {
  project: Project;
  /** Side by side where there's room (the card in the Overview), instead of one under another. */
  columns?: boolean;
}) {
  const t = useTranslations("projects");
  const [demoNoticeOpen, setDemoNoticeOpen] = useState(false);

  // The buttons in the order they're shown; a demo without a link shows a note instead.
  const links: {
    kind: "website" | "demo" | "repo";
    label: string;
    Icon: IconType;
    href: string | null;
    colour: string;
  }[] = [];
  if (project.showWebsite && project.websiteUrl)
    links.push({
      kind: "website",
      label: t("visitWebsite"),
      Icon: FaGlobe,
      href: project.websiteUrl,
      colour: BLUE,
    });
  if (project.showDemo)
    links.push({
      kind: "demo",
      label: t("viewDemo"),
      Icon: FaPlay,
      href: project.demoUrl,
      colour: GREEN,
    });
  if (project.showRepo && project.repoUrl)
    links.push({
      kind: "repo",
      label: t("viewRepo"),
      Icon: FaGithub,
      href: project.repoUrl,
      colour: GREEN,
    });

  if (links.length === 0) return null;

  return (
    <>
      {/* They follow the admin's checkboxes; the public API already leaves out a link whose box
          is off (team or client repos), so the checks here are a second guard. */}
      <ul className={columns ? "grid gap-2 sm:grid-cols-2 lg:grid-cols-3" : "space-y-2"}>
        {links.map(({ kind, label, Icon, href, colour }) => {
          const content = (
            <>
              <Icon aria-hidden="true" className={`h-4 w-4 shrink-0 ${colour}`} />
              {label}
            </>
          );
          return (
            <li key={kind}>
              {href ? (
                <a
                  href={href}
                  onClick={() => track("project-link", { slug: project.slug, kind })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={LINK_ROW}
                >
                  {content}
                </a>
              ) : (
                // A demo without a link yet: a note says why.
                <button type="button" onClick={() => setDemoNoticeOpen(true)} className={LINK_ROW}>
                  {content}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <Modal
        open={demoNoticeOpen}
        onClose={() => setDemoNoticeOpen(false)}
        title={t("liveDemo")}
        subtitle={project.title}
      >
        <p className="text-sm text-gray-300">{project.demoNotes ?? t("demoInProgress")}</p>
      </Modal>
    </>
  );
}
