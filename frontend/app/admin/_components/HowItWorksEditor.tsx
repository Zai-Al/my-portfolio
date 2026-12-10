// Copyright (c) 2026 Zainab Alawi. All rights reserved.

"use client";

import {
  DiagramFrame,
  LayerArrow,
  LayerBox,
  PointCard,
  PointsHeading,
  SectionHeading,
  ServiceChip,
  chipListClass,
  introClass,
  layerRoleClass,
  pointTextClass,
  pointsGridClass,
} from "@/components/sections/HowItWorksParts";
import { emptyLayer, emptyPoint } from "@/lib/howItWorks";
import type { HowItWorksLayer, HowItWorksPoint, ProjectHowItWorks } from "@/lib/types";
import en from "@/messages/en.json";
import ar from "@/messages/ar.json";
import EditableText from "./EditableText";

export type EditLanguage = "en" | "ar";

const iconButton =
  "rounded border border-border px-2 py-0.5 font-mono text-[11px] text-gray-400 hover:bg-white/5 hover:text-white disabled:opacity-30";
const removeButton = `${iconButton} hover:border-red-500/60 hover:text-red-400`;
const addButton =
  "rounded border border-dashed border-accent/50 px-3 py-1 font-mono text-xs text-accent hover:bg-accent/10";

const move = <T,>(list: T[], from: number, to: number) => {
  const next = [...list];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
};

/**
 * A project's "How it works" as it looks on the site, with every text editable in place:
 * click a text to change it, + to add a layer, service or point, and the small buttons to
 * move or remove one. One language at a time; in Arabic the section reads right to left and
 * each empty box shows the English waiting to be translated.
 */
