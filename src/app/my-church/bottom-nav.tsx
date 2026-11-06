"use client";

import { BookmarkSimple, GearSix, House, type Icon } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS: { href: string; label: string; icon: Icon; active: (path: string) => boolean }[] = [
  { href: "/my-church/saved", label: "Saved", icon: BookmarkSimple, active: (p) => p === "/my-church/saved" },
  { href: "/my-church/settings", label: "Settings", icon: GearSix, active: (p) => p === "/my-church/settings" },
];
const HOME = { href: "/my-church", label: "Home", icon: House };

// Along the foot of a member's pages: solid icons with no words, the open one
// dark. Home is lit on a sermon too, as that's where they came from.
export function BottomNav() {
  const path = usePathname();
  const onTab = TABS.some((t) => t.active(path));
  const items = [{ ...HOME, on: !onTab }, ...TABS.map((t) => ({ ...t, on: t.active(path) }))];
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex w-full max-w-2xl items-center gap-2 px-3 py-2">
        {items.map(({ href, label, icon: Icon, on }) => (
          <li key={href}>
            <Link
              href={href}
              aria-label={label}
              aria-current={on ? "page" : undefined}
              className={`grid h-12 w-12 place-items-center rounded-full transition-colors ${on ? "text-ink" : "text-faint hover:text-muted"}`}
            >
              <Icon size={28} weight="fill" />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
