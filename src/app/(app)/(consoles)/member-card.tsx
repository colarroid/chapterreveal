"use client";

import { MonitorUp, MonitorX } from "lucide-react";
import Link from "next/link";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { QrCode } from "@/components/qr-code";
import type { DisplayTheme } from "@/lib/display/theme";
import type { Slide } from "@/lib/scripture/bible";
import { QR_CAPTION, QR_HEADING, qrTheme } from "@/lib/live/member-qr";
import { SCREEN_TAKEN, ScreenSender } from "@/lib/live/screen";
import { supabaseBrowser } from "@/lib/supabase/client";
import { HelpCards } from "./help-cards";
import { onSite } from "@/lib/app-host";

// True whenever it's shown: a summary reaches members once the pastor approves it, often days after the service.
const MESSAGE = "Scan to read our sermons on your phone";

/**
 * Project and Take off, handed to the console open now (Scriptures, Song
 * Lyrics or Slides), which shows the QR code in its preview, goes Live, and puts back
 * what it had when it comes off. `handled` is set by the console that took it.
 */
const QR_PROJECT = "reedark:qr-project";
interface QrProject {
  on: boolean;
  slide: Slide;
  handled: boolean;
}

/**
 * For a console: the QR code it has on screen for the member card, if any.
 * `take` puts it up (Live on); `give` puts back what was there. `drop` is for
 * when the operator puts something else up: the code is no longer showing,
 * and nothing is put back.
 */
export function useMemberQr(active: boolean, take: (slide: Slide) => void, give: () => void): { qr: Slide | null; drop: () => void } {
  const [qr, setQr] = useState<Slide | null>(null);
  const holding = useRef(false);
  useEffect(() => {
    const onProject = (e: Event) => {
      const d = (e as CustomEvent<QrProject>).detail;
      // Project goes to the console open now; Take off to the one that has it up, open or not.
      if (d.on ? !active || d.handled : !holding.current) return;
      d.handled = true;
      holding.current = d.on;
      if (d.on) {
        take(d.slide);
        setQr(d.slide);
        setUpHere(d.slide);
      } else {
        setQr(null);
        setUpHere(null);
        give();
      }
    };
    window.addEventListener(QR_PROJECT, onProject);
    return () => window.removeEventListener(QR_PROJECT, onProject);
  }, [active, take, give]);
  const drop = useCallback(() => {
    if (holding.current) setUpHere(null);
    holding.current = false;
    setQr(null);
  }, []);
  return { qr, drop };
}

// Any slide put up the same way, from a card over whichever console is open
// (offer-card.tsx): that console shows it in its preview, goes Live, and
// whatever it puts up next takes its place.
let upHere: Slide | null = null;
/** Who has the screen, as last told (lib/live/screen.ts): another console or computer taking it takes this off. */
let taker: unknown = null;
if (typeof window !== "undefined")
  window.addEventListener(SCREEN_TAKEN, (e) => {
    const by = (e as CustomEvent).detail;
    if (upHere && taker !== null && by !== taker) setUpHere(null);
    taker = by;
  });
const upListeners = new Set<() => void>();
const setUpHere = (s: Slide | null) => {
  if (upHere === s) return;
  upHere = s;
  upListeners.forEach((l) => l());
};

/** Puts a slide up from the console open now. False: none could take it. */
export function putUpHere(slide: Slide): boolean {
  const detail: QrProject = { on: true, slide, handled: false };
  window.dispatchEvent(new CustomEvent(QR_PROJECT, { detail }));
  return detail.handled;
}

/** Takes it off, and puts back what was there. */
export function takeOffHere() {
  if (upHere) window.dispatchEvent(new CustomEvent(QR_PROJECT, { detail: { on: false, slide: upHere, handled: false } satisfies QrProject }));
}

/** What's up this way now, if anything. */
export const useUpHere = () =>
  useSyncExternalStore(
    (l) => {
      upListeners.add(l);
      return () => upListeners.delete(l);
    },
    () => upHere,
    () => null,
  );

