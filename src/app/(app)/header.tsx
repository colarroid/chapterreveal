"use client";

import { BookOpen, Church, GalleryVerticalEnd, History, LoaderCircle, LogOut, MessageCircle, Music, Settings } from "lucide-react";
import type { ComponentType } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { forgetOfflinePages } from "@/components/offline";
import { BrandLogo } from "@/components/brand-logo";
import { APP_NAME, WHATSAPP } from "@/lib/brand";
import { forgetBibleKey } from "@/lib/scripture/bible-crypto";
import { forgetSongs } from "@/lib/songs/store";
import { forgetLists } from "./(consoles)/kept-lists";
import { isConsolePath } from "./(consoles)/active";
import { portalUrl } from "@/lib/portal";
import { markSigningOut, supabaseBrowser } from "@/lib/supabase/client";

/** The sidebar's place for buttons seen from every console: taking a scrolling announcement down (slides.tsx). */
export const SIDE_ACTIONS_ID = "side-actions";
/** The sidebar's place for the keyboard shortcuts button, just above the account (shortcuts.tsx). */
export const SIDE_SHORTCUTS_ID = "side-shortcuts";

/**
 * What a sidebar button shows on hover (and keyboard focus): itself opened
 * out over the page into a black pill, its icon and its name in large type.
 * Sits inside the button (SIDE_BUTTON is its group); revealed from the
 * button's own circle outwards, and rolls back into it as the mouse leaves
 * (solid until it's back in the circle, then fading). It takes the mouse: moving onto the name
 * keeps it open, and a click on it is a click on the button. Closed, its
 * clip keeps it to the button's circle, so it never catches a click meant
 * for the page beside it.
 */
export function SideLabel({ icon, label, danger = false }: { icon: ReactNode; label: string; danger?: boolean }) {
  return (
    <span
      aria-hidden
      className={`absolute top-0 left-0 z-10 flex h-11 cursor-pointer items-center gap-3 rounded-full pr-6 pl-[13px] font-mono text-[12px] font-medium tracking-[0.06em] whitespace-nowrap uppercase opacity-0 shadow-pop [clip-path:inset(0_calc(100%-44px)_0_0_round_22px)] [transition:clip-path_220ms_cubic-bezier(0.4,0,0.2,1),opacity_90ms_linear_200ms] group-hover:opacity-100 group-hover:[clip-path:inset(0_0_0_0_round_22px)] group-hover:[transition:clip-path_220ms_cubic-bezier(0.2,0,0,1),opacity_0ms] group-focus-visible:opacity-100 group-focus-visible:[clip-path:inset(0_0_0_0_round_22px)] group-focus-visible:[transition:clip-path_220ms_cubic-bezier(0.2,0,0,1),opacity_0ms] motion-reduce:transition-none ${
        danger ? "bg-negative text-white" : "bg-ink text-bg"
      }`}
    >
      {icon}
      {label}
    </span>
  );
}

/** A round sidebar button: white on the page, the open console filled black. */
export const SIDE_BUTTON = "group relative grid h-11 w-11 place-items-center rounded-full transition active:scale-[0.95]";
export const SIDE_IDLE = "bg-bg text-ink shadow-card ring-1 ring-line hover:bg-surface-2";

/** From one console button to the next: its height (44) and the gap (10). */
const NAV_STEP = 54;

const NAV = [
  { href: "/scriptures", label: "Scriptures", icon: BookOpen },
  { href: "/songs", label: "Song Lyrics", icon: Music },
  { href: "/slides", label: "Slides", icon: GalleryVerticalEnd },
];

// Everything that is not a live view lives in the account menu.
const MENU = [
  { href: "/history", label: "History", icon: History },
  { href: "/settings", label: "Settings", icon: Settings },
];

