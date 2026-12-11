// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import { getTranslations } from "next-intl/server";
import { diagramSummary, visibleParts } from "@/lib/howItWorks";
import type { ProjectHowItWorks } from "@/lib/types";
import Reveal from "@/components/ui/Reveal";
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
} from "./HowItWorksParts";

/**
 * A project's "How it works", from the admin: its architecture as a layered diagram (an
 * ordered list, so it reads in order without the picture) and the points under it (e.g. what
 * keeps it safe). Shown on the project's page when it's filled in; `how` is already localized.
 */
export default async function HowItWorks({ how }: { how: ProjectHowItWorks }) {
  const t = await getTranslations("howItWorks");
  const { layers, points } = visibleParts(how);
  // Fixed ids: the section appears once per page.
  const headingId = "how-it-works";

  return (
    <section aria-labelledby={headingId} className="mt-12">
      <SectionHeading id={headingId}>{t("heading")}</SectionHeading>
      {how.intro?.trim() && <p className={introClass}>{how.intro}</p>}

      {layers.length > 0 && (
        <DiagramFrame
          caption={t("diagram")}
          describedBy="how-it-works-diagram"
          summary={diagramSummary(layers)}
        >
          <ol className="mt-4">
            {layers.map((layer, i) => {
              const services = layer.services.filter((s) => s.trim());
              return (
                <li key={i}>
                  {/* Layers appear one after another, top to bottom, like the request. */}
                  <Reveal delay={i * 0.12}>
                    {i > 0 && (
                      <LayerArrow>
                        <span aria-hidden="true">{layer.link?.trim()}</span>
                      </LayerArrow>
                    )}
                    <LayerBox name={layer.name} host={layer.host?.trim() || undefined}>
                      {layer.role?.trim() && <p className={layerRoleClass}>{layer.role}</p>}
                      {services.length > 0 && (
                        <ul className={chipListClass}>
                          {services.map((s) => (
                            <ServiceChip key={s}>{s}</ServiceChip>
                          ))}
                        </ul>
                      )}
                    </LayerBox>
                  </Reveal>
                </li>
              );
            })}
          </ol>
        </DiagramFrame>
      )}

      {points.length > 0 && (
        <>
          <PointsHeading>{how.pointsHeading?.trim() || t("securityHeading")}</PointsHeading>
          <Reveal>
            <ul className={pointsGridClass}>
              {points.map((point, i) => (
                <PointCard key={i} title={point.title}>
                  {point.text?.trim() && <p className={pointTextClass}>{point.text}</p>}
                </PointCard>
              ))}
            </ul>
          </Reveal>
        </>
      )}
    </section>
  );
}
