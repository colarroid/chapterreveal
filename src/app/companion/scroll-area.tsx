"use client";

import { ArrowDown, CircleNotch } from "@phosphor-icons/react";
import { usePathname, useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState, useTransition, type ReactNode } from "react";

const TABS = ["/companion", "/companion/notifications", "/companion/saved", "/companion/settings"];

/** How far to pull before letting go refreshes, and the most the page moves. */
const PULL_TO_REFRESH = 64;
const PULL_MAX = 96;

// The member app's pages scroll in here, and the page itself never does. A phone
// browser collapses its toolbars when the page scrolls, which moves whatever is
// pinned to the foot of the screen; with this the navigation can't move.
//
// Each tab comes back where it was left, and a sermon always opens at its top,
// which the browser would do by itself if the page were what scrolled.
//
// Pull down from the top to refresh: the phone's own pull-to-refresh can't
// reach a page that scrolls inside the screen, so it's done here. The page
// follows the finger (at half its speed), an arrow turns once it's far enough,
// and letting go there fetches the page again.
export function ScrollArea({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const area = useRef<HTMLDivElement>(null);
  const left = useRef(new Map<string, number>());
  const from = useRef<number | null>(null);
  const [pull, setPull] = useState(0);
  // The finger is down and pulling: the page follows it without easing.
  const [dragging, setDragging] = useState(false);
  const [refreshing, startRefresh] = useTransition();

  useLayoutEffect(() => {
    if (area.current) area.current.scrollTop = left.current.get(path) ?? 0;
  }, [path]);

  const ready = pull >= PULL_TO_REFRESH;
  // While it refreshes, the spinner stays where the pull left it.
  const offset = refreshing ? PULL_TO_REFRESH * 0.75 : pull;

  return (
    <div
      ref={area}
      onScroll={(e) => {
        if (TABS.includes(path)) left.current.set(path, e.currentTarget.scrollTop);
      }}
      onTouchStart={(e) => {
        from.current = !refreshing && (area.current?.scrollTop ?? 1) <= 0 ? e.touches[0].clientY : null;
        setDragging(from.current !== null);
      }}
      onTouchMove={(e) => {
        if (from.current === null) return;
        const dy = e.touches[0].clientY - from.current;
        // Scrolling up the page, or it has scrolled: not a pull.
        if (dy <= 0 || (area.current?.scrollTop ?? 0) > 0) {
          from.current = null;
          setDragging(false);
          setPull(0);
          return;
        }
        setPull(Math.min(PULL_MAX, dy * 0.5));
      }}
      onTouchEnd={() => {
        if (from.current !== null && ready) startRefresh(() => router.refresh());
        from.current = null;
        setDragging(false);
        setPull(0);
      }}
      className="relative flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain"
    >
      {(pull > 0 || refreshing) && (
        <div aria-live="polite" className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center" style={{ height: offset }}>
          <span
            className="mt-auto mb-2 grid h-9 w-9 place-items-center rounded-full bg-bg text-ink shadow-[0_2px_10px_rgba(0,0,0,0.12)] ring-1 ring-black/[0.06]"
            style={{ opacity: refreshing ? 1 : Math.min(1, pull / PULL_TO_REFRESH) }}
          >
            {refreshing ? (
              <CircleNotch size={18} weight="bold" className="animate-spin" aria-label="Refreshing" />
            ) : (
              <ArrowDown size={18} weight="bold" className="transition-transform duration-200" style={{ transform: ready ? "rotate(180deg)" : undefined }} aria-hidden />
            )}
          </span>
        </div>
      )}
      <div className={`flex flex-1 flex-col ${dragging ? "" : "transition-transform duration-300"}`} style={{ transform: offset ? `translateY(${offset}px)` : undefined }}>
        {children}
        {/* Room at the foot for the navigation, so it never covers the last card. */}
        <div aria-hidden className="h-[calc(5.5rem+env(safe-area-inset-bottom))] shrink-0" />
      </div>
    </div>
  );
}
