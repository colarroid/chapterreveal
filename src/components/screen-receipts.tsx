"use client";

import { Monitor, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Tooltip } from "@/components/motion";
import { Chip } from "@/components/ui";
import { localReceiptChannel, RECEIPT_EVENT, receiptTopic, SCREEN_SENT, type ScreenReceipt } from "@/lib/live/screen";
import { LiveValue } from "@/lib/live/live-value";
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
}

/** The screens following now, by name: for the start card's checks (scriptures/console.tsx). */
export const screensFollowing = new LiveValue<string[]>([]);

export function ScreenReceipts({ token }: { token: string }) {
  const [screens, setScreens] = useState<Record<string, Seen>>({});
  const [lastSent, setLastSent] = useState<{ id: string; at: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const sent = useRef(new Map<string, number>());

  useEffect(() => {
    if (!token) return;
    const supabase = supabaseBrowser();
    const onReceipt = (r: ScreenReceipt) => {
      if (!r?.screen || !r.id) return;
      const t = sent.current.get(r.id);
      const ms = t === undefined ? null : Math.round(performance.now() - t);
      setScreens((all) => {
        const was = all[r.screen];
        // The same update again (a screen answering the console's ping): how
        // it's getting updates now, but the time it took stays the first one.
        const again = was?.id === r.id;
        return { ...all, [r.screen]: { label: r.label || "Screen", via: r.via, id: r.id, ms: again ? was.ms : ms, at: Date.now() } };
      });
    };
    const onSent = (e: Event) => {
      const { id, at } = (e as CustomEvent<{ id: string; at: number }>).detail;
      sent.current.set(id, at);
      if (sent.current.size > 50) sent.current.delete(sent.current.keys().next().value!);
      setLastSent({ id, at: Date.now() });
    };
    window.addEventListener(SCREEN_SENT, onSent);
    const local = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(localReceiptChannel(token));
    if (local) local.onmessage = (e: MessageEvent<ScreenReceipt>) => onReceipt(e.data);
    // Private: only this church's members may read its receipts.
    const channel = supabase
      .channel(receiptTopic(token), { config: { private: true } })
      .on("broadcast", { event: RECEIPT_EVENT }, ({ payload }) => onReceipt(payload as ScreenReceipt));
    void supabase.realtime
      .setAuth()
      .catch(() => {})
      .then(() => channel.subscribe());
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.removeEventListener(SCREEN_SENT, onSent);
      local?.close();
      clearInterval(tick);
      void supabase.removeChannel(channel);
    };
  }, [token]);

  const list = Object.values(screens).filter((s) => now - s.at < GONE_MS);
  const names = list.map((s) => s.label);
  useEffect(() => {
    if (names.join("\n") !== screensFollowing.get().join("\n")) screensFollowing.set(names);
  });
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
