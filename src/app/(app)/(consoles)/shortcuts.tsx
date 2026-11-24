"use client";

import { Keyboard, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Kbd } from "@/components/ui";
import { CLEAR_SCREEN, clearScreen } from "@/lib/live/screen";
import { SIDE_BUTTON, SIDE_IDLE, SIDE_SHORTCUTS_ID, SideLabel } from "../header";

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
  { keys: ["/"], what: "Search (a verse, a song, a slide)" },
  { keys: ["0–9"], what: "Jump to that verse in the chapter", where: "Scriptures" },
  { keys: ["Backspace"], what: "Back to the verse before", where: "Scriptures" },
  { keys: ["K"], what: "Keep the verse up", where: "Scriptures" },
  { keys: ["W"], what: "Clear the song", where: "Song Lyrics" },
  { keys: ["?"], what: "This list" },
];

/**
 * Once in the workspace: the list of keys, opened with ? or the keyboard
 * button in the sidebar. (Esc or B clears the screen from any console.)
 */
export function ConsoleShortcuts() {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the sidebar's slot exists only once the page is in the browser
  useEffect(() => setSlot(document.getElementById(SIDE_SHORTCUTS_ID)), []);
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
          <button type="button" onClick={() => setOpen(true)} aria-label="Keyboard shortcuts (?)" className={`${SIDE_BUTTON} ${SIDE_IDLE}`}>
            <Keyboard size={18} />
            <SideLabel icon={<Keyboard size={18} />} label="Shortcuts" />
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
        className="dialog-in m-auto w-[min(560px,calc(100vw-32px))] rounded-2xl bg-menu p-0 text-ink shadow-[0_24px_64px_-16px_rgba(0,0,0,0.35),0_2px_8px_rgba(0,0,0,0.08)] ring-1 ring-line backdrop:bg-black/40 backdrop:backdrop-blur-[3px]"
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
