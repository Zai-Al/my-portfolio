// Copyright (c) 2026 Zainab Alawi. All rights reserved.

"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useTranslations } from "next-intl";
import SectionHeading from "@/components/ui/SectionHeading";
import DynamicIcon from "@/components/ui/DynamicIcon";
import Modal from "@/components/ui/Modal";
import SafeImage from "@/components/ui/SafeImage";
import type { Certification } from "@/lib/types";
import { cardHover, cardTap, revealContainer, revealItem } from "@/lib/motionVariants";
import { CARD_GLOW } from "@/components/ui/cardStyles";

export default function CertificationsSection({
  certifications,
}: {
  certifications: Certification[];
}) {
  const [active, setActive] = useState<Certification | null>(null);
  const reduceMotion = useReducedMotion();
  const t = useTranslations();

  return (
    <>
      <SectionHeading>{t("certifications.heading")}</SectionHeading>
      {certifications.length === 0 && (
        <p className="mt-8 font-mono text-sm text-gray-400">{t("common.noContent")}</p>
      )}
      {certifications.length > 0 && (
        <motion.div
          className="mt-8 grid gap-4 sm:grid-cols-2"
          variants={revealContainer}
          initial={reduceMotion ? "show" : "hidden"}
          whileInView="show"
          viewport={{ once: true, margin: "-60px" }}
        >
          {certifications.map((cert) => (
            <motion.button
              key={cert.id}
              onClick={() => setActive(cert)}
              variants={revealItem}
              whileHover={reduceMotion ? undefined : cardHover}
              whileTap={reduceMotion ? undefined : cardTap}
              className={`group flex h-full flex-col items-start rounded-xl border border-border bg-panel/40 p-5 text-start transition-colors ${CARD_GLOW}`}
            >
              <DynamicIcon
                name={cert.icon}
                className="text-2xl text-gray-300 transition-colors duration-300 group-hover:text-accent"
              />
              <p className="mt-3 type-card-title leading-snug">{cert.name}</p>
              <p className="mt-1 type-meta">
                {cert.issuer} · {cert.issueDate}
              </p>
              <div className="flex-1" />
              <span className="mt-6 w-full rounded border border-accent px-5 py-2 text-center font-mono text-sm text-accent transition-colors group-hover:bg-accent/10">
                {t("certifications.viewCredential")}
              </span>
            </motion.button>
          ))}
        </motion.div>
      )}

      <Modal
        open={active !== null}
        onClose={() => setActive(null)}
        title={active?.name ?? ""}
        subtitle={active ? `${active.issuer} · ${active.issueDate}` : undefined}
      >
        {active && (
          <div className="space-y-4">
            <SafeImage
              src={active.imageUrl}
              alt={t("certifications.imageAlt", { name: active.name })}
              className="w-full rounded-lg border border-border"
              fallbackText={t("certifications.imageUnavailable")}
            />
            {active.credentialId && (
              <p className="type-meta">
                {t("certifications.credentialId", { id: active.credentialId })}
              </p>
            )}
            {active.credentialUrl ? (
              <a
                href={active.credentialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block w-full rounded border border-accent px-5 py-2 text-center font-mono text-sm text-accent transition-colors hover:bg-accent/10"
              >
                {t("certifications.verify")}
              </a>
            ) : (
              <p className="type-meta">{t("certifications.noVerify")}</p>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
