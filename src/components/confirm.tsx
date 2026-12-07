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

/** An answer button: a compact pill that gives a little as it's pressed. */
const ANSWER =
  "inline-flex h-9 items-center justify-center rounded-full px-4 text-[13px] font-semibold transition-[transform,background-color,opacity] duration-150 ease-out outline-none select-none focus-visible:ring-2 focus-visible:ring-ink/60 focus-visible:ring-offset-2 focus-visible:ring-offset-menu active:scale-[0.96]";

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
      aria-describedby={shown?.body ? "confirm-body" : undefined}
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
      className="dialog-in modal-surface m-auto w-[min(420px,calc(100vw-32px))] overflow-hidden p-0"
    >
      {shown && (
        <div className="p-5">
          <div className="flex items-start gap-3.5">
            {shown.danger && (
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-negative/12 text-negative-ink">
                <TriangleAlert size={18} strokeWidth={2.2} />
              </span>
            )}
            <div className="min-w-0 pt-0.5">
              <h2 id="confirm-title" className="text-[15px] leading-snug font-semibold tracking-[-0.01em] break-words">
                {shown.title}
              </h2>
              {shown.body && (
                <p id="confirm-body" className="mt-1 text-[13px] leading-relaxed text-muted">
                  {shown.body}
                </p>
              )}
            </div>
          </div>
          {/* The answers: stacked on a phone, side by side from a tablet up. */}
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" autoFocus={shown.danger} onClick={() => settle(false)} className={`${ANSWER} bg-surface-2 text-ink ring-1 ring-line hover:bg-surface-3`}>
              {shown.cancelLabel ?? "Cancel"}
            </button>
            <button
              type="button"
              autoFocus={!shown.danger}
              onClick={() => settle(true)}
              className={`${ANSWER} ${shown.danger ? "bg-[#d23744] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] hover:bg-[#bf2f3c]" : "bg-ink text-bg hover:opacity-90"}`}
            >
              {shown.confirmLabel ?? "OK"}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
