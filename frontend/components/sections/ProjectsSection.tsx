// Copyright (c) 2026 Zainab Alawi. All rights reserved.

"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { useLocale, useTranslations } from "next-intl";
import DynamicIcon from "@/components/ui/DynamicIcon";
import { projectPath, slugFromHash } from "@/lib/site";
import type { Project } from "@/lib/types";
import { cardHover, cardTap, revealContainer, revealItem } from "@/lib/motionVariants";
import { track } from "@/lib/analytics";

/**
 * The project cards. Each card opens the project's own page, where everything about it lives
 * (details, How it works, previous / next), so there is one place to keep up to date.
 */
export default function ProjectsSection({ projects }: { projects: Project[] }) {
  const reduceMotion = useReducedMotion();
  const t = useTranslations("projects");
  const locale = useLocale();
  const router = useRouter();

  // Links saved before the popup was retired ("/#project-<slug>", from a shared URL or an old
  // AI guide answer) still work: they go on to that project's page.
  useEffect(() => {
    const slug = slugFromHash(window.location.hash);
    if (slug && projects.some((p) => p.slug === slug)) router.replace(projectPath(locale, slug));
  }, [projects, locale, router]);

  return (
    <motion.div
      className="grid gap-6 sm:grid-cols-2"
      variants={revealContainer}
      initial={reduceMotion ? "show" : "hidden"}
      whileInView="show"
      viewport={{ once: true, margin: "-60px" }}
    >
      {projects.map((project) => (
        <motion.div
          key={project.id}
          variants={revealItem}
          whileHover={reduceMotion ? undefined : cardHover}
          whileTap={reduceMotion ? undefined : cardTap}
          className="group relative flex flex-col rounded-xl border border-border bg-panel/40 p-6 transition-colors focus-within:border-accent/50 hover:border-accent/50 hover:shadow-[0_12px_30px_-10px_rgba(0,255,157,0.25)]"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-void text-gray-300 transition-colors duration-300 group-hover:border-accent group-hover:text-accent">
              <DynamicIcon name={project.icon} />
            </span>
            <div>
              {/* The title is the card's one link; its ::after stretches over the whole card,
                  so a click anywhere on the card opens the project's page. */}
              <Link
                href={projectPath(locale, project.slug)}
                onClick={() => track("project-open", { slug: project.slug })}
                className="font-display font-semibold outline-none after:absolute after:inset-0 after:rounded-xl group-hover:text-accent focus-visible:after:ring-2 focus-visible:after:ring-accent"
              >
                {project.title}
              </Link>
              {project.context && (
                <p className="font-mono text-xs text-gray-400">{project.context}</p>
              )}
            </div>
          </div>
          <p className="mt-4 flex-1 text-sm text-gray-300">
            {project.summary || project.description}
          </p>
          {project.tech.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {project.tech.slice(0, 5).map((tech) => (
                <span
                  key={tech}
                  className="rounded-full border border-border bg-panel px-3 py-1 font-mono text-xs text-gray-300"
                >
                  {tech}
                </span>
              ))}
            </div>
          )}
          {/* Looks like a button, but the whole card is already the link. */}
          <span
            aria-hidden="true"
            className="mt-4 w-full rounded border border-accent px-5 py-2 text-center font-mono text-sm text-accent transition-colors group-hover:bg-accent/10"
          >
            {t("viewDetails")}
          </span>
        </motion.div>
      ))}
    </motion.div>
  );
}
