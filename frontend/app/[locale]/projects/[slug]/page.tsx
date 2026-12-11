// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import AuroraBackground from "@/components/layout/AuroraBackground";
import Footer from "@/components/layout/Footer";
import Sidebar from "@/components/layout/Sidebar";
import ChatWidget from "@/components/chat/ChatWidget";
import ProjectGallery from "@/components/sections/ProjectGallery";
import ProjectOverview from "@/components/sections/ProjectOverview";
import ProjectLinksDock from "@/components/sections/ProjectLinksDock";
import CaseStudy from "@/components/sections/CaseStudy";
import DynamicIcon from "@/components/ui/DynamicIcon";
import FadeIn from "@/components/ui/FadeIn";
import { getGuides, getProjects, getSiteSettings } from "@/lib/api/public";
import { localize } from "@/lib/i18n/localize";
import { clip, projectJsonLd, projectPath, projectSubtitle, starterQuestions } from "@/lib/site";
import { localePath } from "@/i18n/routing";
import HowItWorks from "@/components/sections/HowItWorks";
import { hasHowItWorks } from "@/lib/howItWorks";

// One page per project, for links on a CV or LinkedIn and for search engines. Built ahead
// of time for every project in the database (both languages); one added later is built on
// its first visit.
export async function generateStaticParams() {
  return (await getProjects()).map((p) => ({ slug: p.slug }));
}

async function findProject(slug: string, locale: string) {
  return localize((await getProjects()).find((p) => p.slug === slug) ?? null, locale);
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/projects/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  const [project, settings] = await Promise.all([
    findProject(slug, locale),
    getSiteSettings().then((s) => localize(s, locale)),
  ]);
  if (!project) return {};
  const description = clip(project.summary || project.description);
  const url = projectPath(locale, slug);
  return {
    title: project.title, // the layout adds " · <name>"
    description,
    alternates: {
      canonical: url,
      languages: {
        en: projectPath("en", slug),
        ar: projectPath("ar", slug),
        "x-default": projectPath("en", slug),
      },
    },
    openGraph: {
      type: "article",
      title: project.title,
      description,
      url,
      siteName: settings.fullName || undefined,
      locale: locale === "ar" ? "ar_BH" : "en_US",
    },
    twitter: { card: "summary_large_image", title: project.title, description },
  };
}

export default async function ProjectPage({ params }: PageProps<"/[locale]/projects/[slug]">) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("projects");
  const nav = await getTranslations("nav");
  const [projects, settings, guides] = localize(
    await Promise.all([getProjects(), getSiteSettings(), getGuides()]),
    locale
  );
  const index = projects.findIndex((p) => p.slug === slug);
  if (index < 0) notFound();

  const project = projects[index];
  const subtitle = projectSubtitle(project);
  const previous = projects[(index - 1 + projects.length) % projects.length];
  const next = projects[(index + 1) % projects.length];
  const rtl = locale === "ar";
  const firstName = settings.fullName?.trim().split(/\s+/)[0];

  return (
    <>
      {/* md–xl: room for the side menu, as on the home page. */}
      <main className="relative min-h-screen px-6 py-16 md:ps-20 xl:ps-6">
        <AuroraBackground />
        <Sidebar variant="project" />
        {/* The project's links, floating opposite the side menu (wide screens). */}
        <ProjectLinksDock project={project} />
        {/* Structured data for search engines: the project and its breadcrumb trail. */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: projectJsonLd(project, settings, locale, {
              home: nav("home"),
              projects: nav("projects"),
            }),
          }}
        />
        <FadeIn className="mx-auto max-w-3xl">
          <article>
            <Link href={localePath(locale, "/#projects")} className="type-meta hover:text-accent">
              {rtl ? "→" : "←"} {t("allProjects")}
            </Link>

            {/* The opening: what kind of project and when, its name and one sentence about it;
                then the screenshots and the sections (the links are in the Overview). */}
            <header className="mt-8">
              <div className="flex items-center gap-4">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-accent/50 bg-void text-xl text-accent shadow-[0_0_24px_-6px_rgba(0,255,157,0.45)]">
                  <DynamicIcon name={project.icon} />
                </span>
                <div className="min-w-0">
                  {subtitle && <p className="type-label">{subtitle}</p>}
                  <h1 className="type-page-title mt-1 rtl:leading-[1.4]">{project.title}</h1>
                </div>
              </div>
              {/* The one-line summary, set like a comment in code. */}
              {project.summary && (
                <p
                  dir="auto"
                  className="mt-6 max-w-2xl border-s-2 border-accent/60 ps-4 font-mono text-sm leading-relaxed text-gray-300 md:text-[15px]"
                >
                  {project.summary}
                </p>
              )}
            </header>

            <ProjectGallery key={project.slug} project={project} />

            {/* Description, role, highlights and tech. */}
            <ProjectOverview project={project} />

            {/* The story (challenge → what I did → result → lessons), when there is a challenge. */}
            <CaseStudy project={project} />

            {/* "How it works" (architecture and key points), when the admin filled it in. */}
            {project.howItWorks && hasHowItWorks(project.howItWorks) && (
              <HowItWorks how={project.howItWorks} />
            )}

            {projects.length > 1 && (
              <nav
                aria-label={t("moreProjects")}
                className="mt-8 flex items-center justify-between gap-3 font-mono text-xs"
              >
                <Link
                  href={projectPath(locale, previous.slug)}
                  className="rounded border border-border px-3 py-1.5 text-gray-300 hover:bg-white/5"
                >
                  {rtl ? "→" : "←"} {previous.title}
                </Link>
                <Link
                  href={projectPath(locale, next.slug)}
                  className="rounded border border-border px-3 py-1.5 text-gray-300 hover:bg-white/5"
                >
                  {next.title} {rtl ? "←" : "→"}
                </Link>
              </nav>
            )}
          </article>
        </FadeIn>
      </main>
      <Footer name={settings.fullName} />
      {/* Here the corner button asks the AI guide about this project. */}
      <ChatWidget
        ownerName={settings.fullName}
        suggestions={starterQuestions(guides)}
        projectQuestion={
          firstName
            ? t("askQuestion", { title: project.title, name: firstName })
            : t("askQuestionNoName", { title: project.title })
        }
      />
    </>
  );
}
