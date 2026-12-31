"use client";

import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import type { DisplayTheme, DisplaySettings } from "@/lib/display/theme";
import type { Slide } from "@/lib/scripture/bible";
import { VIDEO_EVENT, type FromConsole } from "./link-video";
import type { TakeDownMode } from "./take-down";
import type { Ticker } from "./ticker";

// The output page and the console share one realtime channel per church,
// named by the secret token in the output URL. The console broadcasts each
// change straight down the socket (the fast path) and also saves it to the
// screens table, so a projector that reloads mid-service picks up whatever
// is showing now.

export interface ScreenPayload {
  /** Changes on every update; the output page ignores repeats. */
  id: string;
  /** Milliseconds since epoch, so the newest update wins. */
  at: number;
  slide: Slide | null;
  /** The browser tab that sent it (see DEVICE). Missing from older consoles. */
  from?: string;
  /** Pictures likely to go up next (the following slides), for the output to fetch ahead. */
  preload?: string[];
}

/**
 * This page load. The consoles in one tab share it; another tab or another
 * laptop has its own, so a console can tell when someone else took the screen.
 */
const DEVICE = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random());

/** SCREEN_TAKEN's detail when another computer (or tab) took the screen. */
export const TAKEN_ELSEWHERE = "elsewhere";

/** Something left up longer ago than this is from a service long over: no need to ask. */
const STALE_MS = 2 * 60 * 60_000;

export const screenTopic = (token: string) => `screen:${token}`;
/** Same-browser channel: a projector tab in the operator's Chrome gets updates in ~1 ms. */
export const localScreenChannel = (token: string) => `scripture-screen:${token}`;
export const SCREEN_EVENT = "show";
/** An announcement going up on the screens, or coming down (lib/live/ticker.ts). */
export const TICKER_EVENT = "ticker";
/**
 * The announcement up on the screens (null: none), and when it changed: the
 * newest wins, whichever way it arrives (this browser, realtime, the saved copy).
 */
export interface TickerMessage {
  type: "ticker";
  ticker: Ticker | null;
  at: number;
}
export const isTickerMessage = (m: unknown): m is TickerMessage => !!m && typeof m === "object" && (m as { type?: unknown }).type === "ticker";

/** A sermon point going up on the points link (/screen/<address>/points), or coming down. */
export const POINTS_EVENT = "points";
/**
 * The sermon point up on the points link (null: none). It has a channel of its
 * own in this browser, not localScreenChannel: a projector page opened before
 * points had their link would draw it as a slide.
 */
export interface PointsMessage {
  type: "points";
  id: string;
  at: number;
  slide: Slide | null;
  from?: string;
}
export const localPointsChannel = (token: string) => `scripture-points:${token}`;
/** This tab's point on the points link, by id: taken off if the page reloads, which forgets it was up. */
const POINTS_UP_KEY = "scripture.points-up";

/** Tells open consoles in this browser that something changed in Settings. */
export const CONSOLE_CHANNEL = "scripture-console";
export type ConsoleMessage =
  | { type: "screen-token"; token: string }
  | { type: "display"; display: DisplaySettings }
  // `translation` only when the church's default changed.
  | { type: "settings"; take_down: TakeDownMode; take_down_seconds: number; translation?: string }
  // Whether sermon points go on the main screen too (the console's switch).
  | { type: "points-on-main"; on: boolean }
  // Someone is using Settings in another tab.
  | { type: "activity" };
/** Settings saved, for consoles on other computers. */
export const SETTINGS_EVENT = "settings";

/**
 * Tells every console of the church: straight across in this browser, and on
 * the screen's channel for other computers (only the church's members can send
 * there, migration 0019). A new output link stays off that channel: anyone
 * with the old link can listen to it.
 */
export async function publishToConsoles(supabase: SupabaseClient, churchId: string, message: ConsoleMessage) {
  if (typeof BroadcastChannel !== "undefined") {
    const bc = new BroadcastChannel(CONSOLE_CHANNEL);
    bc.postMessage(message);
    bc.close();
  }
  const { data } = await supabase.from("screens").select("token").eq("church_id", churchId).maybeSingle();
  if (!data?.token) return;
  await supabase.realtime.setAuth().catch(() => {});
  void supabase
    .channel(screenTopic(data.token as string), { config: { private: true, broadcast: { ack: false, self: false } } })
    .send({ type: "broadcast", event: SETTINGS_EVENT, payload: message })
    .catch(() => {});
}

