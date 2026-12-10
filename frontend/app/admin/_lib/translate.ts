// Copyright (c) 2026 Zainab Alawi. All rights reserved.

// "Translate to Arabic" in the admin forms: which English texts to send, and how the
// answer goes back into the form (the "...Ar" twin of each field, or the Arabic copies inside
// a nested field such as a project's "How it works").

import type { FieldConfig } from "./fields";

type Texts = Record<string, string | string[]>;

/** The most texts the API translates in one go (TranslateController.MaxFields). */
export const MAX_TRANSLATE_FIELDS = 40;

const filled = (value: unknown) =>
  Array.isArray(value) ? value.length > 0 : typeof value === "string" && value.trim() !== "";

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * The English texts whose Arabic box is still empty, by English field name
 * ({ role: "Intern" } for an empty roleAr). Texts inside a nested field are named after it
 * ({ howItWorksLayer0Name: "Your browser" }). Arabic you've already typed is never overwritten.
 */
export function textsToTranslate<T>(fields: FieldConfig<T>[], values: Partial<T>): Texts {
  const record = values as Record<string, unknown>;
  const out: Texts = {};
  for (const f of fields) {
    const key = f.key as string;
    if (f.arabicParts) {
      for (const [part, english] of Object.entries(f.arabicParts.pending(record[key])))
        out[`${key}${capitalize(part)}`] = english;
      continue;
    }
    if (!f.arabic || !key.endsWith("Ar")) continue;
    const base = key.slice(0, -2);
    const english = record[base];
    if (!filled(record[key]) && filled(english)) out[base] = english as string | string[];
  }
  return out;
}

/** The first texts that fit in one request; press the button again for the rest. */
export const firstBatch = (texts: Texts): Texts =>
  Object.fromEntries(Object.entries(texts).slice(0, MAX_TRANSLATE_FIELDS));

/** The translations as form values: { role: "…" } → { roleAr: "…" }, nested ones put back in place. */
export function translatedValues<T>(
  fields: FieldConfig<T>[],
  values: Partial<T>,
  translated: Texts
): Partial<T> {
  const record = values as Record<string, unknown>;
  const rest = { ...translated };
  const patch: Record<string, unknown> = {};
  for (const f of fields) {
    const key = f.key as string;
    if (!f.arabicParts) continue;
    const parts: Texts = {};
    for (const name of Object.keys(rest))
      if (name.startsWith(key) && name.length > key.length) {
        const part = name.slice(key.length);
        parts[part.charAt(0).toLowerCase() + part.slice(1)] = rest[name];
        delete rest[name];
      }
    if (Object.keys(parts).length > 0) patch[key] = f.arabicParts.apply(record[key], parts);
  }
  for (const [base, value] of Object.entries(rest)) patch[`${base}Ar`] = value;
  return patch as Partial<T>;
}
