"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  danger?: boolean;
  /** A thin rule above it. */
  apart?: boolean;
}

/**
 * A right-click menu where the click was (kept inside the window): closes on
 * a click elsewhere, Esc, scrolling or a resize.
 */
export function ContextMenu({ x, y, label, items, onClose }: { x: number; y: number; label: string; items: MenuItem[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  const [at, setAt] = useState({ x, y });
  useLayoutEffect(() => {
    const r = ref.current?.getBoundingClientRect();
    if (r) setAt({ x: Math.min(x, window.innerWidth - r.width - 8), y: Math.min(y, window.innerHeight - r.height - 8) });
  }, [x, y]);
  useEffect(() => {
    const shut = () => close.current();
    const away = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) shut();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        shut();
      }
    };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("wheel", shut, { passive: true });
    window.addEventListener("resize", shut);
    window.addEventListener("keydown", key, true);
    ref.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("wheel", shut);
      window.removeEventListener("resize", shut);
      window.removeEventListener("keydown", key, true);
    };
  }, []);
  return (
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        // Arrows move between the items.
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        e.preventDefault();
        const all = [...(ref.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
        const i = all.indexOf(document.activeElement as HTMLButtonElement);
        all[(i + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length]?.focus();
      }}
      className="menu-in fixed z-[70] w-52 rounded-xl bg-menu p-1.5 text-ink shadow-[var(--shadow-overlay)]"
      style={{ left: at.x, top: at.y }}
    >
      {items.map((it) => (
        <div key={it.label}>
          {it.apart && <div className="my-1 h-px bg-line" />}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close.current();
              it.onClick();
            }}
            className={`flex h-9 w-full items-center gap-3 rounded-lg px-3 text-left text-sm outline-none hover:bg-ink/10 focus-visible:bg-ink/10 ${it.danger ? "text-negative-ink" : ""}`}
          >
            {it.icon && <span className={`shrink-0 ${it.danger ? "" : "text-muted"}`}>{it.icon}</span>}
            {it.label}
          </button>
        </div>
      ))}
    </div>
  );
}