/** Fired on window when a console puts something on the screen; detail is its ScreenSender. */
export const SCREEN_TAKEN = "reedark:screen-taken";

// Who put the screen's words up last, as this tab knows it: a console here
// (its sender), or another computer. With Scriptures and Song Lyrics both
// listening to one service, only the one on the screen acts by itself.
let holder: symbol | string | null = null;

/** Whether another console in this tab (Song Lyrics, Slides) put the screen's words up last. */
export const screenHeldHere = (me: { readonly key: symbol } | null) => typeof holder === "symbol" && holder !== me?.key;

/** Fired on window to take everything off the screen, from whichever console put it up (Esc or B in a console that isn't live). */
export const CLEAR_SCREEN = "reedark:clear-screen";
export const clearScreen = () => window.dispatchEvent(new Event(CLEAR_SCREEN));
/** Whether something other than `me` (another console here, or another computer) put the screen's words up last. */
export const screenHeldByOther = (me: { readonly key: symbol } | null) => holder !== null && holder !== me?.key;

// Receipts: each output page says what it showed, so the console can tell
// the media desk how quickly its screens are following, and warn when one is
// only catching up from the saved copy or has stopped answering. Outputs
// aren't signed in, so they post receipts on a channel of their own
// (migration 0049); only the church's members can read it.
export const receiptTopic = (token: string) => `screen-ack:${token}`;
/** Receipts from an output in this same browser, in about a millisecond. */
export const localReceiptChannel = (token: string) => `scripture-screen-ack:${token}`;
export const RECEIPT_EVENT = "seen";
/**
 * "Still here", from the console with something on the screen, every
 * PING_MS. A screen's live connection can look up and deliver nothing after
 * a quiet spell (an idle connection dropped by the network): the screens
 * answer each one, so the console's warning clears once they're back, and a
 * screen that stops hearing them rebuilds its connection before the next
 * slide, instead of getting it late from the saved copy.
 */
export const PING_EVENT = "ping";
export const PING_MS = 20_000;
/** A screen's reads from the saved copy this soon after opening or reconnecting are catching up (ScreenReceipt "start"). */
export const CATCH_UP_MS = 5_000;
/** When this browser last sent a ping, from any console in it: one is enough. */
let pingedAt = 0;

export interface ScreenReceipt {
  /** This output page (each load is new). */
  screen: string;
  /** What it is, for the console: "Projector", "vMix lower third"... */
  label: string;
  /** The update it showed. */
  id: string;
  /**
   * How it got it: live, from a console in this browser, or from the saved
   * copy. "start": read from the saved copy as the page opened or its live
   * link came (back) up, which is how a screen catches up, not a fault.
   * "gone": the page is closing (the projector window shut).
   */
  via: "live" | "local" | "saved" | "start" | "gone";
  /**
   * A video on it that should be heard: "blocked", playing silent because the
   * browser wants a click in the window first (lib/live/sound-blocked.ts);
   * "ok", its sound back. Kept until the next update.
   */
  sound?: "blocked" | "ok";
}

/** Fired on window as an update leaves this console; detail: { id, at } (performance.now()). */
export const SCREEN_SENT = "reedark:screen-sent";

/** How long after a failed save each new try waits. */
const SAVE_RETRIES = [1_000, 3_000, 8_000];

// One live channel per screen for the whole tab. The consoles (Scriptures,
// Song Lyrics, Slides) stay open together, and Supabase hands back the same
// channel for the same screen: when each had "its own", one console closing
// or restarting its sender closed it for all the others, which then sent
// every verse the slow way (a web request each, or the saved copy, read
// every 5 s), while the console that last opened it stayed instant
// (2026-11-18: scripture lower thirds slow, lyrics instant). Shared now, and
// closed only when the last console lets it go.
interface SharedChannel {
  channel: RealtimeChannel;
  users: Set<ScreenSender>;
  up: boolean;
}
const channels = new Map<string, SharedChannel>();

