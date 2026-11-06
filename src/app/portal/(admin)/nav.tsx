"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", label: "Overview" },
  { href: "/sermons", label: "Sermons" },
  { href: "/members", label: "Members" },
  { href: "/messages", label: "Messages" },
  { href: "/qr-code", label: "QR code" },
];

/** Works at both spellings of a path, since the address and the app differ: /sermons and /portal/sermons. */
export function PortalNav() {
  const path = usePathname().replace(/^\/portal/, "") || "/";
  return (
    <nav aria-label="Church admin" className="mx-auto flex w-full max-w-6xl gap-1 overflow-x-auto px-4">
      {TABS.map(({ href, label }) => {
        const active = href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`shrink-0 border-b-2 px-3 py-2.5 text-sm transition-colors ${active ? "border-accent-fill font-semibold text-ink" : "border-transparent text-muted hover:text-ink"}`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
