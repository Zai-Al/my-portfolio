// Copyright (c) 2026 Zainab Alawi. All rights reserved.

"use client";

import { useState } from "react";
import { FaLanguage } from "react-icons/fa";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { translateToArabic } from "@/lib/api/admin";
import {
  applyArabic,
  arabicPending,
  emptyHowItWorks,
  isBlank,
  tidy,
  visibleParts,
} from "@/lib/howItWorks";
import type { ProjectHowItWorks } from "@/lib/types";
import { describeTranslateError } from "../_lib/describeError";
import { firstBatch } from "../_lib/translate";
import EditPanel from "./EditPanel";
import HowItWorksEditor, { type EditLanguage } from "./HowItWorksEditor";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * The project form's "How it works": one line saying what's there, and a button that opens
 * the section in its own editor (HowItWorksEditor). "done" puts the changes in the project
 * form; the project's own "save" publishes them.
 */
export default function HowItWorksField({
  label,
  value,
  onChange,
  token,
}: {
  label: string;
  value: unknown;
  onChange: (value: unknown) => void;
  token: string;
}) {
  const how = value as ProjectHowItWorks | null;
  const [draft, setDraft] = useState<ProjectHowItWorks | null>(null);
  const [initial, setInitial] = useState("");
  const [language, setLanguage] = useState<EditLanguage>("en");
  const [translating, setTranslating] = useState(false);
  const [message, setMessage] = useState("");
  const [confirm, confirmDialog] = useConfirm();

  const { layers, points } = visibleParts(how);
  const missing = Object.keys(arabicPending(how)).length;
  const draftMissing = Object.keys(arabicPending(draft)).length;

  function open() {
    const start = structuredClone(how ?? emptyHowItWorks());
    setDraft(start);
    setInitial(JSON.stringify(start));
    setMessage("");
  }

  function done() {
    if (!draft) return;
    const next = tidy(draft);
    onChange(isBlank(next) ? null : next);
    setDraft(null);
  }

  async function cancel() {
    if (
      draft &&
      JSON.stringify(draft) !== initial &&
      !(await confirm({
        title: "Discard these changes?",
        message: "What you changed in “How it works” will be lost.",
        confirmLabel: "discard",
        cancelLabel: "keep editing",
        danger: true,
      }))
    )
      return;
    setDraft(null);
  }

  async function remove() {
    if (
      await confirm({
        title: "Remove “How it works”?",
        message: "The section disappears from this project's page once you save the project.",
        confirmLabel: "remove",
        cancelLabel: "keep it",
        danger: true,
      })
    )
      onChange(null);
  }

  async function translate() {
    if (!draft) return;
    const pending = arabicPending(draft);
    const batch = firstBatch(pending);
    const total = Object.keys(pending).length;
    const sent = Object.keys(batch).length;
    setTranslating(true);
    setMessage("");
    try {
      const { fields } = await translateToArabic(token, batch);
      setDraft((d) => (d ? applyArabic(d, fields) : d));
      setLanguage("ar");
      setMessage(
        total > sent
          ? `translated ${Object.keys(fields).length}: press again for the other ${total - sent}`
          : "translated: check the Arabic, then press done"
      );
    } catch (e) {
      setMessage(describeTranslateError(e));
    } finally {
      setTranslating(false);
    }
  }

  const languageButton = (code: EditLanguage, text: string) => (
    <button
      type="button"
      aria-pressed={language === code}
      onClick={() => setLanguage(code)}
      className={`px-3 py-1 font-mono text-xs ${
        language === code ? "bg-accent/15 text-accent" : "text-gray-400 hover:text-white"
      }`}
    >
      {text}
    </button>
  );

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-accent/30 p-3">
      <div>
        <p className="font-mono text-xs text-gray-400">{label}</p>
        <p className="mt-1 font-mono text-sm text-white">
          {how
            ? `${plural(layers.length, "layer")} · ${plural(points.length, "point")}${
                missing > 0 ? ` · Arabic: ${missing} missing` : ""
              }`
            : "not added"}
        </p>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={open}
          className="rounded border border-accent px-3 py-1.5 font-mono text-sm text-accent hover:bg-accent/10"
        >
          {how ? "edit how it works" : "+ add how it works"}
        </button>
        {how && (
          <button
            type="button"
            onClick={remove}
            className="rounded border border-border px-3 py-1.5 font-mono text-sm text-gray-400 hover:border-red-500/60 hover:text-red-400"
          >
            remove
          </button>
        )}
      </div>

      <EditPanel
        open={draft !== null}
        wide
        title="How it works"
        subtitle="Click any text to change it. This is how it looks on the project's page."
        onClose={cancel}
        footer={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={done}
              className="rounded border border-accent px-4 py-1.5 font-mono text-sm text-accent hover:bg-accent/10"
            >
              done
            </button>
            <button
              type="button"
              onClick={cancel}
              className="rounded border border-border px-4 py-1.5 font-mono text-sm text-gray-300 hover:bg-white/5"
            >
              cancel
            </button>
            <span className="font-mono text-[11px] text-gray-500">
              then press save in the project form to publish
            </span>
          </div>
        }
      >
        {draft && (
          <>
            <div className="mb-6 flex flex-wrap items-center gap-3 border-b border-border pb-4">
              <div
                role="group"
                aria-label="Language you're editing"
                className="flex overflow-hidden rounded border border-border"
              >
                {languageButton("en", "English")}
                {languageButton("ar", "عربي")}
              </div>
              <button
                type="button"
                onClick={translate}
                disabled={translating || draftMissing === 0}
                title={
                  draftMissing === 0
                    ? "Every text has its Arabic. Empty one to translate it again."
                    : "Fill the empty Arabic texts with an AI translation, to check before you save"
                }
                className="inline-flex items-center gap-2 rounded border border-aurora-purple/60 px-3 py-1 font-mono text-xs text-aurora-purple hover:bg-aurora-purple/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <FaLanguage aria-hidden="true" />
                {translating
                  ? "translating…"
                  : draftMissing > 0
                    ? `translate missing Arabic (${draftMissing})`
                    : "Arabic filled in"}
              </button>
              {message && (
                <span role="status" className="font-mono text-xs text-gray-400">
                  {message}
                </span>
              )}
            </div>
            <HowItWorksEditor value={draft} onChange={setDraft} language={language} />
          </>
        )}
      </EditPanel>
      {confirmDialog}
    </div>
  );
}
