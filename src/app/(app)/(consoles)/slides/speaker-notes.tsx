"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { MAX_NOTES } from "@/lib/slides/canvas";

/**
 * A slide's speaker notes: for whoever presents it, here in the console,
 * never on a screen. One slim line until it's opened (open from the start on
 * a slide that has some; closed, it shows them in a line).
 */
export function SpeakerNotes({ value, onChange }: { value: string; onChange: (notes: string) => void }) {
  const [open, setOpen] = useState(() => !!value.trim());
  const line = value.replace(/\s+/g, " ").trim();
  return (
    <section aria-label="Speaker notes" className="shrink-0 rounded-lg bg-surface-2 px-3 py-1.5">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex h-7 w-full items-center gap-2 text-left text-[13px]">
        <span className="font-semibold">Speaker notes</span>
        <span className="min-w-0 truncate text-xs text-muted">{!open && line ? line : "only you see these"}</span>
        <ChevronDown size={15} className={`ml-auto shrink-0 text-muted transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value.slice(0, MAX_NOTES))}
          rows={2}
          autoFocus={!value}
          placeholder="Add speaker notes…"
          aria-label="Speaker notes"
          className="mt-2 block w-full resize-y rounded-lg bg-bg px-3 py-2 text-sm outline-none placeholder:text-faint focus-visible:ring-2 focus-visible:ring-ink/70 focus-visible:ring-inset"
        />
      )}
    </section>
  );
}
