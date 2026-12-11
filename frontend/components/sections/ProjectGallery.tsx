// Copyright (c) 2026 Zainab Alawi. All rights reserved.

"use client";

import { useEffect, useEffectEvent, useState } from "react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import Lightbox from "@/components/ui/Lightbox";
import type { Project } from "@/lib/types";
import { isMediaUrl } from "@/lib/media";

/**
 * A project's screenshots: ‹ › buttons, dots, ←/→ keys and a zoomed view. Nothing at all when
 * the project has none. Give it `key={project.slug}` so another project starts at the first.
 */
export default function ProjectGallery({ project }: { project: Project }) {
  const t = useTranslations("projects");
  const [slideIndex, setSlideIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  // In Arabic the page runs right to left, so "previous" is on the right: the arrow keys
  // follow the screen, not the reading order.
  const rtl = useLocale() === "ar";
  const shots = project.screenshots;

  const stepSlide = (dir: -1 | 1) =>
    shots.length > 1 && setSlideIndex((i) => (i + dir + shots.length) % shots.length);

  // ←/→ flip screenshots (not while typing, and not under another dialog such as the demo
  // note or the AI guide; the zoomed view is ours, so there they still work).
  const onArrow = useEffectEvent((e: KeyboardEvent) => {
    if (!zoomed && document.querySelector('[aria-modal="true"]')) return;
    const el = e.target as HTMLElement | null;
    if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    stepSlide((e.key === "ArrowLeft") !== rtl ? -1 : 1);
    // An arrow key counts as keyboard use, so the browser would draw the focus ring on
    // whatever was last clicked (a dot, ✕, the picture). Inside a dialog, hand focus to it.
    const dialog = el?.closest<HTMLElement>('[role="dialog"]');
    if (dialog && dialog !== el) dialog.focus();
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onArrow(e);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  if (shots.length === 0) return null;

  return (
    <div className="mt-10">
      <div>
        <div className="relative">
          {/* All screenshots load at once and sit on top of each other; switching only
              changes which one is visible, so it's instant. */}
          <button
            type="button"
            onClick={() => setZoomed(true)}
            aria-label={t("enlarge", { n: slideIndex + 1, total: shots.length })}
            className="relative block aspect-[16/10] w-full cursor-zoom-in overflow-hidden rounded-lg border border-border bg-void"
          >
            {shots.map((src, i) => (
              <Image
                key={`${src}-${i}`}
                src={src}
                alt={i === slideIndex ? t("screenshotAlt", { title: project.title, n: i + 1 }) : ""}
                aria-hidden={i !== slideIndex}
                fill
                loading="eager"
                sizes="(max-width: 768px) 100vw, 720px"
                unoptimized={!isMediaUrl(src)}
                className={`object-contain ${i === slideIndex ? "opacity-100" : "opacity-0"}`}
              />
            ))}
          </button>
          {shots.length > 1 && (
            <>
              <button
                type="button"
                aria-label={t("previousShot")}
                onClick={() => stepSlide(-1)}
                className="absolute start-2 top-1/2 -translate-y-1/2 rounded-full border border-border bg-void/80 px-2.5 py-1 text-gray-200 hover:border-accent hover:text-accent"
              >
                {rtl ? "›" : "‹"}
              </button>
              <button
                type="button"
                aria-label={t("nextShot")}
                onClick={() => stepSlide(1)}
                className="absolute end-2 top-1/2 -translate-y-1/2 rounded-full border border-border bg-void/80 px-2.5 py-1 text-gray-200 hover:border-accent hover:text-accent"
              >
                {rtl ? "‹" : "›"}
              </button>
            </>
          )}
        </div>
        {shots.length > 1 && (
          <div className="mt-2 flex items-center justify-center gap-3">
            <div className="flex gap-1.5">
              {shots.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={t("goToShot", { n: i + 1 })}
                  aria-current={i === slideIndex}
                  onClick={() => setSlideIndex(i)}
                  className={`h-1.5 w-1.5 rounded-full ${i === slideIndex ? "bg-accent" : "bg-gray-600"}`}
                />
              ))}
            </div>
            <span className="font-mono text-[11px] text-gray-400">
              {slideIndex + 1}/{shots.length}
              <span className="hidden sm:inline">{t("keysHint")}</span>
            </span>
          </div>
        )}
      </div>

      <Lightbox
        images={shots}
        index={zoomed ? slideIndex : null}
        alt={(i) => t("screenshotAlt", { title: project.title, n: i + 1 })}
        onIndex={setSlideIndex}
        onClose={() => setZoomed(false)}
      />
    </div>
  );
}
