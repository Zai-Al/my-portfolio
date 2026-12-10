// Copyright (c) 2026 Zainab Alawi. All rights reserved.

"use client";

import { useCallback, useEffect, useState } from "react";
import type { PanelAnswer } from "@/lib/api/admin";
import { describeError } from "./describeError";

/**
 * Loading state for a Dashboard panel that reads an outside service (GitHub, GoatCounter): its
 * data, "not set up", an error to show, and refresh(), which waits for a new answer. Loads again
 * whenever `load` changes (e.g. a new date range).
 */
export function usePanelData<T>(load: (fresh: boolean) => Promise<PanelAnswer<T>>) {
  const [data, setData] = useState<T | null>(null);
  const [notSetUp, setNotSetUp] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const apply = useCallback((answer: PanelAnswer<T>) => {
    if (answer.configured) setData(answer.summary);
    else setNotSetUp(true);
    setError("");
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      apply(await load(true));
    } catch (e) {
      setError(describeError(e));
    } finally {
      setLoading(false);
    }
  }, [load, apply]);

  // First load and every change of `load` (callbacks, not the effect body, set the state).
  useEffect(() => {
    let cancelled = false;
    Promise.resolve()
      .then(() => !cancelled && setLoading(true))
      .then(() => load(false))
      .then((answer) => !cancelled && apply(answer))
      .catch((e) => !cancelled && setError(describeError(e)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [load, apply]);

  return { data, notSetUp, error, loading, refresh };
}
