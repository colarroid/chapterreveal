"use client";

import { LOOK_KEYS, pageFill, type LookKey } from "@/lib/slides/canvas";
import { LOOKS } from "@/lib/slides/looks";

/** The four looks (lib/slides/looks.ts), to change every slide at once. */
export function LookPicker({ value, onPick, disabled = false }: { value: LookKey; onPick: (look: LookKey) => void; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Look" className="flex flex-wrap items-center gap-1.5">
      {LOOK_KEYS.map((k) => (
        <button
          key={k}
          type="button"
          role="radio"
          aria-checked={k === value}
          disabled={disabled}
          onClick={() => k !== value && onPick(k)}
          className={`flex h-9 items-center gap-2 rounded-lg py-1 pr-3 pl-1.5 text-[13px] font-semibold transition active:scale-[0.98] disabled:opacity-60 ${k === value ? "bg-accent-fill/15 ring-1 ring-accent" : "bg-surface-2 text-muted hover:bg-surface-3 hover:text-ink"}`}
        >
          <span aria-hidden className="h-6 w-9 shrink-0 rounded-[5px] ring-1 ring-ink/15" style={{ background: pageFill(LOOKS[k].background) }} />
          {LOOKS[k].name}
        </button>
      ))}
    </div>
  );
}
