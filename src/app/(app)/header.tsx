"use client";

import { BookOpen, Church, History, LoaderCircle, LogOut, Music, Presentation, Settings, type LucideIcon } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { forgetOfflinePages } from "@/components/offline";
import { Logo } from "@/components/ui";
import { forgetBibleKey } from "@/lib/scripture/bible-crypto";
import { forgetSongs } from "@/lib/songs/store";
import { forgetLists } from "./(consoles)/kept-lists";
import { isConsolePath } from "./(consoles)/active";
import { GlidingPill } from "@/components/motion";
import { portalUrl } from "@/lib/portal";
import { markSigningOut, supabaseBrowser } from "@/lib/supabase/client";

export const HEADER_ACTIONS_ID = "header-actions";

const NAV = [
  { href: "/scriptures", label: "Scriptures", icon: BookOpen },
  { href: "/songs", label: "Song Lyrics", icon: Music },
  { href: "/slides", label: "Slides", icon: Presentation },
];

// Everything that is not a live view lives in the account menu.
const MENU = [
  { href: "/history", label: "History", icon: History },
  { href: "/settings", label: "Settings", icon: Settings },
];

// Swaps the tab's icon for a spinner from the moment it's clicked until the
// page is ready, so a click never looks ignored. Must sit inside the Link.
function NavIcon({ icon: Icon }: { icon: LucideIcon }) {
  const { pending } = useLinkStatus();
  return pending ? <LoaderCircle size={16} className="animate-spin" /> : <Icon size={16} />;
}

interface Person {
  email: string;
  firstName: string;
  lastName: string;
}

function initials({ firstName, lastName, email }: Person): string {
  const fromName = `${firstName.trim()[0] ?? ""}${lastName.trim()[0] ?? ""}`;
  return (fromName || email[0] || "?").toUpperCase();
}

// Spotify-style account button: a round avatar that opens a small menu with
// who you are, Settings, the theme switch and Sign out.
function AccountMenu({ person, churchName, isAdmin }: { person: Person; churchName: string; isAdmin: boolean }) {
  // From a console, these open in their own tabs: leaving it would
  // end a service that's running. The same tab for each, each time.
  const inConsole = isConsolePath(usePathname());
  const [open, setOpen] = useState(false);

  // Church admin: on its own address with its own sign-in, so the admin is
  // signed in there as the tab opens (api/portal/launch). If that can't be
  // done, the tab shows the platform's sign-in page, as a plain link would.
  async function openPlatform(e: React.MouseEvent<HTMLAnchorElement>) {
    setOpen(false);
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    // Opened now, in the click: a browser blocks a tab opened after waiting on the network.
    const tab = window.open("", "reedark-church");
    const res = await fetch("/api/portal/launch", { method: "POST" }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { url?: string } | null;
    const to = data?.url ?? portalUrl();
    if (tab) tab.location.href = to;
    else window.location.assign(to);
  }
  const [signingOut, setSigningOut] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const name = [person.firstName, person.lastName].filter(Boolean).join(" ");

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // Don't let the console treat this Esc as "clear the screen".
        e.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    markSigningOut();
    // This browser only: another computer at the church signed in to the
    // same account (a second laptop on the media desk) stays signed in.
    await supabaseBrowser().auth.signOut({ scope: "local" }).catch(() => {});
    forgetOfflinePages();
    forgetSongs();
    forgetLists();
    forgetBibleKey();
    // Then through the server, which clears every copy of the sign-in
    // (app/auth/signout) and goes to the sign-in page.
    // A full page load on purpose: it is a server route, not a page.
    window.location.href = "/auth/signout";
  }

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account"
        onClick={() => setOpen((o) => !o)}
        className={`grid h-9 w-9 place-items-center rounded-full bg-surface-3 text-[13px] font-bold transition hover:scale-105 active:scale-95 ${
          open ? "ring-2 ring-ink/70" : "ring-1 ring-line-strong"
        }`}
      >
        {initials(person)}
      </button>

      {open && (
        <div role="menu" className="absolute top-[calc(100%+8px)] right-0 z-50 w-72 rounded-xl bg-menu p-1.5 shadow-pop ring-1 ring-line">
          <div className="flex items-center gap-3 px-3 pt-2.5 pb-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent-fill text-sm font-bold text-on-accent">{initials(person)}</span>
            <span className="min-w-0">
              <span className="block truncate font-semibold">{name || person.email}</span>
              {name && <span className="block truncate text-sm text-muted">{person.email}</span>}
              <span className="block truncate text-xs text-faint">{churchName}</span>
            </span>
          </div>
          <div className="my-1 h-px bg-line" />
          {/* Sermons, members and the QR code: their own platform, in its own tab. */}
          {isAdmin && (
            <a href={portalUrl()} target="reedark-church" role="menuitem" onClick={openPlatform} className="flex h-10 items-center gap-3 rounded-lg px-3 text-[15px] hover:bg-ink/10">
              <Church size={17} className="text-muted" /> Church admin
            </a>
          )}
          {MENU.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              target={inConsole ? `reedark${href.replace("/", "-")}` : undefined}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex h-10 items-center gap-3 rounded-lg px-3 text-[15px] hover:bg-ink/10"
            >
              <Icon size={17} className="text-muted" /> {label}
            </Link>
          ))}
          <div className="my-1 h-px bg-line" />
          <button
            type="button"
            role="menuitem"
            onClick={signOut}
            className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-[15px] hover:bg-ink/10"
          >
            {signingOut ? <LoaderCircle size={17} className="animate-spin text-muted" /> : <LogOut size={17} className="text-muted" />}
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
      )}
    </div>
  );
}

