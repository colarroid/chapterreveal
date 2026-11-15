"use client";

import { useEffect } from "react";

/**
 * While `active`, refreshing or closing the tab asks "Leave site?" first, so
 * a slip of the finger doesn't cut off an upload or a live service. Browsers
 * show their own wording; a page can't change it.
 */
let warnings = 0;

/** Whether anything in this tab is asking before leaving (an upload, a live service). */
export const leaveWarningActive = () => warnings > 0;

export function useLeaveWarning(active: boolean) {
  useEffect(() => {
    if (!active) return;
    warnings++;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      // Older Chrome and Edge only ask when returnValue is set.
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      warnings--;
      window.removeEventListener("beforeunload", warn);
    };
  }, [active]);
}
