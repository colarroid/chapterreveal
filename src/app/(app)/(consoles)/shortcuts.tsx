"use client";

import { Keyboard, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Kbd } from "@/components/ui";
import { CLEAR_SCREEN, clearScreen, contentUp } from "@/lib/live/screen";
import { useLiveValue } from "@/lib/live/live-value";
import { HEADER_ACTIONS_ID } from "../header";

// The keys, the same in Scriptures, Song Lyrics and Slides, so an operator
// moving between them never has to think, and a presenter remote (Page
// Down, Page Up, Space, B) works in all three. Each console answers them in
// its own handler; these say which key is which.

/** Next verse, slide or line: arrows, and what a presenter remote sends. */
export const isNextKey = (key: string) => key === "ArrowRight" || key === "ArrowDown" || key === "PageDown" || key === " ";
export const isPrevKey = (key: string) => key === "ArrowLeft" || key === "ArrowUp" || key === "PageUp";
/** Off the screen, the background stays: Esc, and B (a remote's blank key). */
export const isClearKey = (key: string) => key === "Escape" || key === "b" || key === "B";

export { CLEAR_SCREEN, clearScreen };

const OPEN_HELP = "reedark:shortcuts";
export const openShortcuts = () => window.dispatchEvent(new Event(OPEN_HELP));

const ROWS: { keys: string[]; what: string; where?: string }[] = [
  { keys: ["→", "↓", "Page Down", "Space"], what: "Next verse or slide" },
  { keys: ["←", "↑", "Page Up"], what: "Previous verse or slide" },
  { keys: ["Esc", "B"], what: "Clear the screen (the background stays), from any console" },
  { keys: ["Enter"], what: "Put it back up" },
  { keys: ["L"], what: "Live on or off" },
  { keys: ["A"], what: "Auto (Scriptures) or Follow (Song Lyrics) on or off", where: "Scriptures, Song Lyrics" },
  { keys: ["Alt", "1–9"], what: "Show a suggestion card", where: "Scriptures, Song Lyrics" },
  { keys: ["/"], what: "Find a verse", where: "Scriptures" },
  { keys: ["0–9"], what: "Jump to that verse in the chapter", where: "Scriptures" },
  { keys: ["Backspace"], what: "Back to the verse before", where: "Scriptures" },
  { keys: ["K"], what: "Keep the verse up", where: "Scriptures" },
  { keys: ["W"], what: "Clear the song", where: "Song Lyrics" },
  { keys: ["?"], what: "This list" },
];

/**
 * Once in the workspace: the list of keys (opened with ?), and Clear
 * screen in the header while anything from this computer is on the screen,
 * working from whichever console is open.
 */
export function ConsoleShortcuts() {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const up = useLiveValue(contentUp);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the header's slot exists only once the page is in the browser
  useEffect(() => setSlot(document.getElementById(HEADER_ACTIONS_ID)), []);
  useEffect(() => {
    const show = () => setOpen(true);
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== "?" || e.ctrlKey || e.metaKey || e.altKey || t.closest("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      setOpen((v) => !v);
    };
    window.addEventListener(OPEN_HELP, show);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(OPEN_HELP, show);
      window.removeEventListener("keydown", onKey);
    };
  }, []);
  useEffect(() => {
    const d = dialog.current;
    if (open && d && !d.open) d.showModal();
    if (!open && d?.open) d.close();
  }, [open]);

  return (
    <>
      {slot &&
        createPortal(
          <button type="button" onClick={() => setOpen(true)} aria-label="Keyboard shortcuts (?)" title="Keyboard shortcuts (?)" className="grid h-8 w-8 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-ink">
            <Keyboard size={16} />
          </button>,
          slot,
        )}
      {slot &&
        up &&
        createPortal(
          <button
            type="button"
            onClick={clearScreen}
            title="Clear the screen: the words come off, the background stays (Esc)"
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-surface-2 px-3 text-xs font-bold text-muted transition hover:bg-negative/10 hover:text-negative active:scale-[0.97]"
          >
            <X size={13} /> Clear screen
          </button>,
          slot,
        )}
      <dialog
        ref={dialog}
        aria-label="Keyboard shortcuts"
        onClose={() => setOpen(false)}
        // Esc closes the list; it never reaches the console (where it clears the screen).
        onKeyDown={(e) => e.stopPropagation()}
        onClick={(e) => e.target === dialog.current && setOpen(false)}
        className="m-auto w-[min(560px,calc(100vw-32px))] rounded-xl bg-menu p-0 text-ink shadow-pop ring-1 ring-line backdrop:bg-black/50"
      >
        <div className="flex items-center gap-2 px-5 pt-4 pb-2">
          <Keyboard size={18} className="text-muted" />
          <h2 className="flex-1 font-bold">Keyboard shortcuts</h2>
          <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-ink">
            <X size={16} />
          </button>
        </div>
        <p className="px-5 text-sm text-muted">The same in Scriptures, Song Lyrics and Slides. A presenter remote works in all three.</p>
        <ul className="mt-3 max-h-[70vh] overflow-y-auto px-5 pb-5 text-sm">
          {ROWS.map((r) => (
            <li key={r.what} className="flex items-start gap-3 border-t border-line py-2.5 first:border-t-0">
              <span className="flex w-44 shrink-0 flex-wrap gap-1">
                {r.keys.map((k) => (
                  <Kbd key={k}>{k}</Kbd>
                ))}
              </span>
              <span className="min-w-0 flex-1">
                {r.what}
                {r.where && <span className="block text-xs text-faint">{r.where}</span>}
              </span>
            </li>
          ))}
        </ul>
      </dialog>
    </>
  );
}