function joinChannel(supabase: SupabaseClient, token: string, user: ScreenSender): SharedChannel {
  let shared = channels.get(token);
  if (!shared) {
    const entry: SharedChannel = { channel: null as unknown as RealtimeChannel, users: new Set(), up: false };
    // Private: only signed-in members of the church may send to its screen
    // (migration 0019), so the connection carries the operator's sign-in.
    entry.channel = supabase
      .channel(screenTopic(token), { config: { private: true, broadcast: { ack: false, self: false } } })
      // What other laptops put up, so this one knows when the screen was taken.
      .on("broadcast", { event: SCREEN_EVENT }, ({ payload }) => entry.users.forEach((u) => u.heard(payload as ScreenPayload)))
      .on("broadcast", { event: POINTS_EVENT }, ({ payload }) => entry.users.forEach((u) => u.heardPoints(payload as PointsMessage)))
      .on("broadcast", { event: SETTINGS_EVENT }, ({ payload }) => entry.users.forEach((u) => u.onMessage?.(payload as ConsoleMessage)));
    void supabase.realtime
      .setAuth()
      .catch(() => {})
      .then(() =>
        entry.channel.subscribe((status) => {
          entry.up = status === "SUBSCRIBED";
          entry.users.forEach((u) => u.linked(entry.up));
        }),
      );
    channels.set(token, entry);
    shared = entry;
  }
  shared.users.add(user);
  return shared;
}

function leaveChannel(supabase: SupabaseClient, token: string, user: ScreenSender) {
  const shared = channels.get(token);
  if (!shared) return;
  shared.users.delete(user);
  if (shared.users.size) return;
  channels.delete(token);
  void supabase.removeChannel(shared.channel);
}

export class ScreenSender {
  /** This sender, as screenHeldByOther knows it. */
  readonly key = Symbol("screen sender");
  private shared: SharedChannel;
  private get channel(): RealtimeChannel {
    return this.shared.channel;
  }
  private local: BroadcastChannel | null;
  /** What is on screen now, for catching other screens up after an outage. */
  private last: ScreenPayload | null = null;
  /** The newest update seen from anyone, this console included. */
  private seen: ScreenPayload | null = null;
  /** Update ids seen, with the order they arrived in. */
  private order = new Map<string, number>();
  private count = 0;
  private lastSaved = true;
  private connected = false;
  private onOnline = () => void this.catchUp();
  private ping: ReturnType<typeof setInterval> | null = null;
  /** The look every slide is sent with, unless the slide brings its own. */
  theme: DisplayTheme | null = null;
  /** Settings saved on another computer. */
  onMessage: ((m: ConsoleMessage) => void) | null = null;
  /** Another computer put a point on the points link: this one's is gone from it. */
  onPointsTaken: (() => void) | null = null;
  private localPoints: BroadcastChannel | null;
  /** The last thing this console sent to the points link, and whether it's still the one up. */
  private lastPoints: PointsMessage | null = null;
  private pointsMine = false;

  constructor(
    private supabase: SupabaseClient,
    private churchId: string,
    private token: string,
  ) {
    this.shared = joinChannel(supabase, token, this);
    this.connected = this.shared.up;
    this.local = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(localScreenChannel(token));
    // Slides from the other consoles in this browser (announcements travel the same way, for the screens only).
    if (this.local) this.local.onmessage = (e: MessageEvent<ScreenPayload | TickerMessage>) => !isTickerMessage(e.data) && this.observe(e.data, true);
    this.localPoints = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(localPointsChannel(token));
    if (this.localPoints) this.localPoints.onmessage = (e: MessageEvent<PointsMessage>) => this.heardPoints(e.data);
    window.addEventListener("online", this.onOnline);
    this.ping = setInterval(() => {
      const p = this.last;
      // Only while this computer has something up (not blank), and it's still the newest.
      if (!this.connected || !p?.slide || this.seen !== p || Date.now() - pingedAt < PING_MS - 1000) return;
      pingedAt = Date.now();
      void this.channel.send({ type: "broadcast", event: PING_EVENT, payload: { id: p.id } });
    }, PING_MS);
    // What is up right now, from whichever computer put it there.
    void this.state().then((s) => {
      this.observe(s?.payload ?? null, false);
      this.dropLeftPoint(s?.points?.id);
    });
  }

  /** A point this tab had on the points link before a reload: nothing here knows of it now, so it comes off. */
  private dropLeftPoint(up: string | undefined) {
    try {
      const mine = sessionStorage.getItem(POINTS_UP_KEY);
      if (!mine || this.lastPoints) return;
      sessionStorage.removeItem(POINTS_UP_KEY);
      if (mine !== up) return;
      this.pointsMine = true;
      this.points(null);
    } catch {}
  }

