// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import { useCallback, useEffect, useState } from "react";
import { getStatus, type ApiStatus } from "@/lib/api/admin";
import { describeError } from "../_lib/describeError";

/** GET /api/status (running version, counts, the list of live checks), loaded when a tab opens. */
export function useApiStatus(token: string) {
  const [status, setStatus] = useState<ApiStatus | null>(null);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      setStatus(await getStatus(token));
      setError("");
    } catch (e) {
      setError(describeError(e));
    }
  }, [token]);

  // First load (callbacks, not the effect body, set the state).
  useEffect(() => {
    let cancelled = false;
    getStatus(token)
      .then((s) => !cancelled && setStatus(s))
      .catch((e) => !cancelled && setError(describeError(e)));
    return () => {
      cancelled = true;
    };
  }, [token]);

  return { status, error, setError, reload };
}
