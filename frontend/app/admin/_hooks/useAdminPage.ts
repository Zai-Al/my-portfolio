// Copyright (c) 2026 Zainab Alawi. All rights reserved.

import { useCallback, useState } from "react";
import {
  adminHash,
  parseAdminHash,
  type AdminLocation,
  type AdminPageId,
  type DashboardTabId,
} from "../_lib/adminPages";

/**
 * Current page (and Dashboard tab), kept in the URL hash (#skills, #dashboard/health) so a
 * refresh stays on the same place. Opening the Dashboard without a tab opens its Overview.
 */
export function useAdminPage(): [AdminLocation, (page: AdminPageId, tab?: DashboardTabId) => void] {
  // The dashboard only renders in the browser (after login), so the hash can be read directly.
  const [location, setLocation] = useState<AdminLocation>(() =>
    parseAdminHash(typeof window === "undefined" ? "" : window.location.hash)
  );
  const open = useCallback((page: AdminPageId, tab: DashboardTabId = "overview") => {
    const next = { page, tab };
    setLocation(next);
    window.history.replaceState(null, "", adminHash(next));
    window.scrollTo({ top: 0 });
  }, []);
  return [location, open];
}
