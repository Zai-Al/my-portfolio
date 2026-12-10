// Copyright (c) 2026 Zainab Alawi. All rights reserved.

"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * A text you edit where it's shown: it keeps the look of the text around it (pass the same
 * classes), with a faint dashed outline so it's clear it can be changed. Grows with its text.
 * `multiline` allows new lines; otherwise Enter does nothing. The placeholder shows what goes
 * there (in the Arabic view: the English text still waiting for a translation).
 */
export default function EditableText({
  value,
  onChange,
  label,
  placeholder,
  multiline = false,
  className = "",
}: {
  value: string | null | undefined;
  onChange: (value: string) => void;
  /** What it is, for screen readers (e.g. "Layer 2 name"). */
  label: string;
  placeholder?: string;
  multiline?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  // Fit the height to the text (and to the placeholder while empty).
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value, placeholder]);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value ?? ""}
      aria-label={label}
      placeholder={placeholder}
      onChange={(e) => onChange(multiline ? e.target.value : e.target.value.replace(/\n/g, " "))}
      onKeyDown={(e) => {
        if (!multiline && e.key === "Enter") e.preventDefault();
      }}
      className={`block w-full resize-none overflow-hidden rounded border border-dashed border-white/15 bg-transparent px-1 outline-none placeholder:italic placeholder:text-gray-600 hover:border-white/35 focus:border-solid focus:border-accent ${className}`}
    />
  );
}
