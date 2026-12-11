// Copyright (c) 2026 Zainab Alawi. All rights reserved.

// The site's card hover look (green border and glow), in one place. It lives under components/
// because Tailwind only reads class names from app/ and components/.

/** The border and glow on hover. Pair it with `transition-colors` (cards Framer Motion lifts). */
export const CARD_GLOW =
  "hover:border-accent/50 hover:shadow-[0_12px_30px_-10px_rgba(0,255,157,0.25)]";

/** Glow plus a small lift, for cards that don't move with Framer Motion (none with reduced motion). */
export const CARD_HOVER = `transition duration-300 motion-safe:hover:-translate-y-1 ${CARD_GLOW}`;

/**
 * One width for the floating pieces on a project's page: the links card and the "Ask about this
 * project" button, so they line up (whatever the language makes the button's words).
 */
export const FLOATING_WIDTH = "w-[15.5rem]";
