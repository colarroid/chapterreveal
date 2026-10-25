"use client";

import { History, MonitorSmartphone, Settings } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { APP_NAME } from "@/lib/brand";

// The consoles are media-desk tools: a laptop or desktop with the projector
// on a second screen. On a phone (or a tablet held upright) they don't fit
// and shouldn't be run, so, as Figma's editor does, a short page takes
// their place and points to what does work there: History, Settings and
// the projector page. Decided by the screen's width (the same width at
// which the console drops to one column), not by guessing the device, so
// a tablet on its side still gets the console.

const WIDE = "(min-width: 1024px)";
const subscribe = (onChange: () => void) => {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
};

/** Whether the screen is wide enough for a console. True on the server, so a desktop never flashes the notice. */
export function useWideScreen(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(WIDE).matches, () => true);
}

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
