// Copyright (c) 2026 Zainab Alawi. All rights reserved.

// --- Field config used to render generic create/edit forms ---
// list  = comma separated  -> string[]
// lines = one item per line -> string[] (for bullets, highlights, URLs)
// select = dropdown of numeric options (e.g. a skill's category)
// icon  = react-icons name, with a live preview and a picker
// file  = one URL, with an upload button and preview (CV, photo, certificate image)
// files = list of URLs, with multi-upload, thumbnails and ordering (screenshots)
// custom = its own editor component (e.g. a project's "How it works"), given and returning the value
import type { ComponentType } from "react";

export type FieldType =
  | "text"
  | "textarea"
  | "number"
  | "list"
  | "lines"
  | "bool"
  | "select"
  | "icon"
  | "file"
  | "files"
  | "custom";

/** The editor of a "custom" field. */
export type CustomEditor = ComponentType<{
  label: string;
  value: unknown;
  onChange: (value: unknown) => void;
  /** The admin's sign-in, for editors that call the API (e.g. to translate). */
  token: string;
}>;

/** Arabic copies inside a nested ("custom") value, for the "translate to Arabic" button. */
export type ArabicParts = {
  /** English texts whose Arabic copy is empty, keyed by letters-and-digits names. */
  pending: (value: unknown) => Record<string, string | string[]>;
  /** The value with those translations (same keys) filled in. */
  apply: (value: unknown, translated: Record<string, string | string[]>) => unknown;
};
export type SelectOption = { value: number; label: string };
export type FieldConfig<T> = {
  key: keyof T;
  label: string;
  type: FieldType;
  options?: SelectOption[];
  /** file/files: Storage folder for uploads, from the values in the form (e.g. the slug). */
  folder?: (values: Partial<T>) => string;
  /** file/files: allowed file types for the picker, e.g. "application/pdf". */
  accept?: string;
  /** An Arabic copy of a text field (shown on /ar): typed right to left. */
  arabic?: boolean;
  /** custom: the component that edits the value. */
  editor?: CustomEditor;
  /** custom: the Arabic copies inside the value, so the translate button can fill them. */
  arabicParts?: ArabicParts;
};

/**
 * The Arabic copy of a text field, placed right under the English one. Shown on /ar; left
 * empty, the site shows the English text there instead.
 */
export const arabic = <T>(
  key: keyof T,
  label: string,
  type: "text" | "textarea" | "list" | "lines"
): FieldConfig<T> => ({ key, label: `${label} · عربي`, type, arabic: true });

export function emptyValue(type: FieldType, options?: SelectOption[]): unknown {
  if (type === "select") return options?.[0]?.value ?? 0;
  if (type === "list" || type === "lines" || type === "files") return [];
  if (type === "number") return 0;
  if (type === "bool") return false;
  if (type === "custom") return null;
  return "";
}

export function emptyFromFields<T>(fields: FieldConfig<T>[]): Partial<T> {
  const obj: Partial<T> = {};
  for (const f of fields) {
    (obj as Record<string, unknown>)[f.key as string] = emptyValue(f.type, f.options);
  }
  return obj;
}

export function parseField(type: FieldType, raw: unknown): unknown {
  if (type === "custom") return raw; // its editor already hands over the finished value
  if (type === "bool") return Boolean(raw);
  const text = String(raw);
  if (type === "number" || type === "select") return Number.isNaN(Number(text)) ? 0 : Number(text);
  if (type === "list")
    return text
      .split(/[,،]/) // the Arabic keyboard's comma counts too
      .map((s) => s.trim())
      .filter(Boolean);
  if (type === "lines" || type === "files")
    return text
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
  return text;
}

export function stripUndefined<T>(obj?: Partial<T>): Partial<T> {
  return Object.fromEntries(
    Object.entries(obj ?? {}).filter(([, v]) => v !== undefined)
  ) as Partial<T>;
}

/** Fields that take the whole row of a two-column form. */
export const isWideField = (type: FieldType) =>
  type === "textarea" || type === "lines" || type === "custom";

export function displayField(type: FieldType, raw: unknown): string {
  if (Array.isArray(raw)) return raw.join(type === "list" ? ", " : "\n");
  return raw == null ? "" : String(raw);
}
