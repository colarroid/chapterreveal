"use client";

import { Mic, WifiOff, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { listeningHere } from "@/lib/live/local-listen";
import { createPortal } from "react-dom";

// Told after minutes of low or unclear sound (lib/live/sound-check.ts), never
// straight away. Same pill as the offline notice. Closing it keeps it away for
// the rest of that service.

export function SoundNotice({ show, serviceId }: { show: boolean; serviceId: string | null }) {
  const [closedFor, setClosedFor] = useState<string | null>(null);
  if (!show || closedFor === serviceId) return null;
  return createPortal(
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
      <div className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-menu py-2 pr-2 pl-3 text-sm text-ink shadow-pop ring-1 ring-line-strong">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink/10">
          <Mic size={15} />
        </span>
        <span>Sound is low. Connect the desk&apos;s sound feed.</span>
        <button type="button" aria-label="Close" onClick={() => setClosedFor(serviceId)} className="grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors hover:bg-ink/10">
          <X size={15} />
        </button>
      </div>
    </div>,
    document.body,
  );
}

/** After this long without the transcriber, the operator is told: a blip doesn't need saying. */
export const NOT_HEARING_AFTER_MS = 20_000;

/**
 * The connection to the transcriber is down, for more than a moment: nothing
 * said reaches the console, so no verse or song follows by itself. Said
 * plainly, with how long, at the bottom of the screen (at Habitat, 2026-11-22,
 * the console went ten minutes at a time without hearing, three times, with
 * only a small "Reconnecting" to show for it). It keeps trying; it goes when
 * the connection is back.
 */
export function NotHearingNotice({ since }: { since: number | null }) {
  const [now, setNow] = useState(() => Date.now());
  // Heard on this computer meanwhile (lib/live/local-listen.ts): nothing's missed.
  const hearing = useSyncExternalStore(listeningHere.subscribe, listeningHere.get, () => false);
  useEffect(() => {
    if (since === null) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [since]);
  if (since === null || now - since < NOT_HEARING_AFTER_MS) return null;
  const secs = Math.floor((now - since) / 1000);
  const took = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  return createPortal(
    <div role="alert" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
      {/* Kept to a word or two: the operator has a service to run. */}
      <div className={`pointer-events-auto flex items-center gap-1.5 rounded-full py-1 pr-3 pl-2 text-xs font-medium text-white shadow-pop ${hearing ? "bg-menu !text-ink ring-1 ring-line-strong" : "bg-negative"}`}>
        <WifiOff size={12} aria-hidden />
        {/* The internet up, the transcriber not answering (a church network blocking it, say): not "offline". */}
        <span>{hearing ? (navigator.onLine ? "Transcriber unreachable · still listening" : "Offline · still listening") : `${navigator.onLine ? "Transcriber unreachable" : "Offline"} · not listening ${took}`}</span>
      </div>
    </div>,
    document.body,
  );
}
