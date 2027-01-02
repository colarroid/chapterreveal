"use client";

import { useEffect } from "react";
import { MonitorOff, MonitorPlay, X } from "lucide-react";
import { Docked } from "@/components/notice-dock";

// Live went off in this console because something else put something on the
// screen: another computer, or another console on this one. Said plainly, in
// the offline notice's pill (../offline-notice.tsx), until the operator goes
// live here again or closes it: on 2026-11-18 at Harvesting Faith, Isaiah
// 6:1-4 was named and stayed in the preview, very likely because Live had
// gone off this way with only a small hint beside the switch.

export type TakenFrom = "computer" | "console";

export function LiveTakenNotice({ from, onGoLive, onDismiss }: { from: TakenFrom | null; onGoLive: () => void; onDismiss: () => void }) {
  if (!from) return null;
  return (
    // The strip lets clicks through (the sidebar's account sits under it); the notice itself takes them.
    <Docked role="alert">
      <div className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-menu py-2 pr-2 pl-3 text-sm text-ink shadow-pop ring-1 ring-line-strong">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-negative text-white">
          <MonitorOff size={15} />
        </span>
        <span>
          Live is off: {from === "computer" ? "another computer" : "another console"} took the screen.
        </span>
        <button type="button" onClick={onGoLive} className="h-8 rounded-full bg-accent-fill px-3 text-xs font-bold text-on-accent transition hover:brightness-105">
          Go live here
        </button>
        <button type="button" aria-label="Dismiss" onClick={onDismiss} className="grid h-8 w-8 place-items-center rounded-full text-muted transition hover:bg-ink/10 hover:text-ink">
          <X size={15} />
        </button>
      </div>
    </Docked>
  );
}

/** Long enough to look up from the sound desk and undo it. */
const TURNED_ON_MS = 30_000;

/** Live turned itself on for a verse the preacher named (lib/live/auto-live.ts): said for a while, with Undo. */
export function LiveTurnedOnNotice({ by, onUndo, onClose }: { by: string | null; onUndo: () => void; onClose: () => void }) {
  useEffect(() => {
    if (!by) return;
    const t = setTimeout(onClose, TURNED_ON_MS);
    return () => clearTimeout(t);
  }, [by, onClose]);
  if (!by) return null;
  return (
    <Docked>
      <div className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-menu py-2 pr-2 pl-3 text-sm text-ink shadow-pop ring-1 ring-line-strong">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent-fill text-on-accent">
          <MonitorPlay size={15} />
        </span>
        <span>Live turned on for {by}.</span>
        <button
          type="button"
          onClick={() => {
            onClose();
            onUndo();
          }}
          className="h-8 rounded-full bg-surface-3 px-3 text-xs font-bold text-ink transition hover:brightness-105"
        >
          Undo
        </button>
        <button type="button" aria-label="Dismiss" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full text-muted transition hover:bg-ink/10 hover:text-ink">
          <X size={15} />
        </button>
      </div>
    </Docked>
  );
}
