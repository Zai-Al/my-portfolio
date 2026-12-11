// Copyright (c) 2026 Zainab Alawi. All rights reserved.

"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/reportError";

/**
 * Reports errors nothing else caught (a crash in a click handler, a rejected promise) to
 * the System log. Crashes while a page renders are reported by error.tsx / global-error.tsx.
 */
export default function ErrorReporter() {
  useEffect(() => {
    const onError = (e: ErrorEvent) => reportError("unhandled", e.error ?? e.message);
    const onRejection = (e: PromiseRejectionEvent) => reportError("unhandled", e.reason);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