export function AppHeader({ churchName, email, firstName, lastName, isAdmin }: { churchName: string; isAdmin: boolean } & Person) {
  const path = usePathname();
  const tabs = useRef<HTMLElement>(null);
  // Until the gliding highlight has measured, the open tab has its own.
  const [pill, setPill] = useState(false);

  return (
    <header className="flex h-16 shrink-0 items-center gap-4 px-4">
      {/* The wide logo; the mark alone where phones are tight on room. */}
      <span className="sm:hidden">
        <Logo href="/scriptures" variant="icon" className="h-[27px]" />
      </span>
      <span className="hidden sm:inline-flex">
        <Logo href="/scriptures" variant="header" className="h-[20.4px]" />
      </span>

      {/* A segmented control, 8 px corners: the open tab a raised card (one
          highlight gliding between them, after beUI's tabs), its icon green. */}
      <nav ref={tabs} className="relative flex items-center gap-0.5 rounded-[8px] bg-surface p-1 ring-1 ring-line">
        <GlidingPill onShown={setPill} activeKey={NAV.find(({ href }) => path === href || path.startsWith(`${href}/`))?.href ?? null} />
        {NAV.map(({ href, label, icon }) => {
          const active = path === href || path.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              data-pill-key={href}
              onClick={(e) => {
                // Between consoles: they're all mounted already (workspace.tsx),
                // so just change the address; no page load, nothing lost.
                if (isConsolePath(path) && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
                  e.preventDefault();
                  if (path !== href) window.history.pushState(null, "", href);
                }
              }}
              className={`relative inline-flex h-8 items-center gap-2 rounded-[6px] px-3.5 text-sm transition-colors active:scale-[0.97] ${
                active ? `font-semibold text-ink ${pill ? "" : "bg-bg shadow-card ring-1 ring-line"}` : "text-muted hover:bg-surface-2 hover:text-ink"
              }`}
            >
              <span className={`relative inline-flex items-center gap-2 [&>svg]:transition-colors ${active ? "[&>svg]:text-accent" : ""}`}>
                <NavIcon icon={icon} />
                <span className="sr-only sm:not-sr-only">{label}</span>
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="ml-auto flex items-center gap-3">
        {/* Page-specific actions (the console's End service) render in here. */}
        <div id={HEADER_ACTIONS_ID} className="flex items-center gap-3 empty:hidden" />
        <AccountMenu person={{ email, firstName, lastName }} churchName={churchName} isAdmin={isAdmin} />
      </div>
    </header>
  );
}
