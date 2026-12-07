"use client";

import { History, MonitorSmartphone, Settings } from "lucide-react";
import Link from "next/link";
import { APP_NAME } from "@/lib/brand";

// The consoles are media-desk tools: a laptop or desktop with the projector
// on a second screen. On a phone (or a tablet held upright) they don't fit
// and shouldn't be run, so, as Figma's editor does, a short page takes
// their place and points to what does work there: History, Settings and
// the projector page. Decided by the window's size (and, under 1024 wide,
// a mouse), not by guessing the device, so a tablet on its side and a
// computer's half-screen window still get the console.

/**
 * Wide enough for a console. Read on the client only, once the page is up
 * (workspace.tsx). A screen 1024 wide (a tablet on its side, a laptop), or
 * a computer's window from 640 wide and 480 tall: half a screen, when the
 * console shares it with another app (split screen), and the console keeps
 * its two columns down to there. Phones (a touch screen, not a mouse) stay
 * on the short page, upright or on their side.
 */
export const WIDE_SCREEN = "(min-width: 1024px), (min-width: 640px) and (min-height: 480px) and (pointer: fine)";

export function DeskOnly() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-8">
      <div className="w-full max-w-sm card p-6 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-surface-2 text-muted">
          <MonitorSmartphone size={24} />
        </span>
        <h1 className="mt-4 text-lg font-bold">{APP_NAME} runs on a computer</h1>
        <p className="mt-1 text-sm leading-snug text-muted">
          The Scriptures, Song Lyrics and Slides consoles are built for the media desk: a laptop or desktop in Chrome or Edge, with the projector on a second screen. They don&apos;t
          fit on a phone.
        </p>
        <p className="mt-3 text-sm leading-snug text-muted">On this screen you can still look back at services and change settings, and the projector page works anywhere.</p>
        <div className="mt-5 flex justify-center gap-2">
          <Link href="/history" className="label-caps inline-flex h-11 items-center gap-2 rounded-full bg-surface-2 px-5 text-xs text-ink transition hover:bg-surface-3">
            <History size={15} /> History
          </Link>
          <Link href="/settings" className="label-caps inline-flex h-11 items-center gap-2 rounded-full bg-surface-2 px-5 text-xs text-ink transition hover:bg-surface-3">
            <Settings size={15} /> Settings
          </Link>
        </div>
      </div>
    </main>
  );
}
