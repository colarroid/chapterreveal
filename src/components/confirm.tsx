"use client";

import { TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

// A styled confirm, in place of the browser's confirm() box:
//   if (!(await confirmDialog({ title: "Delete this song?", confirmLabel: "Delete", danger: true }))) return;
// <ConfirmHost /> sits once in the root layout and shows whichever is asked.

export interface ConfirmOptions {
  title: string;
  body?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red confirm button, and Cancel takes the focus so Enter can't destroy anything. */
  danger?: boolean;
}

interface Pending extends ConfirmOptions {
  resolve: (ok: boolean) => void;
}

let current: Pending | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  // A second request while one is open answers the first with "no".
  current?.resolve(false);
  return new Promise((resolve) => {
    current = { ...options, resolve };
    emit();
  });
}

function settle(ok: boolean) {
  const p = current;
  current = null;
  emit();
  p?.resolve(ok);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** An answer button: compact, in normal case. */
const ANSWER =
  "inline-flex h-9 items-center justify-center rounded-lg px-4 text-sm font-medium transition outline-none focus-visible:ring-2 focus-visible:ring-ink/60 focus-visible:ring-offset-2 focus-visible:ring-offset-menu active:scale-[0.98]";

export function ConfirmHost() {
  const pending = useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
  // Keep the last request on screen while the dialog closes.
  const [shown, setShown] = useState<Pending | null>(null);
  if (pending && pending !== shown) setShown(pending);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (pending) {
      if (!d.open) d.showModal();
    } else if (d.open) d.close();
  }, [pending]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="confirm-title"
      // Esc: the browser closes the dialog; count it as "no".
      onCancel={(e) => {
        e.preventDefault();
        settle(false);
      }}
      // Keys answer the dialog only, never the page behind it (Esc there blanks the projector).
      onKeyDown={(e) => e.stopPropagation()}
      // A click on the dimmed backdrop lands on the dialog element itself.
      onClick={(e) => {
        if (e.target === e.currentTarget) settle(false);
      }}
      className="dialog-in m-auto w-[min(440px,calc(100vw-32px))] overflow-hidden rounded-2xl bg-menu p-0 text-ink shadow-[0_24px_64px_-16px_rgba(0,0,0,0.35),0_2px_8px_rgba(0,0,0,0.08)] ring-1 ring-line backdrop:bg-black/40 backdrop:backdrop-blur-[3px]"
    >
      {shown && (
        <>
          <div className="flex items-start gap-3.5 px-6 pt-6 pb-5">
            {shown.danger && (
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-negative/10 text-negative ring-1 ring-negative/15">
                <TriangleAlert size={17} strokeWidth={2.2} />
              </span>
            )}
            <div className="min-w-0 pt-0.5">
              <h2 id="confirm-title" className="text-[17px] leading-snug font-semibold tracking-[-0.01em] break-words">
                {shown.title}
              </h2>
              {shown.body && <p className="mt-1.5 text-sm leading-relaxed text-muted">{shown.body}</p>}
            </div>
          </div>
          {/* The answers, in a quiet strip: stacked on a phone, side by side from a tablet up. */}
          <div className="flex flex-col-reverse gap-2 border-t border-line bg-surface-2/60 px-6 py-4 sm:flex-row sm:justify-end">
            <button type="button" autoFocus={shown.danger} onClick={() => settle(false)} className={`${ANSWER} bg-menu text-ink ring-1 ring-line-strong hover:bg-surface-2`}>
              {shown.cancelLabel ?? "Cancel"}
            </button>
            <button
              type="button"
              autoFocus={!shown.danger}
              onClick={() => settle(true)}
              className={`${ANSWER} ${shown.danger ? "bg-[#d23744] text-white hover:bg-[#bf2f3c]" : "bg-ink text-bg hover:opacity-90"}`}
            >
              {shown.confirmLabel ?? "OK"}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
