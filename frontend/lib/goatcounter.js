// Copyright (c) 2026 Zainab Alawi. All rights reserved.

// GoatCounter (visitor analytics) settings, in one place: next.config.js allows its hosts in the
// CSP and components/layout/GoatCounter.tsx adds its script, both from these. Off until the
// site's code is set (NEXT_PUBLIC_GOATCOUNTER_CODE: "my-site" for my-site.goatcounter.com).

const SCRIPT = "https://gc.zgo.at/count.js";
// The code becomes part of a host name, so only a plain one is used.
const CODE = /^[a-z0-9][a-z0-9-]{0,49}$/;

/**
 * GoatCounter's settings from the build's environment, or null when it isn't set up.
 * @param {Record<string, string | undefined>} env
 */
function goatCounterSettings(env) {
  const code = env.NEXT_PUBLIC_GOATCOUNTER_CODE?.trim().toLowerCase();
  if (!code || !CODE.test(code)) return null;
  const sendOrigin = `https://${code}.goatcounter.com`;
  return {
    src: SCRIPT,
    scriptOrigin: new URL(SCRIPT).origin,
    // Where page views and events go.
    endpoint: `${sendOrigin}/count`,
    sendOrigin,
    // Only the live site counts (not preview deployments, not localhost).
    productionHost: env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL?.trim() || undefined,
  };
}

module.exports = { goatCounterSettings };
