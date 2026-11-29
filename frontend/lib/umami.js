// Copyright (c) 2026 Zainab Alawi. All rights reserved.

// Umami Cloud (visitor analytics) settings, in one place: next.config.js allows its hosts in the
// CSP and components/layout/Umami.tsx adds its script, both from these. Off until the website id
// is set (NEXT_PUBLIC_UMAMI_WEBSITE_ID, copied from the Umami dashboard's tracking code).

const CLOUD_SCRIPT = "https://cloud.umami.is/script.js";
// Umami Cloud's script is served from cloud.umami.is but sends to this gateway (it's the
// default in the script's code, checked 29 Nov 2026), so the CSP must allow both.
const CLOUD_GATEWAY = "https://gateway.umami.is";

/** @param {string | undefined} url */
function originOf(url) {
  try {
    return url ? new URL(url).origin : null;
  } catch {
    return null;
  }
}

/**
 * Umami's settings from the build's environment, or null when it isn't set up.
 * @param {Record<string, string | undefined>} env
 */
function umamiSettings(env) {
  const websiteId = env.NEXT_PUBLIC_UMAMI_WEBSITE_ID?.trim();
  if (!websiteId) return null;
  const src = env.NEXT_PUBLIC_UMAMI_SCRIPT_URL?.trim() || CLOUD_SCRIPT;
  // Optional: where events go, if not the script's default (Umami's data-host-url).
  const hostUrl = env.NEXT_PUBLIC_UMAMI_HOST_URL?.trim() || undefined;
  const scriptOrigin = originOf(src);
  return {
    websiteId,
    src,
    hostUrl,
    scriptOrigin,
    sendOrigin: hostUrl
      ? originOf(hostUrl)
      : scriptOrigin === originOf(CLOUD_SCRIPT)
        ? CLOUD_GATEWAY
        : scriptOrigin,
    // Only the live site counts (not preview deployments); locally it's left open for testing.
    domains: env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL?.trim() || undefined,
  };
}

module.exports = { umamiSettings };