  /** What went up on the points link from another computer or tab. */
  heardPoints(m: PointsMessage) {
    if (!m?.slide || m.from === DEVICE) return;
    this.pointsMine = false;
    this.onPointsTaken?.();
  }

  /** Another laptop's update, from the shared channel. */
  heard(p: ScreenPayload) {
    this.observe(p, true);
  }

  /**
   * The shared channel came up or went down. When it comes back after a
   * drop, vMix and other PCs missed whatever went up meanwhile: send the
   * current slide again.
   */
  linked(up: boolean) {
    if (up && !this.connected) {
      void this.catchUp();
      // The same id and time: a screen that has it, or something newer saved since, leaves it.
      if (this.lastPoints && this.pointsMine) void this.channel.send({ type: "broadcast", event: POINTS_EVENT, payload: this.lastPoints });
    }
    this.connected = up;
  }

  private async state(): Promise<{ payload: ScreenPayload | null; points?: { id?: string } | null } | null> {
    const { data } = await this.supabase.rpc("screen_state", { p_token: this.token });
    return data as { payload: ScreenPayload | null; points?: { id?: string } | null } | null;
  }
  private async current(): Promise<ScreenPayload | null> {
    return (await this.state())?.payload ?? null;
  }

  /** Notes an update; `announce`: tell this tab when another computer took the screen. */
  private observe(p: ScreenPayload | null, announce: boolean) {
    // Order of arrival, not timestamps: each laptop stamps updates with its
    // own clock, and two laptops' clocks can be seconds apart.
    if (!p || this.order.has(p.id)) return;
    this.note(p.id);
    this.seen = p;
    // Anything another computer sends, blanking included, means it has the
    // screen now: this one's Live goes off so the two never fight.
    if (announce && p.from !== DEVICE && typeof window !== "undefined") {
      holder = TAKEN_ELSEWHERE;
      window.dispatchEvent(new CustomEvent(SCREEN_TAKEN, { detail: TAKEN_ELSEWHERE }));
    }
  }

  /** Remembers that an update was seen, and in what order (the latest 200). */
  private note(id: string) {
    this.order.set(id, ++this.count);
    if (this.order.size > 200) this.order.delete(this.order.keys().next().value!);
  }

  /**
   * What another computer has on the screen now, if anything: words or a
   * picture, put up recently. Nothing when the screen is blank or cleared,
   * or when this tab put it there.
   */
  otherOnScreen(): Slide | null {
    const p = this.seen;
    if (!p?.slide || p.from === DEVICE || Date.now() - p.at > STALE_MS) return null;
    return p.slide.lines?.length || p.slide.image ? p.slide : null;
  }

  private async catchUp() {
    const p = this.last;
    if (!p) return;
    // Another laptop may have taken the screen while this one was cut off:
    // then what this one had is old news, and must not knock theirs off.
    // Newer means: never seen here, or seen after this one's was sent.
    const now = await this.current().catch(() => null);
    const mine = this.order.get(p.id) ?? 0;
    if (now && now.id !== p.id && (this.order.get(now.id) ?? Infinity) > mine) {
      this.observe(now, true);
      return;
    }
    if (this.last !== p) return;
    void this.channel.send({ type: "broadcast", event: SCREEN_EVENT, payload: p });
    if (!this.lastSaved) this.persist(p);
  }

  /**
   * Saves what's on screen, for outputs that missed the broadcast (they read
   * it every few seconds) and ones opened later. A save that fails is tried
   * again a few times, a little later each time, while it's still the newest:
   * a blip on the venue's internet mustn't leave a projector PC on the last verse.
   */
  private persist(payload: ScreenPayload, attempt = 0) {
    this.lastSaved = false;
    const again = () => {
      if (this.last !== payload || attempt >= SAVE_RETRIES.length) return;
      setTimeout(() => {
        if (this.last === payload && !this.lastSaved) this.persist(payload, attempt + 1);
      }, SAVE_RETRIES[attempt]);
    };
    void Promise.resolve(
      this.supabase
        .from("screens")
        .update({ payload, updated_at: new Date(payload.at).toISOString() })
        .eq("church_id", this.churchId),
    ).then(
      ({ error }) => {
        // Only the newest slide matters; an older save finishing late doesn't count.
        if (this.last !== payload) return;
        this.lastSaved = !error;
        if (error) again();
      },
      () => again(),
    );
  }

