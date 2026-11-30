"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

// One place at the bottom of the app for its notices (offline, sound low,
// signed out, live taken, an error, Undo, invite the team) and the work
// going on out of sight (background-tasks-pill.tsx): stacked, each above the
// last, instead of all drawn in the same spot over one another. The app's
// layout puts the dock in; a notice on a page without one stays where it was.

const DOCK_ID = "notice-dock";

export function NoticeDock() {
  return <div id={DOCK_ID} className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col-reverse items-center gap-2 px-4" />;
}

/** A notice, in the dock (newest above), or at the bottom of the screen on a page without one. */
export function Docked({ children, role = "status", className = "" }: { children: ReactNode; role?: "status" | "alert"; className?: string }) {
  const [dock, setDock] = useState<HTMLElement | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the dock is found once the page is in the browser
  useEffect(() => setDock(document.getElementById(DOCK_ID)), []);
  if (dock)
    return createPortal(
      <div role={role} className={`flex w-full justify-center ${className}`}>
        {children}
      </div>,
      dock,
    );
  return (
    <div role={role} className={`pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4 ${className}`}>
      {children}
    </div>
  );
}
