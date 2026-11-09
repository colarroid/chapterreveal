"use client";

import { Bell, BookmarkSimple, GearSix, House, type Icon } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dots } from "@/components/ui";
import { LinkPending } from "./link-pending";

const TABS: { href: string; label: string; icon: Icon; active: (path: string) => boolean }[] = [
  { href: "/companion/notifications", label: "Notifications", icon: Bell, active: (p) => p === "/companion/notifications" },
  { href: "/companion/saved", label: "Saved", icon: BookmarkSimple, active: (p) => p === "/companion/saved" },
  { href: "/companion/settings", label: "Settings", icon: GearSix, active: (p) => p === "/companion/settings" },
];
const HOME = { href: "/companion", label: "Home", icon: House };

// A rounded bar at the bottom left of a member's pages, only as wide as its icons:
// solid icons with no words, the open one dark. Home is lit on a sermon too, as that's where they came from.
export function BottomNav({ unread }: { unread: number }) {
  const path = usePathname();
  const onTab = TABS.some((t) => t.active(path));
  const items = [{ ...HOME, on: !onTab }, ...TABS.map((t) => ({ ...t, on: t.active(path) }))];
  return (
    <nav aria-label="Main" className="pointer-events-none absolute inset-x-0 bottom-0 z-40 mx-auto max-w-2xl px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
      <ul className="pointer-events-auto flex w-fit items-center rounded-full border border-line/70 bg-bg px-1 py-0.5 shadow-[0_4px_20px_rgba(18,18,17,0.06)]">
        {items.map(({ href, label, icon: Icon, on }) => (
          <li key={href}>
            <Link
              href={href}
              aria-label={href === "/companion/notifications" && unread ? `${label}, ${unread} new` : label}
              aria-current={on ? "page" : undefined}
              className={`relative grid h-12 w-12 place-items-center rounded-full transition-colors ${on ? "text-ink" : "text-faint hover:text-muted"}`}
            >
              <Icon size={28} weight="fill" />
              {href === "/companion/notifications" && unread > 0 && <span aria-hidden className="absolute top-2 right-2 h-2.5 w-2.5 rounded-full bg-negative ring-2 ring-bg" />}
              {/* Tapped and loading: dots under the icon. */}
              <LinkPending pending={<span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 text-ink [&_span>span]:h-1 [&_span>span]:w-1"><Dots label="Opening" /></span>} />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
