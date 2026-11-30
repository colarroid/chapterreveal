"use client";

import { ChevronRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";

export interface NavItem {
  label: string;
  icon: LucideIcon;
  /** The section it opens on this page. */
  id?: string;
  /** Or another page. */
  href?: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

const ITEM = "flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm whitespace-nowrap transition-colors";

// The Settings sections: one shows at a time. On a wide screen a floating card
// that stays beside the page, in groups; on a narrow one a strip along the top
// that scrolls sideways.
export function SettingsNav({ groups, active, onOpen }: { groups: NavGroup[]; active: string; onOpen: (id: string) => void }) {
  const strip = useRef<HTMLElement>(null);

  // In the strip, the open item stays in view. Sideways only: the page isn't moved.
  useEffect(() => {
    const place = () => {
      const nav = strip.current;
      const item = nav?.querySelector<HTMLElement>('[aria-current="page"]');
      if (!nav || !item || nav.scrollWidth <= nav.clientWidth) return;
      const box = nav.getBoundingClientRect();
      const it = item.getBoundingClientRect();
      nav.scrollLeft += it.left - box.left - (box.width - it.width) / 2;
    };
    place();
    // The fonts arriving change the items' widths.
    void document.fonts?.ready.then(place);
  }, [active]);

  return (
    <nav
      ref={strip}
      aria-label="Settings sections"
      className="sticky top-0 z-30 -mx-4 flex gap-1 overflow-x-auto bg-[var(--page)] px-4 py-2 [scrollbar-width:none] lg:top-6 lg:mx-0 lg:block lg:self-start lg:overflow-visible lg:card lg:p-2"
    >
      {groups.map((group, i) => (
        <div key={group.label} className={`contents lg:block ${i ? "lg:mt-3 lg:border-t lg:border-line lg:pt-3" : ""}`}>
          <p className="hidden px-3 pb-1.5 pt-1 text-xs font-semibold text-faint lg:block">{group.label}</p>
          <ul className="contents lg:block lg:space-y-0.5">
            {group.items.map(({ id, href, label, icon: Icon }) => {
              const on = !!id && id === active;
              return (
                <li key={label} className="contents lg:block">
                  {href ? (
                    <Link href={href} className={`${ITEM} text-muted hover:bg-surface-2 hover:text-ink`}>
                      <Icon size={16} className="shrink-0" />
                      <span className="min-w-0 flex-1">{label}</span>
                      <ChevronRight size={14} className="hidden shrink-0 text-faint lg:block" />
                    </Link>
                  ) : (
                    <a
                      href={`#${id}`}
                      aria-current={on ? "page" : undefined}
                      onClick={(e) => {
                        // A new tab or window still works as a link.
                        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                        e.preventDefault();
                        onOpen(id!);
                      }}
                      className={`${ITEM} ${on ? "bg-surface-2 font-semibold text-ink" : "text-muted hover:bg-surface-2 hover:text-ink"}`}
                    >
                      <Icon size={16} className={`shrink-0 ${on ? "text-accent" : ""}`} />
                      <span className="min-w-0 flex-1">{label}</span>
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