  /** `preload`: pictures the output should fetch now, so the next slide shows the moment it's sent. */
  async show(slide: Slide | null, preload?: string[]): Promise<ScreenPayload> {
    const themed = slide && !slide.theme && this.theme ? { ...slide, theme: this.theme } : slide;
    // The other consoles in this tab hear that this one took the screen.
    if (slide) holder = this.key;
    if (slide && typeof window !== "undefined") window.dispatchEvent(new CustomEvent(SCREEN_TAKEN, { detail: this }));
    const payload: ScreenPayload = { id: crypto.randomUUID(), at: Date.now(), slide: themed, from: DEVICE, ...(preload?.length ? { preload: preload.slice(0, 12) } : {}) };
    this.seen = payload;
    this.note(payload.id);
    // Fastest path first: a tab in this browser, then every other screen
    // (vMix, a projector PC) over realtime. The save can trail behind.
    this.last = payload;
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(SCREEN_SENT, { detail: { id: payload.id, at: performance.now() } }));
    this.local?.postMessage(payload);
    void this.channel.send({ type: "broadcast", event: SCREEN_EVENT, payload });
    this.persist(payload);
    return payload;
  }

  /**
   * Takes the words off and leaves the background up (picture, video, colour
   * or gradient), unlike show(null), which blanks the screen. Sent as a slide
   * with no lines, so an output page from before this change shows just the
   * background too.
   */
  clearWords(kind?: "song"): Promise<ScreenPayload> {
    return this.show({ label: "", lines: [], translation: "", kind });
  }

  /**
   * Puts an announcement up on every screen, or (null) takes it down. It runs
   * over whatever slide is up, and stays while slides come and go. Saved
   * beside the screen's slide (migration 0089) as `{ off, at }` when down, so
   * a saved copy read late never brings back one already taken down. Resolves
   * to why it couldn't be saved, or null.
   */
  async ticker(t: Ticker | null): Promise<string | null> {
    const at = Date.now();
    const message: TickerMessage = { type: "ticker", ticker: t ? { ...t, at } : null, at };
    this.local?.postMessage(message);
    void this.channel.send({ type: "broadcast", event: TICKER_EVENT, payload: message });
    const { error } = await this.supabase
      .from("screens")
      .update({ ticker: message.ticker ?? { off: true, at } })
      .eq("church_id", this.churchId);
    return error?.message ?? null;
  }

  /** Its part in connecting an output to a video played from this computer (link-video.ts). */
  video(m: FromConsole) {
    void this.channel.send({ type: "broadcast", event: VIDEO_EVENT, payload: m });
  }

  /**
   * Puts a sermon point on the points link, or (null) takes this console's
   * off. The main screen isn't touched: a verse stays up beside it. Another
   * computer's point is left alone.
   */
  points(slide: Slide | null) {
    if (!slide && !this.pointsMine) return;
    this.pointsMine = !!slide;
    const m: PointsMessage = { type: "points", id: crypto.randomUUID(), at: Date.now(), slide: slide && !slide.theme && this.theme ? { ...slide, theme: this.theme } : slide, from: DEVICE };
    this.lastPoints = m;
    this.localPoints?.postMessage(m);
    void this.channel.send({ type: "broadcast", event: POINTS_EVENT, payload: m });
    try {
      if (slide) sessionStorage.setItem(POINTS_UP_KEY, m.id);
      else sessionStorage.removeItem(POINTS_UP_KEY);
    } catch {}
    this.savePoints(m);
  }

  /** Saved for a points page that missed it or opens later; tried again as persist() is, while it's the newest. */
  private savePoints(m: PointsMessage, attempt = 0) {
    const again = () => {
      if (attempt >= SAVE_RETRIES.length) return;
      setTimeout(() => this.lastPoints === m && this.savePoints(m, attempt + 1), SAVE_RETRIES[attempt]);
    };
    void Promise.resolve(
      this.supabase
        .from("screens")
        .update({ points: m.slide ? m : { off: true, id: m.id, at: m.at } })
        .eq("church_id", this.churchId),
    ).then(({ error }) => error && again(), again);
  }

  close() {
    if (this.ping) clearInterval(this.ping);
    window.removeEventListener("online", this.onOnline);
    this.local?.close();
    this.localPoints?.close();
    leaveChannel(this.supabase, this.token, this);
  }
}
