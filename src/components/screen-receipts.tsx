"use client";

import { Monitor, TriangleAlert, VolumeX } from "lucide-react";
import { useEffect, useState } from "react";
import { Tooltip } from "@/components/motion";
import { Chip } from "@/components/ui";
import { localReceiptChannel, RECEIPT_EVENT, receiptTopic, SCREEN_SENT, type ScreenReceipt } from "@/lib/live/screen";
import { VIDEO_EVENT, type FromOutput } from "@/lib/live/link-video";
import { LiveValue, useLiveValue } from "@/lib/live/live-value";

/** Read when there's no record yet. */
const IDLE = new LiveValue(0);
import { supabaseBrowser } from "@/lib/supabase/client";

// Beside Live in each console: the screens following this church's output
// (projector, vMix, OBS), from the receipts they send back (migration 0049),
// and how long the last update took from this console to them. A warning
// when a screen is only getting updates from the saved copy (its live
// connection is down, so up to a second behind) or hasn't answered the
// latest update. Screens on a page from before receipts don't show here.
// The screens answer the console's ping every 20 s (lib/live/screen.ts), so a
// warning clears by itself once a screen is back on its live connection.

/** A screen not heard from for this long has gone (closed, or the PC is off). */
const GONE_MS = 10 * 60_000;
/** An update a screen hasn't confirmed after this long: it isn't answering. */
const SILENT_MS = 3000;

interface Seen {
  label: string;
  via: ScreenReceipt["via"];
  id: string;
  /** Sent to confirmed, when this console sent it. */
  ms: number | null;
  at: number;
  /** Playing a video silent that should be heard: the browser wants a click in that window first. */
  soundBlocked: boolean;
}

/** The screens following now, by name: for the start card's checks (scriptures/console.tsx). */
export const screensFollowing = new LiveValue<string[]>([]);

// One record of the screens for the whole tab, from one subscription,
// whichever consoles show it. Each console used to keep its own: one open
// while a projector ran remembered it, one opened after didn't, and the two
// took turns writing screensFollowing every second, so the start card's
// "Showing on Projector" blinked on and off.
interface Tracker {
  token: string;
  users: number;
  screens: Record<string, Seen>;
  lastSent: { id: string; at: number } | null;
  sent: Map<string, number>;
  /** The time as of the last change or tick (screens age out against it). */
  now: number;
  /** Changes whenever anything here does, and once a second (screens age out). */
  state: LiveValue<number>;
  stop: () => void;
}
let tracker: Tracker | null = null;
/** Who hears the screens asking for a video they have no file for. */
const videoHeard = new Set<(m: FromOutput) => void>();

function follow(token: string): Tracker {
  if (tracker?.token === token) {
    tracker.users++;
    return tracker;
  }
  tracker?.stop();
  const t: Tracker = { token, users: 1, screens: {}, lastSent: null, sent: new Map(), now: Date.now(), state: new LiveValue(0), stop: () => {} };
  const changed = () => {
    t.now = Date.now();
    const list = Object.values(t.screens).filter((x) => Date.now() - x.at < GONE_MS);
    const names = list.map((x) => x.label);
    if (names.join("\n") !== screensFollowing.get().join("\n")) screensFollowing.set(names);
    t.state.set(t.state.get() + 1);
  };
  const supabase = supabaseBrowser();
  const onReceipt = (r: ScreenReceipt) => {
    if (!r?.screen || !r.id) return;
    // A screen closing says so (its page going away): it's gone at once, not after GONE_MS.
    if (r.via === "gone") {
      if (!t.screens[r.screen]) return;
      const rest = { ...t.screens };
      delete rest[r.screen];
      t.screens = rest;
      return changed();
    }
    const sentAt = t.sent.get(r.id);
    const ms = sentAt === undefined ? null : Math.round(performance.now() - sentAt);
    const was = t.screens[r.screen];
    // The same update again (a screen answering the console's ping): how
    // it's getting updates now, but the time it took stays the first one.
    const again = was?.id === r.id;
    // Its video's sound: as said, kept through the screen's answers to pings, and gone with the next update.
    const soundBlocked = r.sound === "blocked" ? true : r.sound === "ok" ? false : again ? was.soundBlocked : false;
    t.screens = { ...t.screens, [r.screen]: { label: r.label || "Screen", via: r.via, id: r.id, ms: again ? was.ms : ms, at: Date.now(), soundBlocked } };
    changed();
  };
  const onSent = (e: Event) => {
    const { id, at } = (e as CustomEvent<{ id: string; at: number }>).detail;
    t.sent.set(id, at);
    if (t.sent.size > 50) t.sent.delete(t.sent.keys().next().value!);
    t.lastSent = { id, at: Date.now() };
    changed();
  };
  window.addEventListener(SCREEN_SENT, onSent);
  const local = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(localReceiptChannel(token));
  if (local) local.onmessage = (e: MessageEvent<ScreenReceipt>) => onReceipt(e.data);
  // Private: only this church's members may read its receipts.
  const channel = supabase
    .channel(receiptTopic(token), { config: { private: true } })
    .on("broadcast", { event: RECEIPT_EVENT }, ({ payload }) => onReceipt(payload as ScreenReceipt))
    .on("broadcast", { event: VIDEO_EVENT }, ({ payload }) => videoHeard.forEach((f) => f(payload as FromOutput)));
  void supabase.realtime
    .setAuth()
    .catch(() => {})
    .then(() => channel.subscribe());
  const tick = setInterval(changed, 1000);
  t.stop = () => {
    window.removeEventListener(SCREEN_SENT, onSent);
    local?.close();
    clearInterval(tick);
    void supabase.removeChannel(channel);
    screensFollowing.set([]);
    if (tracker === t) tracker = null;
  };
  tracker = t;
  return t;
}

