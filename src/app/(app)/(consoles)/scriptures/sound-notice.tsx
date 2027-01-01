"use client";

import { Mic, MessageCircleQuestion, WifiOff, X } from "lucide-react";
import { QUIET_ANSWER_MS } from "@/lib/live/quiet-ask";
import { CHATTER_ANSWER_MS } from "@/lib/live/chatter";
import { useEffect, useState, useSyncExternalStore } from "react";
import { backupBehind, listeningHere } from "@/lib/live/local-listen";
import { Docked } from "@/components/notice-dock";

/**
 * Minutes of low or unclear sound (lib/live/sound-check.ts): a few quiet
 * words beside the audio input, where it's put right. Nothing pops up over
 * the service and there's nothing to close; it goes when the sound is good.
 * (It was a pill over the console: the owner asked for it not to disrupt,
 * 2027-01-01.)
 */
export function SoundLow({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <span
      title="Little is being made out. Check the right input is chosen here, or connect the sound desk's feed to this computer."
      className="ml-2 inline-flex shrink-0 @[30rem]:ml-3 items-center gap-1.5 text-xs whitespace-nowrap text-muted"
    >
      <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-warning" />
      {/* In a narrow bar, the dot only. */}
      <span className="sr-only @[30rem]:not-sr-only">Sound is low</span>
    </span>
  );
}

/** How long it's said that a service was picked back up. */
const PICKED_UP_MS = 10_000;

/** A refresh mid-service: listening again by itself, said for a moment so it doesn't look as if it started on its own. */
export function PickedUpNotice() {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setGone(true), PICKED_UP_MS);
    return () => clearTimeout(t);
  }, []);
  if (gone) return null;
  return (
    <Docked role="status">
      <div className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-menu py-2 pr-2 pl-3 text-sm text-ink shadow-pop ring-1 ring-line-strong">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink/10">
          <Mic size={15} />
        </span>
        <span>Picked up where you left off. Listening again.</span>
        <button type="button" aria-label="Close" onClick={() => setGone(true)} className="grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors hover:bg-ink/10">
          <X size={15} />
        </button>
      </div>
    </Docked>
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
  // And falling behind: this computer too slow for it (lib/live/local-listen.ts BEHIND_NOTICE_S).
  const behind = useSyncExternalStore(backupBehind.subscribe, backupBehind.get, () => false);
  useEffect(() => {
    if (since === null) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [since]);
  if (since === null || now - since < NOT_HEARING_AFTER_MS) return null;
  const secs = Math.floor((now - since) / 1000);
  const took = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  return (
    <Docked role="alert">
      {/* Kept to a word or two: the operator has a service to run. */}
      {/* Heard on this computer: still working, but its model mishears more
          (Harvesting Faith, 2026-12-06: "seven" lost from Psalm 107), so the
          operator is told to keep an eye on it, in amber, not a quiet grey. */}
      <div className={`pointer-events-auto flex items-center gap-1.5 rounded-full py-1.5 pr-3 pl-2.5 text-xs font-semibold shadow-pop ${hearing ? "bg-warning text-bg" : "bg-negative text-white"}`}>
        <WifiOff size={13} aria-hidden />
        {/* The internet up, the transcriber not answering (a church network blocking it, say): not "offline". */}
        <span>
          {hearing && behind
            ? `${navigator.onLine ? "Cloud captions down" : "Offline"} · backup too slow on this computer, close other apps · ${took}`
            : hearing
            ? `${navigator.onLine ? "Cloud captions down" : "Offline"} · backup on, less accurate · ${took}`
            : `${navigator.onLine ? "Cloud captions down" : "Offline"} · not listening · ${took}`}
        </span>
      </div>
    </Docked>
  );
}

/**
 * Only talk heard for half an hour (lib/live/chatter.ts): the service is
 * probably over and the console left listening. Asked, with how long until
 * listening stops by itself; "Keep listening" if it's still a service.
 */
export function ChatterNotice({ since, onKeep, onStop }: { since: number | null; onKeep: () => void; onStop: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (since === null) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [since]);
  if (since === null) return null;
  const left = Math.max(0, Math.ceil((since + CHATTER_ANSWER_MS - now) / 1000));
  return (
    <Docked role="alert">
      <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-menu py-1.5 pr-1.5 pl-3 text-sm text-ink shadow-pop ring-1 ring-line-strong">
        <MessageCircleQuestion size={15} className="shrink-0 text-muted" aria-hidden />
        <span>
          No service heard lately. Service over? Stops in {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
        </span>
        <button type="button" onClick={onKeep} className="h-8 shrink-0 rounded-full bg-surface-3 px-3 font-mono text-[10.5px] font-medium tracking-[0.06em] uppercase hover:bg-ink/15">
          Keep listening
        </button>
        <button type="button" onClick={onStop} className="h-8 shrink-0 rounded-full px-3 font-mono text-[10.5px] font-medium tracking-[0.06em] text-muted uppercase hover:bg-ink/10 hover:text-ink">
          Stop
        </button>
      </div>
    </Docked>
  );
}

/**
 * Nothing heard for a while (lib/live/quiet-ask.ts): is the service still
 * going on? With the time left to answer counting down; nobody answering
 * ends it.
 */
export function QuietNotice({ since, onYes, onNo }: { since: number | null; onYes: () => void; onNo: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (since === null) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [since]);
  if (since === null) return null;
  const left = Math.min(QUIET_ANSWER_MS / 1000, Math.max(0, Math.ceil((since + QUIET_ANSWER_MS - now) / 1000)));
  return (
    <Docked role="alert">
      <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-x-3 gap-y-2 rounded-3xl bg-menu py-2 pr-2 pl-4 text-sm text-ink shadow-pop ring-1 ring-line-strong">
        <span className="inline-flex items-center gap-2">
          <MessageCircleQuestion size={15} className="shrink-0 text-muted" aria-hidden />
          <span>It&apos;s gone quiet. Is the service still going on?</span>
        </span>
        <span className="inline-flex items-center gap-2">
          {/* Not read out every second. */}
          <span aria-live="off" className="text-muted tabular-nums">
            Ends in {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
          </span>
          <button type="button" onClick={onYes} className="h-8 shrink-0 rounded-full bg-accent-fill px-4 font-semibold text-on-accent transition active:scale-[0.97]">
            Yes
          </button>
          <button type="button" onClick={onNo} className="h-8 shrink-0 rounded-full bg-surface-3 px-4 font-semibold transition hover:bg-ink/15 active:scale-[0.97]">
            No, end it
          </button>
        </span>
      </div>
    </Docked>
  );
}
