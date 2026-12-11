// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import { getTranslations } from "next-intl/server";
import { hasCaseStudy, hasLinks } from "@/lib/site";
import type { Project } from "@/lib/types";
import HighlightList from "./HighlightList";
import ProjectLinks from "./ProjectLinks";
import { SectionHeading } from "./HowItWorksParts";

const bodyClass = "mt-1.5 whitespace-pre-line text-sm leading-relaxed text-gray-300";

/**
 * "Overview" on a project's page: the longer description, my role and the highlights (unless
 * the Case study tells them as steps) and what it's built with. Its links float at the side on
 * wide screens (ProjectLinksDock) and sit in a card at the top of this section otherwise. Each part only when filled in;
 * nothing at all when none is. `project` is already localized.
 */
export default async function ProjectOverview({ project }: { project: Project }) {
  const t = await getTranslations("projects");
  const description = project.description?.trim();
  // With a case study, role and highlights are steps in it, so they aren't shown twice.
  const role = hasCaseStudy(project) ? null : project.myRole?.trim();
  const highlights = hasCaseStudy(project) ? [] : project.highlights;
  const tech = project.tech;
  const links = hasLinks(project);
  const hasMain = !!description || !!role || highlights.length > 0 || tech.length > 0;
  if (!hasMain && !links) return null;

  // A fixed id: the section appears once per page.
  const headingId = "overview";
  return (
    <section aria-labelledby={headingId} className="mt-12">
      <SectionHeading id={headingId}>{t("overview")}</SectionHeading>
      {/* On wide screens the links float at the side of the page (ProjectLinksDock); with no
          room for that, they're a card here, above the story. */}
      {links && (
        <div className="mt-6 rounded-xl border border-border bg-panel/40 p-5 min-[1320px]:hidden">
          <h3 className="type-label">{t("links")}</h3>
          <div className="mt-2.5">
            <ProjectLinks project={project} columns />
          </div>
        </div>
      )}
      {hasMain && (
        <div className="mt-6 space-y-6 rounded-xl border border-border bg-panel/40 p-6">
          {description && (
            <p dir="auto" className="whitespace-pre-line leading-relaxed text-gray-300">
              {description}
            </p>
          )}
          {role && (
            <div>
              <h3 className="type-label">{t("myRole")}</h3>
              <p dir="auto" className={bodyClass}>
                {role}
              </p>
            </div>
          )}
          {highlights.length > 0 && (
            <div>
              <h3 className="type-label">{t("highlights")}</h3>
              <HighlightList items={highlights} />
            </div>
          )}
          {tech.length > 0 && (
            <div>
              <h3 className="type-label">{t("builtWith")}</h3>
              <ul className="mt-2.5 flex flex-wrap gap-2">
                {tech.map((item) => (
                  <li key={item} className="type-chip">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
