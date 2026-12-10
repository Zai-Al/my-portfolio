// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import { describe, expect, it } from "vitest";
import {
  applyArabic,
  arabicPending,
  diagramSummary,
  emptyHowItWorks,
  emptyLayer,
  emptyPoint,
  hasHowItWorks,
  isBlank,
  tidy,
} from "@/lib/howItWorks";
import { localize } from "@/lib/i18n/localize";
import type { FieldConfig } from "@/app/admin/_lib/fields";
import { textsToTranslate, translatedValues, firstBatch } from "@/app/admin/_lib/translate";
import type { ProjectHowItWorks } from "@/lib/types";

const sample = (): ProjectHowItWorks => ({
  ...emptyHowItWorks(),
  intro: "From the browser down.",
  layers: [
    {
      ...emptyLayer(),
      name: "Your browser",
      nameAr: "متصفحك",
      services: ["Analytics", "Bot check"],
    },
    { ...emptyLayer(), name: "API", host: "Render", role: "Serves the content", link: "HTTPS" },
  ],
  points: [{ ...emptyPoint(), title: "Two-factor admin", text: "An app code is required." }],
});

describe("hasHowItWorks / isBlank", () => {
  it("shows the section only with a named layer or a titled point", () => {
    expect(hasHowItWorks(null)).toBe(false);
    expect(hasHowItWorks({ ...emptyHowItWorks(), layers: [emptyLayer()] })).toBe(false);
    expect(hasHowItWorks({ ...emptyHowItWorks(), points: [{ ...emptyPoint(), title: "x" }] })).toBe(
      true
    );
    expect(hasHowItWorks(sample())).toBe(true);
  });

  it("is blank only when nothing was typed or added (a new empty card is kept)", () => {
    expect(isBlank(emptyHowItWorks())).toBe(true);
    expect(isBlank({ ...emptyHowItWorks(), layers: [emptyLayer()] })).toBe(false);
    expect(isBlank({ ...emptyHowItWorks(), intro: "Hi" })).toBe(false);
  });
});

describe("tidy (Arabic services from the editor)", () => {
  it("drops an Arabic list with nothing in it, and anything past the English list", () => {
    const how = sample();
    how.layers[0].servicesAr = ["", ""];
    expect(tidy(how).layers[0].servicesAr).toEqual([]);
    how.layers[0].servicesAr = ["إحصاءات", "", "زائد"];
    expect(tidy(how).layers[0].servicesAr).toEqual(["إحصاءات", ""]);
  });
});

describe("diagramSummary (the diagram for screen readers)", () => {
  it("lists the named layers in order, with where they run", () => {
    const layers = [...sample().layers, emptyLayer()];
    expect(diagramSummary(layers)).toBe("Your browser → API (Render)");
  });
});

describe("Arabic copies inside How it works", () => {
  it("asks only for English texts whose Arabic is empty", () => {
    expect(arabicPending(sample())).toEqual({
      intro: "From the browser down.",
      layer0Service0: "Analytics",
      layer0Service1: "Bot check",
      layer1Name: "API",
      layer1Role: "Serves the content",
      layer1Link: "HTTPS",
      point0Title: "Two-factor admin",
      point0Text: "An app code is required.",
    });
  });

  it("puts translations back in place without changing the original", () => {
    const how = sample();
    const translated = applyArabic(how, {
      layer1Role: "يقدّم المحتوى",
      layer0Service1: "فحص الروبوتات",
    });
    expect(translated.layers[1].roleAr).toBe("يقدّم المحتوى");
    expect(translated.layers[0].servicesAr).toEqual(["", "فحص الروبوتات"]);
    expect(translated.layers[0].nameAr).toBe("متصفحك");
    expect(how.layers[1].roleAr).toBeNull();
  });

  it("is shown on /ar through localize, English where Arabic is missing", () => {
    const how = localize(sample(), "ar");
    expect(how.layers[0].name).toBe("متصفحك");
    expect(how.layers[1].name).toBe("API");
  });
});

describe("the translate button with a nested field", () => {
  type Form = { title: string; titleAr: string; howItWorks: ProjectHowItWorks | null };
  const fields: FieldConfig<Form>[] = [
    { key: "title", label: "Title", type: "text" },
    { key: "titleAr", label: "Title", type: "text", arabic: true },
    {
      key: "howItWorks",
      label: "How it works",
      type: "custom",
      arabicParts: {
        pending: (v) => arabicPending(v as ProjectHowItWorks | null),
        apply: (v, t) => applyArabic(v as ProjectHowItWorks, t),
      },
    },
  ];
  const values: Form = { title: "Shop", titleAr: "", howItWorks: sample() };

  it("sends flat and nested texts under API-safe names", () => {
    const texts = textsToTranslate(fields, values);
    expect(texts.title).toBe("Shop");
    expect(texts.howItWorksLayer1Name).toBe("API");
    for (const key of Object.keys(texts)) expect(key).toMatch(/^[A-Za-z][A-Za-z0-9]{0,39}$/);
  });

  it("routes the answer back to the right fields", () => {
    const patch = translatedValues(fields, values, {
      title: "متجر",
      howItWorksLayer1Name: "الواجهة البرمجية",
    });
    expect(patch.titleAr).toBe("متجر");
    expect(patch.howItWorks?.layers[1].nameAr).toBe("الواجهة البرمجية");
    expect(patch).not.toHaveProperty("howItWorksAr");
  });

  it("sends at most 40 texts at a time", () => {
    const many = Object.fromEntries(Array.from({ length: 45 }, (_, i) => [`t${i}`, "x"]));
    expect(Object.keys(firstBatch(many))).toHaveLength(40);
  });
});
