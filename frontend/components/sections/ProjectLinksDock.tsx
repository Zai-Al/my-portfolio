// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import { getTranslations } from "next-intl/server";
import { hasLinks } from "@/lib/site";
import type { Project } from "@/lib/types";
import { FLOATING_WIDTH } from "@/components/ui/cardStyles";
import ProjectLinks from "./ProjectLinks";

/**
 * A project's links, floating at the side of its page (opposite the side menu, at the same
 * height) so they stay in reach while reading. Only on screens wide enough to keep it
 * clear of the content; narrower ones get the card in the Overview. Nothing without links.
 */
export default async function ProjectLinksDock({ project }: { project: Project }) {
  if (!hasLinks(project)) return null;
  const t = await getTranslations("projects");
  return (
    <aside
      aria-labelledby="project-links-dock"
      className={`fixed end-6 top-1/2 z-40 hidden -translate-y-1/2 rounded-xl border border-border bg-panel/80 p-4 shadow-[0_8px_30px_-12px_rgba(0,0,0,0.6)] backdrop-blur min-[1320px]:block ${FLOATING_WIDTH}`}
    >
      <h2 id="project-links-dock" className="type-label">
        {t("links")}
      </h2>
      <div className="mt-2.5">
        <ProjectLinks project={project} />
      </div>
    </aside>
  );
}