export default function HowItWorksEditor({
  value: how,
  onChange,
  language,
}: {
  value: ProjectHowItWorks;
  onChange: (value: ProjectHowItWorks) => void;
  language: EditLanguage;
}) {
  const arabic = language === "ar";
  const labels = (arabic ? ar : en).howItWorks;
  const set = (patch: Partial<ProjectHowItWorks>) => onChange({ ...how, ...patch });

  // The box for one text of an item: its English field, or its Arabic twin (with the English
  // as the placeholder, so you see what still needs translating).
  function text<O extends object>(
    item: O,
    field: keyof O & string,
    update: (patch: Partial<O>) => void,
    {
      label,
      hint,
      multiline = false,
      className = "",
      shared = false,
    }: {
      label: string;
      hint: string;
      multiline?: boolean;
      className?: string;
      /** The same in both languages (e.g. "Vercel"): no Arabic twin. */
      shared?: boolean;
    }
  ) {
    const key = (arabic && !shared ? `${field}Ar` : field) as keyof O & string;
    const english = item[field] as unknown as string | null;
    return (
      <EditableText
        value={item[key] as unknown as string | null}
        onChange={(v) => update({ [key]: v } as Partial<O>)}
        label={label}
        placeholder={arabic && !shared ? english || hint : hint}
        multiline={multiline}
        className={className}
      />
    );
  }

  // --- layers ---
  const updateLayer = (i: number, patch: Partial<HowItWorksLayer>) =>
    set({ layers: how.layers.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
  const addLayer = (at: number) =>
    set({ layers: [...how.layers.slice(0, at), emptyLayer(), ...how.layers.slice(at)] });

  function setService(i: number, j: number, value: string) {
    const layer = how.layers[i];
    if (!arabic)
      return updateLayer(i, { services: layer.services.map((s, k) => (k === j ? value : s)) });
    const list = Array.from({ length: layer.services.length }, (_, k) => layer.servicesAr[k] ?? "");
    list[j] = value;
    updateLayer(i, { servicesAr: list });
  }
  const removeService = (i: number, j: number) => {
    const layer = how.layers[i];
    updateLayer(i, {
      services: layer.services.filter((_, k) => k !== j),
      servicesAr: layer.servicesAr.filter((_, k) => k !== j),
    });
  };

  // --- points ---
  const updatePoint = (i: number, patch: Partial<HowItWorksPoint>) =>
    set({ points: how.points.map((p, j) => (j === i ? { ...p, ...patch } : p)) });

  // In Arabic the grid runs right to left, so "earlier" is the arrow pointing right.
  const [earlier, later] = arabic ? ["→", "←"] : ["←", "→"];

  return (
    <div dir={arabic ? "rtl" : "ltr"} lang={language} className={arabic ? "font-body" : undefined}>
      <SectionHeading>{labels.heading}</SectionHeading>
      {text(how, "intro", set, {
        label: "Intro",
        hint: "One or two sentences above the diagram (optional)",
        multiline: true,
        className: introClass,
      })}

      <DiagramFrame caption={labels.diagram}>
        <ol className="mt-4">
          {how.layers.map((layer, i) => {
            const name = layer.name.trim() || `layer ${i + 1}`;
            const services = arabic
              ? layer.services.map((s, k) => ({ value: layer.servicesAr[k] ?? "", hint: s }))
              : layer.services.map((s) => ({ value: s, hint: "Service: what it does" }));
            return (
              <li key={i}>
                {i > 0 && (
                  <LayerArrow>
                    <span className="w-56">
                      {text(layer, "link", (p) => updateLayer(i, p), {
                        label: `Arrow label above ${name}`,
                        hint: "How they talk, e.g. HTTPS",
                      })}
                    </span>
                  </LayerArrow>
                )}
                <div className="mb-1 flex items-center justify-end gap-1">
                  <span className="me-auto font-mono text-[11px] text-gray-500">layer {i + 1}</span>
                  <button
                    type="button"
                    onClick={() => set({ layers: move(how.layers, i, i - 1) })}
                    disabled={i === 0}
                    aria-label={`Move ${name} up`}
                    className={iconButton}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => set({ layers: move(how.layers, i, i + 1) })}
                    disabled={i === how.layers.length - 1}
                    aria-label={`Move ${name} down`}
                    className={iconButton}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => set({ layers: how.layers.filter((_, j) => j !== i) })}
                    aria-label={`Remove ${name}`}
                    className={removeButton}
                  >
                    remove
                  </button>
                </div>
                <LayerBox
                  name={text(layer, "name", (p) => updateLayer(i, p), {
                    label: `Layer ${i + 1} name`,
                    hint: "Name, e.g. Next.js 16 · React 19",
                  })}
                  host={
                    <span className="block w-40">
                      {text(layer, "host", (p) => updateLayer(i, p), {
                        label: `Where ${name} runs`,
                        hint: "Runs on, e.g. Vercel",
                        shared: true,
                      })}
                    </span>
                  }
                >
                  {text(layer, "role", (p) => updateLayer(i, p), {
                    label: `What ${name} does`,
                    hint: "What it does",
                    multiline: true,
                    className: layerRoleClass,
                  })}
                  <ul className={chipListClass}>
                    {services.map((s, j) => (
                      <ServiceChip key={j}>
                        <span className="w-64 max-w-full">
                          <EditableText
                            value={s.value}
                            onChange={(v) => setService(i, j, v)}
                            label={`${name}: service ${j + 1}`}
                            placeholder={s.hint}
                          />
                        </span>
                        <button
                          type="button"
                          onClick={() => removeService(i, j)}
                          aria-label={`Remove service ${j + 1} of ${name}`}
                          className="px-1 text-gray-500 hover:text-red-400"
                        >
                          ✕
                        </button>
                      </ServiceChip>
                    ))}
                    <li>
                      <button
                        type="button"
                        onClick={() => updateLayer(i, { services: [...layer.services, ""] })}
                        className={addButton}
                      >
                        + service
                      </button>
                    </li>
                  </ul>
                </LayerBox>
                <div className="flex justify-center py-2">
                  <button type="button" onClick={() => addLayer(i + 1)} className={addButton}>
                    + add a layer {i === how.layers.length - 1 ? "below" : "here"}
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
        {how.layers.length === 0 && (
          <div className="mt-4 flex justify-center">
            <button type="button" onClick={() => addLayer(0)} className={addButton}>
              + add the first layer (e.g. Your browser)
            </button>
          </div>
        )}
      </DiagramFrame>

      <PointsHeading>
        {text(how, "pointsHeading", set, {
          label: "Heading above the points",
          hint: labels.securityHeading,
        })}
      </PointsHeading>
      <ul className={pointsGridClass}>
        {how.points.map((point, i) => {
          const title = point.title.trim() || `point ${i + 1}`;
          return (
            <PointCard
              key={i}
              title={text(point, "title", (p) => updatePoint(i, p), {
                label: `Point ${i + 1} title`,
                hint: "Title, e.g. Two-factor admin",
              })}
            >
              {text(point, "text", (p) => updatePoint(i, p), {
                label: `Point ${i + 1} text`,
                hint: "One or two sentences",
                multiline: true,
                className: pointTextClass,
              })}
              <div className="mt-auto flex justify-end gap-1 pt-3">
                <button
                  type="button"
                  onClick={() => set({ points: move(how.points, i, i - 1) })}
                  disabled={i === 0}
                  aria-label={`Move ${title} earlier`}
                  className={iconButton}
                >
                  {earlier}
                </button>
                <button
                  type="button"
                  onClick={() => set({ points: move(how.points, i, i + 1) })}
                  disabled={i === how.points.length - 1}
                  aria-label={`Move ${title} later`}
                  className={iconButton}
                >
                  {later}
                </button>
                <button
                  type="button"
                  onClick={() => set({ points: how.points.filter((_, j) => j !== i) })}
                  aria-label={`Remove ${title}`}
                  className={removeButton}
                >
                  remove
                </button>
              </div>
            </PointCard>
          );
        })}
        <li>
          <button
            type="button"
            onClick={() => set({ points: [...how.points, emptyPoint()] })}
            className="flex h-full min-h-28 w-full items-center justify-center rounded-lg border border-dashed border-accent/50 font-mono text-xs text-accent hover:bg-accent/10"
          >
            + add a point
          </button>
        </li>
      </ul>
    </div>
  );
}
