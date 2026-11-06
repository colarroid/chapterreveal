"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, type ReactNode } from "react";

const TABS = ["/companion", "/companion/notifications", "/companion/saved", "/companion/settings"];

// The member app's pages scroll in here, and the page itself never does. A phone
// browser collapses its toolbars when the page scrolls, which moves whatever is
// pinned to the foot of the screen; with this the navigation can't move.
//
// Each tab comes back where it was left, and a sermon always opens at its top,
// which the browser would do by itself if the page were what scrolled.
export function ScrollArea({ children }: { children: ReactNode }) {
  const path = usePathname();
  const area = useRef<HTMLDivElement>(null);
  const left = useRef(new Map<string, number>());

  useLayoutEffect(() => {
    if (area.current) area.current.scrollTop = left.current.get(path) ?? 0;
  }, [path]);

  return (
    <div
      ref={area}
      onScroll={(e) => {
        if (TABS.includes(path)) left.current.set(path, e.currentTarget.scrollTop);
      }}
      className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain"
    >
      {children}
      {/* Room at the foot for the navigation, so it never covers the last card. */}
      <div aria-hidden className="h-[calc(5.5rem+env(safe-area-inset-bottom))] shrink-0" />
    </div>
  );
}