function unfollow(t: Tracker) {
  // Kept a moment: a console's indicator unmounting and another mounting (switching pages) shouldn't drop the record.
  t.users--;
  setTimeout(() => {
    if (t.users <= 0) t.stop();
  }, 5000);
}

/** The screens asking for a video played from this computer (lib/live/link-video.ts), on the receipts' channel. */
export function hearVideoAsks(token: string, f: (m: FromOutput) => void): () => void {
  const t = follow(token);
  videoHeard.add(f);
  return () => {
    videoHeard.delete(f);
    unfollow(t);
  };
}

export function ScreenReceipts({ token }: { token: string }) {
  const [t, setT] = useState<Tracker | null>(null);
  useEffect(() => {
    if (!token) return;
    const mine = follow(token);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the tab's one record, joined once mounted
    setT(mine);
    return () => unfollow(mine);
  }, [token]);
  useLiveValue(t?.state ?? IDLE);
  if (!t) return null;
  const now = t.now;
  const lastSent = t.lastSent;
  const list = Object.values(t.screens).filter((s) => now - s.at < GONE_MS);
  if (list.length === 0) return null;

  // Behind: confirmed something earlier, but not the latest update after a few seconds.
  const silent = (s: Seen) => !!lastSent && s.id !== lastSent.id && now - lastSent.at > SILENT_MS && s.at < lastSent.at;
  const backup = list.filter((s) => s.via === "saved" && !silent(s));
  const quiet = list.filter(silent);
  const times = list.filter((s) => s.ms !== null && !silent(s)).map((s) => s.ms!);
  const slowest = times.length ? Math.max(...times) : null;
  const seconds = (ms: number) => `${(ms / 1000).toFixed(2)} s`;

  const detail = list
    .map((s) => `${s.label}: ${silent(s) ? "not answering" : s.via === "saved" ? "on backup, up to 5 s behind" : s.ms !== null ? seconds(s.ms) : "following"}`)
    .join(" · ");

  // First, as it's the one the operator can fix right now: a video on a screen playing without its sound.
  const muted = list.filter((s) => s.soundBlocked && !silent(s));
  if (muted.length) {
    const names = muted.map((s) => s.label).join(", ");
    return (
      <Tooltip label={`${names}: the browser won't play sound until someone clicks in that window. Click once inside it (or press a key there) and the video's sound comes on.`}>
        <span tabIndex={0} className="shrink-0">
          <Chip tone="warn">
            <VolumeX size={12} /> {muted.length === 1 ? `No sound on ${muted[0].label}: click it once` : `No sound on ${muted.length} screens: click each once`}
          </Chip>
        </span>
      </Tooltip>
    );
  }

  if (quiet.length || backup.length) {
    const first = quiet[0] ?? backup[0];
    const text = quiet.length
      ? quiet.length === 1
        ? `${first.label} not answering`
        : `${quiet.length} screens not answering`
      : backup.length === 1
        ? `${first.label} on backup`
        : `${backup.length} screens on backup`;
    return (
      <Tooltip label={detail}>
        <span tabIndex={0} className="shrink-0">
          <Chip tone="warn">
            <TriangleAlert size={12} /> {text}
          </Chip>
        </span>
      </Tooltip>
    );
  }
  return (
    <Tooltip label={detail}>
      <span tabIndex={0} className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold whitespace-nowrap text-muted tabular-nums">
        <Monitor size={13} /> {list.length}
        {slowest !== null && <span className={slowest < 1000 ? "text-accent" : "text-warning"}>· {seconds(slowest)}</span>}
      </span>
    </Tooltip>
  );
}
