// Copyright (c) 2026 Zainab Alawi. All rights reserved.

// Helpers for a project's "How it works" section (edited in the admin, shown on the project
// page): blank items for the editor, when there's something to show, the diagram as one
// sentence for screen readers, and which nested texts still need an Arabic copy.

import type { HowItWorksLayer, HowItWorksPoint, ProjectHowItWorks } from "./types";

export const emptyLayer = (): HowItWorksLayer => ({
  name: "",
  nameAr: null,
  host: null,
  role: null,
  roleAr: null,
  link: null,
  linkAr: null,
  services: [],
  servicesAr: [],
});

export const emptyPoint = (): HowItWorksPoint => ({
  title: "",
  titleAr: null,
  text: null,
  textAr: null,
});

export const emptyHowItWorks = (): ProjectHowItWorks => ({
  intro: null,
  introAr: null,
  layers: [],
  pointsHeading: null,
  pointsHeadingAr: null,
  points: [],
});

const filled = (value: unknown): value is string | string[] =>
  Array.isArray(value) ? value.length > 0 : typeof value === "string" && value.trim() !== "";

/** The layers and points worth showing: ones with a name or title. */
export function visibleParts(how: ProjectHowItWorks | null | undefined) {
  return {
    layers: (how?.layers ?? []).filter((l) => filled(l.name)),
    points: (how?.points ?? []).filter((p) => filled(p.title)),
  };
}

/** Whether a project has a "How it works" section to show. */
export function hasHowItWorks(how: ProjectHowItWorks | null | undefined): boolean {
  const { layers, points } = visibleParts(how);
  return layers.length > 0 || points.length > 0;
}

/** Nothing typed and nothing added: stored as null, so the project has no section. */
export function isBlank(how: ProjectHowItWorks): boolean {
  return (
    !filled(how.intro) &&
    !filled(how.introAr) &&
    !filled(how.pointsHeading) &&
    !filled(how.pointsHeadingAr) &&
    how.layers.length === 0 &&
    how.points.length === 0
  );
}

/** The diagram as one line for screen readers: "Your browser → Next.js (Vercel) → …". */
export function diagramSummary(layers: HowItWorksLayer[]): string {
  return layers
    .filter((l) => filled(l.name))
    .map((l) => (filled(l.host) ? `${l.name.trim()} (${l.host.trim()})` : l.name.trim()))
    .join(" → ");
}

type Texts = Record<string, string | string[]>;

/**
 * Tidies a value from the editor: the Arabic services list never runs longer than the English
 * one, and holds nothing when none of it is filled in (so /ar falls back to English).
 */
export function tidy(how: ProjectHowItWorks): ProjectHowItWorks {
  return {
    ...how,
    layers: how.layers.map((l) => {
      const servicesAr = l.servicesAr.slice(0, l.services.length);
      return { ...l, servicesAr: servicesAr.some((s) => filled(s)) ? servicesAr : [] };
    }),
  };
}

// Each English text and its Arabic twin, keyed by a short name the translate API accepts
// (letters and digits only): "intro", "layer0Name", "layer1Service0", "point2Text"…
function pairs(how: ProjectHowItWorks) {
  const out: { key: string; english: unknown; arabic: unknown; set: (v: string) => void }[] = [];
  const add = <O extends object>(key: string, item: O, field: keyof O & string) =>
    out.push({
      key,
      english: item[field],
      arabic: item[`${field}Ar` as keyof O],
      set: (v) => ((item as Record<string, unknown>)[`${field}Ar`] = v),
    });
  add("intro", how, "intro");
  add("pointsHeading", how, "pointsHeading");
  how.layers.forEach((layer, i) => {
    add(`layer${i}Name`, layer, "name");
    add(`layer${i}Role`, layer, "role");
    add(`layer${i}Link`, layer, "link");
    // Services one by one, so a half-translated list is finished, not skipped.
    layer.services.forEach((service, j) =>
      out.push({
        key: `layer${i}Service${j}`,
        english: service,
        arabic: layer.servicesAr[j],
        set: (v) => {
          const list = Array.from(
            { length: layer.services.length },
            (_, k) => layer.servicesAr[k] ?? ""
          );
          list[j] = v;
          layer.servicesAr = list;
        },
      })
    );
  });
  how.points.forEach((point, i) => {
    add(`point${i}Title`, point, "title");
    add(`point${i}Text`, point, "text");
  });
  return out;
}

/** The English texts whose Arabic copy is still empty (Arabic already typed is never replaced). */
export function arabicPending(how: ProjectHowItWorks | null | undefined): Texts {
  if (!how) return {};
  const out: Texts = {};
  for (const p of pairs(how))
    if (filled(p.english) && !filled(p.arabic)) out[p.key] = p.english as string;
  return out;
}

/** A copy of `how` with the translations (keyed as in arabicPending) in the Arabic fields. */
export function applyArabic(how: ProjectHowItWorks, translated: Texts): ProjectHowItWorks {
  const copy = structuredClone(how);
  for (const p of pairs(copy)) {
    const value = translated[p.key];
    if (typeof value === "string") p.set(value);
  }
  return tidy(copy);
}
