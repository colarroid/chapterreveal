"use client";

import { MoreHorizontal } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export interface MenuItem {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  danger?: boolean;
}

/**
 * A card's ⋯ menu (a presentation's, an announcement's). Drawn on the page
 * itself, under the button (or above it near the bottom), so a card's edge
 * never cuts it off.
 */
export function CardMenu({ items, label = "More" }: { items: MenuItem[]; label?: string }) {
  const [at, setAt] = useState<{ right: number; top?: number; bottom?: number } | null>(null);
  const open = at !== null;
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const toggle = () => {
    if (open) return setAt(null);
    const r = button.current?.getBoundingClientRect();
    if (!r) return;
    const below = window.innerHeight - r.bottom > 40 + items.length * 40;
    setAt({ right: window.innerWidth - r.right, ...(below ? { top: r.bottom + 4 } : { bottom: window.innerHeight - r.top + 4 }) });
  };
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !menu.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node) && setAt(null);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setAt(null);
    const close = () => setAt(null);
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", key);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("keydown", key);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);
  const item = "flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm hover:bg-ink/10";
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          toggle();
        }}
        className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-ink"
      >
        <MoreHorizontal size={17} />
      </button>
      {at &&
        createPortal(
          <div ref={menu} role="menu" className="console fixed z-50 w-52 rounded-xl bg-menu p-1.5 text-ink shadow-pop ring-1 ring-line" style={at}>
            {items.map((m) => (
              <button
                key={m.label}
                type="button"
                role="menuitem"
                className={`${item} ${m.danger ? "text-negative-ink" : ""}`}
                onClick={() => {
                  setAt(null);
                  m.onClick();
                }}
              >
                <span className={m.danger ? "" : "text-muted"}>{m.icon}</span> {m.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
