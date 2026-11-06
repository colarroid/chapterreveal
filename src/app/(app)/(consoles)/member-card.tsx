"use client";

import { MonitorUp, MonitorX } from "lucide-react";
import Link from "next/link";
import { createContext, use, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { QrCode } from "@/components/qr-code";
import type { DisplayTheme } from "@/lib/display/theme";
import { SCREEN_TAKEN, ScreenSender } from "@/lib/live/screen";
import { supabaseBrowser } from "@/lib/supabase/client";

const MESSAGE = "Scan to read this week's sermon";

interface MemberCard {
  link: string;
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
  churchName,
  screenToken,
  theme,
  children,
}: {
  link: string;
  churchId: string;
  churchName: string;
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
      canProject: !!screenToken,
      onScreen,
      project(on) {
        sender.current ??= new ScreenSender(supabaseBrowser(), churchId, screenToken);
        sender.current.theme = theme;
        void sender.current.show(on ? { kind: "qr", qr: link, label: "", lines: [], translation: "", heading: MESSAGE, message: churchName } : null);
        setOnScreen(on);
      },
    }),
    [link, churchId, churchName, screenToken, theme, onScreen],
  );
  return <Card.Provider value={value}>{children}</Card.Provider>;
}

const PILL = "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors disabled:opacity-50";

// Each console's right-hand column: what it holds, and under it the church's
// QR code for its members to scan, which can also go up on the screens. Learn
// more opens in its own tab, because leaving the console would end a service
// that's running.
export function SideColumn({ children }: { children: ReactNode }) {
  const card = use(Card);
  return (
    <div className="flex min-h-0 flex-col gap-4">
      {children}
      {card?.link && (
        <section aria-label="For church members" className="flex shrink-0 items-center gap-3 card p-3">
          <QrCode value={card.link} label="QR code for church members to sign up" className="h-[84px] w-[84px] shrink-0 rounded-md ring-1 ring-line" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-muted">For church members</p>
            <p className="mt-0.5 text-sm leading-snug font-bold">{MESSAGE}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Link href="/sermon-summaries" target="_blank" className={`${PILL} bg-surface-2 hover:bg-surface-3`}>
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
        </section>
      )}
    </div>
  );
}