interface MemberCard {
  link: string;
  churchId: string;
  userId: string;
  canProject: boolean;
  onScreen: boolean;
  project: (on: boolean) => void;
}

const Card = createContext<MemberCard | null>(null);

// Shared by the three consoles, so the button says the same on each tab. The
// connection to the screens opens the first time it's pressed.
export function MemberCardProvider({
  link,
  churchId,
  userId,
  screenToken,
  theme,
  children,
}: {
  link: string;
  churchId: string;
  userId: string;
  screenToken: string;
  theme: DisplayTheme;
  children: ReactNode;
}) {
  const [onScreen, setOnScreen] = useState(false);
  const sender = useRef<ScreenSender | null>(null);

  // Anything else put on the screen has replaced the QR code.
  useEffect(() => {
    const onTaken = (e: Event) => {
      if ((e as CustomEvent).detail !== sender.current) setOnScreen(false);
    };
    window.addEventListener(SCREEN_TAKEN, onTaken);
    return () => {
      window.removeEventListener(SCREEN_TAKEN, onTaken);
      sender.current?.close();
      sender.current = null;
    };
  }, []);

  const value = useMemo<MemberCard>(
    () => ({
      link,
      churchId,
      userId,
      canProject: !!screenToken,
      onScreen,
      project(on) {
        const slide: Slide = { kind: "qr", qr: link, label: "", lines: [], translation: "", heading: QR_HEADING, caption: QR_CAPTION, theme: qrTheme(theme) };
        // The console open now takes it, so its preview shows what's on screen.
        const detail: QrProject = { on, slide, handled: false };
        window.dispatchEvent(new CustomEvent(QR_PROJECT, { detail }));
        if (!detail.handled) {
          sender.current ??= new ScreenSender(supabaseBrowser(), churchId, screenToken);
          sender.current.theme = theme;
          void sender.current.show(on ? slide : null);
        }
        setOnScreen(on);
      },
    }),
    [link, churchId, userId, screenToken, theme, onScreen],
  );
  return <Card.Provider value={value}>{children}</Card.Provider>;
}

const PILL = "touch-hit inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors disabled:opacity-50";

// Each console's right-hand column: what it holds, and under it a few cards
// in turn (help-cards.tsx): the church's QR code for its members to scan,
// which can also go up on the screens, and "Help ReedArk improve"; with a
// WhatsApp chat with the ReedArk team. Learn more opens in its own tab,
// because leaving the console would end a service that's running.
export function SideColumn({ children }: { children: ReactNode }) {
  const card = use(Card);
  const members = card?.link ? (
    <div className="flex items-center gap-3">
      <QrCode value={card.link} label="QR code for church members to sign up" className="h-[84px] w-[84px] shrink-0 rounded-md ring-1 ring-line" />
      <div className="min-w-0">
        <p className="text-xs font-semibold text-muted">For church members</p>
        <p className="mt-0.5 text-sm leading-snug font-bold">{MESSAGE}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Link href={onSite("/your-companion")} target="_blank" className={`${PILL} bg-surface-2 hover:bg-surface-3`}>
            Learn more
          </Link>
          <button
            type="button"
            disabled={!card.canProject}
            aria-pressed={card.onScreen}
            onClick={() => card.project(!card.onScreen)}
            className={`${PILL} ${card.onScreen ? "bg-accent-fill text-on-accent" : "bg-surface-2 hover:bg-surface-3"}`}
          >
            {card.onScreen ? <MonitorX size={13} /> : <MonitorUp size={13} />} {card.onScreen ? "Take off" : "Project"}
          </button>
        </div>
      </div>
    </div>
  ) : null;
  return (
    <div className="flex min-h-0 flex-col gap-4">
      {children}
      {/* Not in a narrow window (split screen): the console keeps the room. */}
      {card && (
        <div className="hidden lg:contents">
          <HelpCards memberCard={members} churchId={card.churchId} userId={card.userId} />
        </div>
      )}
    </div>
  );
}
