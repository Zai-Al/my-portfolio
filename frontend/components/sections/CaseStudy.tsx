// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { hasCaseStudy } from "@/lib/site";
import type { Project } from "@/lib/types";
import Reveal from "@/components/ui/Reveal";
import HighlightList from "./HighlightList";
import { SectionHeading } from "./HowItWorksParts";

const bodyClass = "mt-1.5 whitespace-pre-line text-sm leading-relaxed text-gray-300";

/**
 * A project's story as numbered steps: the challenge, what I did, the result, what I learned.
 * Only when "The challenge" is filled in (nothing at all otherwise); each other step only when
 * its field is. `project` is already localized.
 */
export default async function CaseStudy({ project }: { project: Project }) {
  if (!hasCaseStudy(project)) return null;
  const t = await getTranslations("projects");
  const text = (value: string | null) =>
    value?.trim() ? (
      // dir="auto": an English sentence on the Arabic page keeps its full stop at the end.
      <p dir="auto" className={bodyClass}>
        {value}
      </p>
    ) : null;

  const steps: { label: string; body: ReactNode }[] = [
    { label: t("challenge"), body: text(project.challenge) },
    { label: t("whatIDid"), body: text(project.myRole) },
    {
      label: t("result"),
      body: project.highlights.length > 0 ? <HighlightList items={project.highlights} /> : null,
    },
    { label: t("learned"), body: text(project.learned) },
  ].filter((step) => step.body);

  // A fixed id: the section appears once per page.
  const headingId = "case-study";
  return (
    <section aria-labelledby={headingId} className="mt-12">
      <SectionHeading id={headingId}>{t("caseStudy")}</SectionHeading>
      <ol className="mt-6 rounded-xl border border-border bg-panel/40 p-6">
        {steps.map((step, i) => (
          <li key={step.label} className="relative pb-8 last:pb-0">
            {/* The line down to the next step. */}
            {i < steps.length - 1 && (
              <span
                aria-hidden="true"
                className="absolute bottom-0 start-4 top-9 w-px -translate-x-1/2 bg-accent/30 rtl:translate-x-1/2"
              />
            )}
            <Reveal delay={i * 0.1} className="group flex gap-4">
              <span
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-accent/60 bg-void font-mono text-xs text-accent transition-colors duration-300 group-hover:border-accent group-hover:bg-accent/15 group-hover:shadow-[0_0_12px_rgba(0,255,157,0.35)]"
              >
                {String(i + 1).padStart(2, "0")}
              </span>
              <div className="min-w-0 flex-1 pt-1">
                <h3 className="type-card-title text-ink transition-colors group-hover:text-accent">
                  {step.label}
                </h3>
                {step.body}
              </div>
            </Reveal>
          </li>
        ))}
      </ol>
    </section>
  );
}
