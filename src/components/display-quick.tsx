"use client";

import { Palette } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { DisplaySettings } from "@/lib/display/theme";
import { DisplayEditor } from "./display-editor";
import { Tooltip } from "./motion";
import { Button } from "./ui";

/**
 * The console's Design button: opens the full Design editor over the console
 * (a service carries on underneath), on this console's tab (Scripture, Song
 * Lyrics or Slides). Saved changes reach the console at once.
 */
export function DisplayQuick({
  churchId,
  kind,
  display,
  onChange,
  labelClassName = "",
  drop = "up",
}: {
  churchId: string;
  kind: keyof DisplaySettings;
  display: DisplaySettings;
  onChange: (d: DisplaySettings) => void;
  /** Lets a console hide the button's word on narrow panels (the icon and title stay). */
  labelClassName?: string;
  /** Where the button sits: "down" for a button at the top of a console (a shorter one). */
  drop?: "up" | "down";
}) {
  const [editing, setEditing] = useState(false);
  return (
    <>
      <Tooltip label="Design: background, text and transitions for the projector">
        <Button variant={editing ? "secondary" : "outline"} size="sm" className={drop === "down" ? "h-9!" : "h-10"} aria-label="Design" onClick={() => setEditing(true)}>
          <Palette size={14} /> <span className={labelClassName}>Design</span>
        </Button>
      </Tooltip>
      {editing && <EditorModal churchId={churchId} kind={kind} display={display} onClose={() => setEditing(false)} onSaved={(d) => onChange(d)} />}
    </>
  );
}

// The full editor over the console, so a running service isn't interrupted.
function EditorModal({
  churchId,
  kind,
  display,
  onClose,
  onSaved,
}: {
  churchId: string;
  kind: keyof DisplaySettings;
  display: DisplaySettings;
  onClose: () => void;
  onSaved: (d: DisplaySettings) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label="Display"
      // Esc closes the editor; it never reaches the console (where Esc blanks the projector).
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      className="dialog-in m-auto max-h-[calc(100dvh-32px)] w-[min(1180px,calc(100vw-32px))] overflow-y-auto rounded-2xl bg-bg p-0 text-ink shadow-[0_24px_64px_-16px_rgba(0,0,0,0.35),0_2px_8px_rgba(0,0,0,0.08)] ring-1 ring-line backdrop:bg-black/50 backdrop:backdrop-blur-[3px]"
    >
      <DisplayEditor churchId={churchId} display={display} initialKind={kind} variant="modal" onClose={onClose} onSaved={onSaved} />
    </dialog>
  );
}
