"use client";

import { ChevronDown, MicOff, X } from "lucide-react";
import { useState } from "react";
import { IconButton } from "@/components/ui";
import { useLiveValue, type LiveValue } from "@/lib/live/live-value";
import type { Singers } from "@/lib/songs/singers";

const FIXES = [
  "Ask your sound person to add the singers' mics to the sound going to this computer.",
  "Turn the lead singer up a little above the band.",
  "Check the right input is chosen at the top. This message goes once the singers are heard.",
];

/**
 * A song is being sung and none of it is heard (lib/songs/singers.ts): said
 * by the song, with what to change on the desk. Closed, it stays away for
 * the rest of the service; the line under the song still says it. Only with
 * Follow on: stepping through by hand, nothing needs the singers (Hope
 * Nation was told all crossover with Follow off, 2026-12-31).
 */
export function SingersNotice({ show, serviceId }: { show: boolean; serviceId: string | null }) {
  const [closedFor, setClosedFor] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  if (!show || closedFor === serviceId) return null;
  return (
    <div role="status" className="mx-3 mb-2 shrink-0 rounded-lg bg-warning/12 px-3 py-2 text-sm">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <MicOff size={16} className="shrink-0 text-warning" aria-hidden />
        <span className="min-w-40 flex-1 leading-snug">
          <span className="font-semibold">Can&apos;t hear the singers.</span>{" "}
          <span className="text-muted">Lyrics won&apos;t move by themselves for now.</span>
        </span>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-surface px-3 console-action transition hover:bg-surface-3 active:scale-[0.97]"
        >
          How to fix <ChevronDown size={13} className={`transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
        <IconButton label="Close for this service" onClick={() => setClosedFor(serviceId)} className="h-8 w-8">
          <X size={14} />
        </IconButton>
      </div>
      {open && (
        <ol className="mt-2 space-y-2 border-t border-line pt-2.5 pb-1">
          {FIXES.map((fix, i) => (
            <li key={fix} className="flex gap-2.5 leading-snug">
              <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-surface text-[11px] font-bold tabular-nums">{i + 1}</span>
              <span>{fix}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** Under the song: whether the singers are heard (with Follow on), and the last words heard. Redrawn on its own as they change. */
export function SingersLine({ singers, heard }: { singers: Singers; heard: LiveValue<string> }) {
  const words = useLiveValue(heard);
  if (!words && singers === "unknown") return null;
  return (
    <p className="flex shrink-0 items-center gap-2 border-t border-line px-4 py-2 text-xs">
      {singers !== "unknown" && (
        <>
          <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${singers === "clear" ? "bg-accent-fill" : "bg-warning"}`} />
          <span className="shrink-0 font-semibold">{singers === "clear" ? "Singers heard clearly" : "Singers not heard"}</span>
        </>
      )}
      {words && <span className="min-w-0 truncate text-faint">Hearing: {words}</span>}
    </p>
  );
}
