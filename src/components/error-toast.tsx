"use client";

import { CircleAlert, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { Docked } from "@/components/notice-dock";

/**
 * Something that went wrong, said at the bottom of the screen in the same
 * pill as "You're offline" (app/(app)/offline-notice.tsx), over whatever is
 * there, until it's closed, replaced, or 10 seconds pass (it never sits over the work for long).
 */
const SHOWN_MS = 10_000;
export function ErrorToast({ message, onClose }: { message: string; onClose: () => void }) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const t = setTimeout(() => close.current(), SHOWN_MS);
    return () => clearTimeout(t);
  }, [message]);
  return (
    <Docked role="alert">
      <div key={message} className="toast-in pointer-events-auto flex max-w-[min(640px,100%)] items-center gap-2.5 rounded-full bg-menu py-2 pr-2 pl-3 text-sm text-ink shadow-pop ring-1 ring-line-strong">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-negative text-white">
          <CircleAlert size={15} />
        </span>
        <span className="min-w-0 py-1 leading-snug">{message}</span>
        <button type="button" onClick={onClose} aria-label="Close" title="Close" className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted transition hover:bg-ink/10 hover:text-ink">
          <X size={15} />
        </button>
      </div>
    </Docked>
  );
}

/**
 * Something just done that can be taken back for a few seconds (a deleted
 * slide), in the same pill: Undo, or let it go. A thin bar shows the time
 * left; it closes itself when that's up. In the notices' dock, it stacks with an error notice instead of overlapping it.
 */
export function UndoToast({ message, seconds, onUndo, onClose }: { message: string; seconds: number; onUndo: () => void; onClose: () => void }) {
  return (
    <Docked role="status">
      <div className="toast-in pointer-events-auto relative flex max-w-[min(560px,100%)] items-center gap-3 overflow-hidden rounded-full bg-menu py-2 pr-2 pl-4 text-sm text-ink shadow-pop ring-1 ring-line-strong">
        <span className="min-w-0 truncate">{message}</span>
        <button type="button" onClick={onUndo} className="shrink-0 rounded-full bg-ink/10 px-3.5 py-1.5 text-[13px] font-semibold transition hover:bg-ink/20 active:scale-[0.96]" title="Undo (Ctrl+Z)">
          Undo
        </button>
        <button type="button" onClick={onClose} aria-label="Close" title="Close" className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted transition hover:bg-ink/10 hover:text-ink">
          <X size={15} />
        </button>
        {/* The time left to undo. */}
        <span aria-hidden className="undo-time absolute inset-x-0 bottom-0 h-0.5 origin-left bg-ink/30" style={{ animationDuration: `${seconds}s` }} />
      </div>
    </Docked>
  );
}