// Swaps the tab's icon for a spinner from the moment it's clicked until the
// page is ready, so a click never looks ignored. Must sit inside the Link.
function NavIcon({ icon: Icon, size = 16 }: { icon: ComponentType<{ size?: number }>; size?: number }) {
  const { pending } = useLinkStatus();
  return pending ? <LoaderCircle size={size} className="animate-spin" /> : <Icon size={size} />;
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
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- see above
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
        className={`grid h-11 w-11 place-items-center rounded-full bg-surface-3 font-mono text-[12px] font-medium tracking-[0.04em] transition hover:scale-105 active:scale-95 ${
          open ? "ring-2 ring-ink/70" : "ring-1 ring-line-strong"
        }`}
      >
        {initials(person)}
      </button>

      {open && (
        <div role="menu" className="absolute bottom-0 left-[calc(100%+10px)] z-50 w-72 rounded-xl bg-menu p-1.5 shadow-pop ring-1 ring-line">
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
          {/* History and Settings always in their own tab (the same one each time), never in place of the console:
              opened here, before the menu closes (a link removed mid-click loses its target and opens in this tab). */}
          {MENU.map(({ href, label, icon: Icon }) => (
            <a
              key={href}
              href={href}
              target={`reedark${href.replace("/", "-")}`}
              role="menuitem"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                e.preventDefault();
                window.open(href, `reedark${href.replace("/", "-")}`)?.focus();
                setOpen(false);
              }}
              className="flex h-10 items-center gap-3 rounded-lg px-3 text-[15px] hover:bg-ink/10"
            >
              <Icon size={17} className="text-muted" /> {label}
            </a>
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

/**
 * The app's one bar, down the left side the full height of the window: the
 * logo mark at the top; Scriptures, Song Lyrics and Slides as round icons,
 * each one's name beside it on hover (and on keyboard focus), the open one
 * filled black; and at the bottom a running service's End button, the
 * keyboard shortcuts and the account.
 */
export function AppSidebar({ churchName, email, firstName, lastName, isAdmin }: { churchName: string; isAdmin: boolean } & Person) {
  const path = usePathname();
  return (
    <aside className="sticky top-0 z-40 flex h-dvh w-[76px] shrink-0 flex-col items-center py-4">
      <Link href="/scriptures" aria-label={`${APP_NAME} home`} className="grid h-12 w-12 place-items-center">
        <BrandLogo className="h-[26px]" mark />
      </Link>

      <nav aria-label="Consoles" className="relative my-auto flex flex-col items-center gap-2.5 py-6">
        {/* The open console's highlight: one dark pill that glides to the button chosen, over the others. */}
        {(() => {
          const at = NAV.findIndex(({ href }) => path === href || path.startsWith(`${href}/`));
          return (
            <span
              aria-hidden
              className="pointer-events-none absolute top-6 left-1/2 z-10 h-11 w-11 rounded-full bg-ink shadow-card transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
              style={{ transform: `translate(-50%, ${Math.max(0, at) * NAV_STEP}px)`, opacity: at < 0 ? 0 : 1 }}
            />
          );
        })()}
        {NAV.map(({ href, label, icon }) => {
          const active = path === href || path.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              aria-label={label}
              aria-current={active ? "page" : undefined}
              onClick={(e) => {
                // Between consoles: they're all mounted already (workspace.tsx),
                // so just change the address; no page load, nothing lost.
                if (isConsolePath(path) && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
                  e.preventDefault();
                  if (path !== href) window.history.pushState(null, "", href);
                }
              }}
              // The open one is see-through over the gliding pill; its icon turns light as the pill arrives.
              className={`${SIDE_BUTTON} duration-300 ${active ? "z-20 bg-transparent text-bg" : SIDE_IDLE}`}
              // Its background changes at once (the pill does the moving); only the icon's colour fades.
              style={{ transitionProperty: "color, transform" }}
            >
              <NavIcon icon={icon} size={18} />
              <SideLabel icon={<NavIcon icon={icon} size={18} />} label={label} />
            </Link>
          );
        })}
      </nav>

      <div className="flex flex-col items-center gap-2.5">
        {/* Taking a scrolling announcement down (slides.tsx), then the keys list (shortcuts.tsx). */}
        <div id={SIDE_ACTIONS_ID} className="flex flex-col items-center gap-2.5 empty:hidden" />
        <div id={SIDE_SHORTCUTS_ID} className="flex flex-col items-center empty:hidden" />
        {/* Get help, in a narrow window (split screen): the help card beside the consoles is hidden there (member-card.tsx). */}
        {isConsolePath(path) && WHATSAPP && (
          <a
            href={`https://wa.me/${WHATSAPP.replace(/\D/g, "")}?text=${encodeURIComponent(`Hi ${APP_NAME}, I need help with`)}`}
            target="_blank"
            rel="noopener"
            aria-label="Get help"
            className={`${SIDE_BUTTON} ${SIDE_IDLE} lg:hidden`}
          >
            <MessageCircle size={18} className="fill-[#25d366] text-[#25d366]" />
            <SideLabel icon={<MessageCircle size={18} className="fill-[#25d366] text-[#25d366]" />} label="Get help" />
          </a>
        )}
        <AccountMenu person={{ email, firstName, lastName }} churchName={churchName} isAdmin={isAdmin} />
      </div>
    </aside>
  );
}
