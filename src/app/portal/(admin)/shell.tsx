"use client";

import { Compass, LogOut, MessageSquare, QrCode, ScrollText, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Logo } from "@/components/ui";
import { LaunchConsole } from "./launch-console";

// The frame of the church's admin platform: a fixed sidebar with numbered
// pages on a computer, a row of tabs along the foot on a phone. The console
// doesn't run on a phone, so Launch console is only offered with the sidebar.

const PAGES: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/", label: "Overview", icon: Compass },
  { href: "/sermons", label: "Sermons", icon: ScrollText },
  { href: "/members", label: "Members", icon: Users },
  { href: "/messages", label: "Messages", icon: MessageSquare },
  { href: "/qr-code", label: "QR code", icon: QrCode },
];

/** The church's first letter, in place of a picture. */
function Badge({ name }: { name: string }) {
  return (
    <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#06371d] text-[15px] font-semibold text-white">
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

function Who({ name }: { name: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Badge name={name} />
      <div className="min-w-0">
        <p className="truncate text-sm leading-4 font-semibold text-ink">{name}</p>
        <p className="mt-1 text-sm leading-4 text-muted">Church admin</p>
      </div>
    </div>
  );
}

export function PortalShell({ churchName, children }: { churchName: string; children: React.ReactNode }) {
  const router = useRouter();
  // Works at both spellings of a path, since the address and the app differ: /sermons and /portal/sermons.
  const path = usePathname().replace(/^\/portal/, "") || "/";
  const isOn = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

  // The numbers beside each page in the sidebar: press one to go there, unless typing.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const at = e.target as HTMLElement | null;
      if (at?.closest("input, textarea, select, [contenteditable='true'], [role='dialog']")) return;
      const page = PAGES[Number(e.key) - 1];
      if (page) router.push(page.href);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col overflow-y-auto border-r border-line bg-surface p-4 lg:flex">
        <div className="pt-2 pb-6">
          <Who name={churchName} />
        </div>
        <nav aria-label="Church admin">
          <ul className="space-y-1">
            {PAGES.map(({ href, label, icon: Icon }, i) => {
              const on = isOn(href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={on ? "page" : undefined}
                    className={`flex h-10 items-center gap-2.5 rounded-md px-2 text-sm leading-6 tracking-[-0.02em] transition-colors ${
                      on ? "bg-surface-2 font-semibold text-ink shadow-[0_1px_3px_rgba(0,0,0,0.03)]" : "font-medium text-muted hover:bg-surface-2 hover:text-ink"
                    }`}
                  >
                    <Icon size={17} strokeWidth={on ? 2.25 : 1.75} aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{label}</span>
                    <kbd aria-hidden className={`grid h-5 w-5 place-items-center rounded-[4px] border border-line bg-bg font-sans text-xs font-medium ${on ? "text-ink" : "text-muted"}`}>
                      {i + 1}
                    </kbd>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="mt-auto space-y-3 pt-6">
          <LaunchConsole />
          <div className="flex items-center justify-between gap-3 px-2">
            <Logo href="/" variant="header" className="h-[16px]" />
            <a href="/auth/signout" className="text-[13px] font-medium text-muted transition-colors hover:text-ink">
              Sign out
            </a>
          </div>
        </div>
      </aside>

      <header className="flex items-center justify-between gap-3 px-5 pt-5 lg:hidden">
        <Who name={churchName} />
        <a href="/auth/signout" aria-label="Sign out" className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-line bg-surface text-muted transition-colors hover:text-ink">
          <LogOut size={17} aria-hidden />
        </a>
      </header>

      <div className="lg:pl-60">{children}</div>

      <nav aria-label="Church admin" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        <ul className="flex gap-1 px-2 py-2">
          {PAGES.map(({ href, label, icon: Icon }) => {
            const on = isOn(href);
            return (
              <li key={href} className="min-w-0 flex-1">
                <Link
                  href={href}
                  aria-current={on ? "page" : undefined}
                  className={`flex h-14 flex-col items-center justify-center gap-1 rounded-md text-[11px] leading-4 transition-colors ${
                    on ? "bg-surface-2 font-semibold text-ink shadow-[0_1px_3px_rgba(0,0,0,0.03)]" : "font-medium text-muted"
                  }`}
                >
                  <Icon size={18} strokeWidth={on ? 2.25 : 1.75} aria-hidden />
                  <span className="max-w-full truncate">{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
