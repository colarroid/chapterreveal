"use client";

import { ChevronRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export interface NavItem {
  label: string;
  icon: LucideIcon;
  /** The section on this page it goes to. */
  id?: string;
  /** Or another page. */
  href?: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

const ITEM = "flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm whitespace-nowrap transition-colors";

// The Settings sections. On a wide screen a floating card that stays beside the
// page, in groups; on a narrow one a strip along the top that scrolls sideways.
// Either way, what's open is lit as the page scrolls.
export function SettingsNav({ groups }: { groups: NavGroup[] }) {
  const ids = groups.flatMap((g) => g.items.flatMap((i) => (i.id ? [i.id] : [])));
  const idList = ids.join(" ");
  const [active, setActive] = useState(ids[0] ?? "");
  const strip = useRef<HTMLElement>(null);

  // The section crossing a line near the top of the screen is the open one.
  useEffect(() => {
    const sections = idList.split(" ").flatMap((id) => document.getElementById(id) ?? []);
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id);
      },
      { rootMargin: "-15% 0px -80% 0px" },
    );
    sections.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [idList]);

  // In the strip, the lit item stays in view. Sideways only: the page isn't moved.
  useEffect(() => {
    const nav = strip.current;
    const item = nav?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!nav || !item || nav.scrollWidth <= nav.clientWidth) return;
    // At once: a smooth scroll here would cancel the page's own smooth scroll to the section.
    nav.scrollLeft = item.offsetLeft - nav.clientWidth / 2 + item.offsetWidth / 2;
  }, [active]);

  function go(e: React.MouseEvent, id: string) {
    const section = document.getElementById(id);
    if (!section) return;
    e.preventDefault();
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    section.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
    window.history.replaceState(null, "", `#${id}`);
    setActive(id);
  }

  return (
    <nav
      ref={strip}
      aria-label="Settings sections"
      className="sticky top-0 z-30 -mx-4 flex gap-1 overflow-x-auto bg-[#f7f7f6] px-4 py-2 lg:top-6 lg:mx-0 lg:block lg:self-start lg:overflow-visible lg:card lg:p-2"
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
                      aria-current={on ? "true" : undefined}
                      onClick={(e) => go(e, id!)}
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
