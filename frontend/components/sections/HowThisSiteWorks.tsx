// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import { getTranslations } from "next-intl/server";

// The site's layers from the browser down, each with the outside services it talks to. The
// structure is the system itself, so it lives here; every label is in messages/*.json.
const LAYERS = [
  { id: "browser", link: null, side: ["goatcounter", "turnstile"] },
  { id: "web", link: "web", side: [] },
  { id: "api", link: "api", side: ["gemini"] },
  { id: "db", link: "db", side: ["auth", "realtime"] },
] as const;

const SECURITY = ["mfa", "headers", "database", "abuse", "tests", "scanning"] as const;

/**
 * "How this site works", shown on this site's own project page: the architecture as a layered
 * diagram (an ordered list, so it reads in order without the picture) and what keeps it safe.
 * No live numbers: those stay in the admin.
 */
export default async function HowThisSiteWorks() {
  const t = await getTranslations("howItWorks");
  // Fixed ids: the section appears once, on one page.
  const headingId = "how-this-site-works";
  const describedId = "how-this-site-works-diagram";

  return (
    <section aria-labelledby={headingId} className="mt-10">
      <h2 id={headingId} className="font-display text-2xl font-bold tracking-tight">
        {t("heading")}
      </h2>
      <p className="mt-2 text-gray-300">{t("intro")}</p>

      <figure
        aria-describedby={describedId}
        className="mt-6 rounded-xl border border-border bg-panel/40 p-6"
      >
        <figcaption className="font-mono text-xs uppercase tracking-wide text-gray-400">
          {t("diagram")}
        </figcaption>
        <p id={describedId} className="sr-only">
          {t("diagramLabel")}
        </p>

        <ol className="mt-4">
          {LAYERS.map((layer) => (
            <li key={layer.id}>
              {layer.link && (
                <div
                  aria-hidden="true"
                  className="flex items-center gap-3 py-2 ps-6 font-mono text-[11px] text-gray-500"
                >
                  <span className="h-6 w-px bg-accent/50" />
                  <span>↓ {t(`links.${layer.link}`)}</span>
                </div>
              )}
              <div className="rounded-lg border border-accent/30 bg-void/60 p-4">
                <p className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <span className="font-display text-base font-semibold text-ink">
                    {t(`layers.${layer.id}.name`)}
                  </span>
                  {t.has(`layers.${layer.id}.host`) && (
                    <span className="font-mono text-xs text-accent">
                      {t(`layers.${layer.id}.host`)}
                    </span>
                  )}
                </p>
                <p className="mt-1 text-sm text-gray-300">{t(`layers.${layer.id}.role`)}</p>
                {layer.side.length > 0 && (
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {layer.side.map((s) => (
                      <li
                        key={s}
                        className="rounded border border-border px-2 py-1 font-mono text-[11px] text-gray-400"
                      >
                        {t(`side.${s}`)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          ))}
        </ol>
      </figure>

      <h3 className="mt-8 font-display text-xl font-semibold">{t("securityHeading")}</h3>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {SECURITY.map((item) => (
          <li key={item} className="rounded-lg border border-border bg-panel/40 p-4">
            <p className="font-mono text-sm text-accent">{t(`security.${item}.title`)}</p>
            <p className="mt-1 text-sm leading-relaxed text-gray-300">
              {t(`security.${item}.text`)}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
