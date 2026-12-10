// Copyright (c) 2026 Zainab Alawi. All rights reserved.

/**
 * The site is dark already, so dark-mode extensions should leave it alone: Dark Reader skips a
 * page with this tag (React puts it in <head>). Without it, Dark Reader rewrites colours before
 * React loads, which spoils the aurora and makes React warn about a hydration mismatch.
 */
export default function DarkReaderLock() {
  return <meta name="darkreader-lock" />;
}
