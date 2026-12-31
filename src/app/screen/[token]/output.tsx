"use client";

import { preloadSermonTitle } from "@/components/sermon-title-view";
import { useEffect, useRef, useState } from "react";
import { SlideView, type SlideLayout } from "@/components/slide-view";
import { CHROMA_GREEN, cleanTheme, DEFAULT_DISPLAY, isOwnMedia } from "@/lib/display/theme";
import { cleanTransition, MAX_STEPS, parseCanvas } from "@/lib/slides/canvas";
import { hasWords, type Slide } from "@/lib/scripture/bible";
import { listenLocalVideos } from "@/lib/live/local-video";
import { CopyKeeper } from "@/lib/live/copy-keeper";
import { hearLinkVideo, openLinkVideo, VIDEO_EVENT, type FromConsole, type FromOutput } from "@/lib/live/link-video";
import { PRESENT_MESSAGE } from "@/lib/live/present";
import { projectorMayReload, watchForUpdate } from "@/lib/release";
import { CATCH_UP_MS, isTickerMessage, localPointsChannel, localReceiptChannel, localScreenChannel, PING_EVENT, PING_MS, POINTS_EVENT, RECEIPT_EVENT, receiptTopic, SCREEN_EVENT, screenTopic, TICKER_EVENT, type PointsMessage, type ScreenPayload, type ScreenReceipt, type TickerMessage } from "@/lib/live/screen";
import { cleanTicker, type Ticker } from "@/lib/live/ticker";
import { TickerBand } from "@/components/ticker-band";
import { supabaseScreen } from "@/lib/supabase/client";
import { SOUND_BLOCKED, SOUND_OK } from "@/lib/live/sound-blocked";

// The page vMix loads as a browser input and the projector shows full
// screen. No login: the token in the URL is the key. It listens on the
// church's realtime channel and re-reads the saved state whenever the
// socket (re)connects. While the socket is up it also re-reads every 5 s;
// while it's down, every second, and it keeps reconnecting (1 s, then
// longer, up to 10 s), so a blocked or dropped connection costs a second at
// most, not a verse. Each update it shows is acknowledged to the consoles.

/** What this output is, for the console's list of screens. */
function describe(layout: SlideLayout, online: boolean, only?: string, tickerOnly = false, pointsOnly = false): string {
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  const app = /vMix/i.test(ua) ? "vMix" : /OBS/i.test(ua) ? "OBS" : "";
  const kind = tickerOnly ? "announcements" : pointsOnly ? "sermon points" : online ? "livestream" : only === "song" ? "lyrics" : only === "scripture" ? "scripture" : layout === "lower" ? "lower third" : layout === "frame" ? "frame" : "";
  if (app) return kind ? `${app} ${kind}` : app;
  return kind ? `Screen (${kind})` : "Projector";
}


/** An empty screen this long may reload for a new version. */
const QUIET_MS = 2 * 60_000;
/** A point saved longer ago than this is from a service long over. */
const POINT_STALE_MS = 4 * 60 * 60_000;

export function OutputScreen({
  token,
  layout,
  present = false,
  online = false,
  only,
  noSlides = false,
  chroma,
  look = false,
  tickerOnly = false,
  tickerEdge = "bottom",
  pointsOnly = false,
}: {
  token: string;
  layout: SlideLayout;
  present?: boolean;
  /**
   * The livestream output (/screen/<address>/online): chroma green behind
   * everything for vMix or OBS to key out; lyrics in a lower third so the
   * camera shot stays visible, scripture full screen.
   */
  online?: boolean;
  /** Only scripture or only lyrics; blank while the other is on screen (separate vMix/OBS inputs). */
  only?: "scripture" | "song";
  /** Scripture and lyrics only: blank while a slide (text, picture, video) is up. */
  noSlides?: boolean;
  /** A key colour behind everything (lower thirds on green). */
  chroma?: string;
  /** Frame outputs: the projector's background and styling. */
  look?: boolean;
  /** Only the announcement (/screen/<address>/announcements): nothing else is drawn. */
  tickerOnly?: boolean;
  /** Where it crosses there. */
  tickerEdge?: "top" | "bottom";
  /** Only the sermon points (/screen/<address>/points), whatever the main screen has up. */
  pointsOnly?: boolean;
}) {
  const [slide, setSlide] = useState<Slide | null>(null);
  const [visible, setVisible] = useState(false);
  // Off when the console cleared the words but kept the background.
  const [words, setWords] = useState(true);
  const [lost, setLost] = useState(false);
  /** The announcement crossing the screen (over whatever else is up), and when it changed. */
  const [ticker, setTicker] = useState<Ticker | null>(null);
  const tickerAt = useRef(0);
  const [replaced, setReplaced] = useState(false);
  const latest = useRef(0);
  // Updates already shown, so a repeat (or the saved copy of one) is ignored.
  const applied = useRef(new Set<string>());
  // Pictures fetched ahead of their slide, so they're in the cache when it comes.
  const preloaded = useRef(new Set<string>());
  const replacedRef = useRef(false);
  // When the screen last changed, for reloading only while it's quiet (below).
  const lastChange = useRef(0);

  // The sermon title's background and type, fetched while nothing needs them: ready when the
  // preacher announces the title, so it all goes up together (components/sermon-title-view.tsx).
  useEffect(() => {
    const t = setTimeout(() => void preloadSermonTitle(), 3000);
    return () => clearTimeout(t);
  }, []);

  // Opened by "Present on projector": go fullscreen, by the console's request
  // when Chrome allows it, otherwise on the first click or key press here.
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    if (!present) return;
    const go = () => {
      if (!document.fullscreenElement) void document.documentElement.requestFullscreen().catch(() => {});
    };
    const onMessage = (e: MessageEvent) => {
      if (e.origin === location.origin && e.data === PRESENT_MESSAGE) go();
    };
    const onChange = () => {
      const full = !!document.fullscreenElement;
      setFullscreen(full);
      // The console shows "Fill projector screen" until this says it's full.
      window.opener?.postMessage(`${PRESENT_MESSAGE}:${full ? "full" : "windowed"}`, location.origin);
    };
    window.addEventListener("message", onMessage);
    window.addEventListener("pointerdown", go);
    window.addEventListener("keydown", go);
    document.addEventListener("fullscreenchange", onChange);
    onChange();
    // Tell the console we're listening, so it can pass on its click.
    window.opener?.postMessage(`${PRESENT_MESSAGE}:ready`, location.origin);
    return () => {
      window.removeEventListener("message", onMessage);
      window.removeEventListener("pointerdown", go);
      window.removeEventListener("keydown", go);
      document.removeEventListener("fullscreenchange", onChange);
    };
  }, [present]);
  const needsClick = present && !fullscreen;

  // A new version deployed: reload once the screen has been empty for a
  // couple of minutes, and only when not fullscreen (a reload drops
  // fullscreen, and getting it back needs a click on the projector). A
  // fullscreen projector gets it the next time Present opens it.
  const showingRef = useRef(false);
  useEffect(() => {
    showingRef.current = visible && words;
  }, [visible, words]);
  useEffect(() => {
    // Opening counts as a change: a fresh window waits its quiet minutes too.
    lastChange.current = Math.max(lastChange.current, Date.now());
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = watchForUpdate(() => {
      if (timer) return;
      timer = setInterval(() => {
        const now = Date.now();
        if (projectorMayReload({ fullscreen: !!document.fullscreenElement, showing: showingRef.current, lastChange: lastChange.current, now, quietMs: QUIET_MS })) location.reload();
      }, 30_000);
    });
    return () => {
      stop();
      if (timer) clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    // A see-through page for the lower third and the frame: OBS shows what's
    // behind it, vMix keys it out. Green outputs are keyed on their green instead.
    if ((layout === "lower" || layout === "frame") && !online) {
      document.documentElement.style.background = "transparent";
      document.body.style.background = "transparent";
    }
    // The online output is green to the very edge, blank screen included.
    const key = online ? CHROMA_GREEN : chroma;
    if (key) {
      document.documentElement.style.background = key;
      document.body.style.background = key;
    }
  }, [layout, online, chroma]);

  // No cursor on the projector, except while it needs that one click.
  useEffect(() => {
    document.body.style.cursor = needsClick ? "pointer" : "none";
  }, [needsClick]);

  useEffect(() => {
    const supabase = supabaseScreen();

    // live: straight from a console, applied in the order they arrive (two
    // laptops' clocks can disagree by seconds). Otherwise the saved copy,
    // read on load and every 5 s: only when it's new and not older than
    // what's up, so a save running behind never rolls the screen back.
    const apply = (p: ScreenPayload | null, via: ScreenReceipt["via"] = "live") => {
      // A replaced link stays blank, even if an old console still sends to it.
      if (replacedRef.current) return;
      if (!p || applied.current.has(p.id) || (via === "saved" && p.at <= latest.current)) return;
      applied.current.add(p.id);
      showing = p.id;
      lastChange.current = Date.now();
      // Read from the saved copy as the page opened or the live link came
      // (back) up: catching up, not running on backup (a false warning in
      // the consoles after every projector reload).
      const catchingUp = via === "saved" && (Date.now() - openedAt < CATCH_UP_MS || (up && Date.now() - upSince < CATCH_UP_MS));
      receipt(p.id, catchingUp ? "start" : via);
      missed(via);
      if (applied.current.size > 200) applied.current.delete(applied.current.values().next().value!);
      latest.current = Math.max(latest.current, p.at);
      // The console says which pictures are likely next: fetch them now, so
      // a slow connection doesn't leave the screen black when one goes up.
      for (const url of (Array.isArray(p.preload) ? p.preload : []).slice(0, 12)) {
        if (!isOwnMedia(url) || preloaded.current.has(url)) continue;
        preloaded.current.add(url);
        if (preloaded.current.size > 100) preloaded.current.delete(preloaded.current.values().next().value!);
        new Image().src = url;
      }
      // The points link draws what comes to it alone (hearPoints).
      if (pointsOnly) return;
      // Scripture carries no kind (a word from a verse's Hebrew or Greek goes with it); a song is lyrics; everything else (text, pictures, video, a countdown) is a slide.
      // A sermon point goes wherever scripture goes.
      const kind = p.slide ? (p.slide.kind === "song" ? "song" : p.slide.kind && p.slide.kind !== "word" && !(p.slide.kind === "text" && p.slide.point === true) ? "slide" : "scripture") : null;
      if (p.slide && ((only && kind !== only) || (noSlides && kind === "slide"))) {
        // The other kind went up: this output goes blank.
        setVisible(false);
      } else if (p.slide) {
        // The look comes with the slide; only safe colours and this app's own
        // uploaded backgrounds get through.
        const base = p.slide.kind === "song" ? DEFAULT_DISPLAY.songs : DEFAULT_DISPLAY.scripture;
        // Pictures only from this app's own storage, like backgrounds.
        const image = (p.slide.kind === "image" || p.slide.kind === "video") && isOwnMedia(p.slide.image) ? p.slide.image : undefined;
        const images = p.slide.kind === "image" && Array.isArray(p.slide.images) ? p.slide.images.filter((u) => isOwnMedia(u)).slice(0, 6) : undefined;
        // A video from the computer: just its slide's id and how it plays (the
        // file itself comes from the console in this browser; on another machine, its picture and sound do: lib/live/link-video.ts).
        const local = p.slide.kind === "video" && typeof p.slide.local === "string" && /^[0-9a-f-]{36}$/i.test(p.slide.local) ? p.slide.local : undefined;
        const playing = local ? { muted: p.slide.muted === true, end: p.slide.end === "black" || p.slide.end === "next" ? p.slide.end : ("hold" as const) } : { muted: undefined, end: undefined };
        // A designed page: only what a page may hold, its pictures from this app's own storage.
        const canvas = p.slide.kind === "canvas" ? parseCanvas(p.slide.canvas, isOwnMedia) : undefined;
        // A picture slide's transition: only one of ReedArk's own.
        const transition = p.slide.kind === "image" ? (cleanTransition(p.slide.transition) ?? undefined) : undefined;
        // Which click of a page's builds: a small whole number.
        const step = canvas && typeof p.slide.step === "number" && Number.isInteger(p.slide.step) && p.slide.step >= 0 && p.slide.step <= MAX_STEPS ? p.slide.step : undefined;
        const next = { ...p.slide, image, images, local, canvas, step, transition, ...playing, theme: cleanTheme(p.slide.theme, base) };
        // Nothing to draw (no lines, no picture, no video, not a countdown): the words were cleared.
        const bare = !hasWords(next) && !image && !local;
        // Words cleared, background kept: the old words stay underneath so
        // they can fade out, drawn in the new look.
        setSlide((prev) => (bare && prev?.lines.length && (prev.kind === "song") === (next.kind === "song") ? { ...prev, theme: next.theme } : next));
        setWords(!bare);
        setVisible(true);
      } else {
        // Keep the old text so it can fade out.
        setVisible(false);
      }
    };

    /** An announcement up or down: only if it's newer than the one heard last. */
    const hearTicker = (m: TickerMessage) => {
      if (!(m.at >= tickerAt.current)) return;
      tickerAt.current = m.at;
      setTicker(m.ticker ? cleanTicker(m.ticker, isOwnMedia) : null);
    };

    /** A sermon point up or down on the points link: live ones as they arrive, the saved copy only when it's newer. */
    let pointsAt = 0;
    const pointsHeard = new Set<string>();
    const hearPoints = (m: Partial<PointsMessage> | null | undefined, saved: boolean) => {
      if (!pointsOnly || replacedRef.current || !m || typeof m.id !== "string" || pointsHeard.has(m.id)) return;
      const at = Number(m.at) || 0;
      if (saved && at <= pointsAt) return;
      pointsHeard.add(m.id);
      pointsAt = Math.max(pointsAt, at);
      lastChange.current = Date.now();
      const s = m.slide;
      // Points and the sermon's title, words only: nothing else belongs on this page.
      if (s?.kind === "text" && s.point === true && Array.isArray(s.lines) && !(saved && Date.now() - at > POINT_STALE_MS)) {
        setSlide({ ...s, image: undefined, images: undefined, local: undefined, canvas: undefined, theme: cleanTheme(s.theme, DEFAULT_DISPLAY.scripture) });
        setWords(true);
        setVisible(true);
      } else setVisible(false);
    };

    const refresh = async () => {
      const { data, error } = await supabase.rpc("screen_state", { p_token: token });
      if (error) {
        // Before migration 0004 there is no screen_state: use the older call.
        const old = await supabase.rpc("get_screen", { p_token: token });
        if (!old.error) apply(old.data as ScreenPayload | null, "saved");
        return;
      }
      // No row: an admin replaced this link. Go blank so a leaked or old link
      // stops showing anything.
      if (data === null) {
        replacedRef.current = true;
        setReplaced(true);
        setVisible(false);
        return;
      }
      replacedRef.current = false;
      setReplaced(false);
      apply((data as { payload: ScreenPayload | null }).payload, "saved");
      hearPoints((data as { points?: Partial<PointsMessage> | null }).points, true);
      // The announcement as saved: up ({ text, at }) or down ({ off, at }).
      const saved = (data as { ticker?: unknown }).ticker;
      if (saved && typeof saved === "object") hearTicker({ type: "ticker", ticker: cleanTicker(saved, isOwnMedia), at: Number((saved as { at?: unknown }).at) || 0 });
    };

    // Private channel: anyone may receive (this page isn't signed in), only
    // the church's members may send (migration 0019). Rebuilt whenever it
    // fails or closes, waiting a little longer each time (up to 10 s).
    let stopped = false;
    let up = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let backoff = 1000;
    // A link that says it's up but delivers nothing: two updates in a row
    // that only came from the saved copy, and it's rebuilt at once, so the
    // screen is back on the fast route without anyone touching it. The read
    // made as the link comes up doesn't count: that one is always "saved".
    let upSince = 0;
    let misses = 0;
    const openedAt = Date.now();
    /** The update on this screen now, for answering the console's pings. */
    let showing: string | null = null;
    /** When the live link last delivered anything (an update or a ping); 0 until a ping has come. */
    let heardAt = 0;
    /** The videos sent ahead to this screen (lib/live/copy-keeper.ts). */
    let keeper: CopyKeeper | null = null;
    function rebuild() {
      const stale = channel;
      channel = null;
      up = false;
      heardAt = 0;
      if (stale) void supabase.removeChannel(stale);
      if (retry) clearTimeout(retry);
      connect();
    }
    function missed(via: ScreenReceipt["via"]) {
      if (via !== "saved") return void (misses = 0);
      if (!up || Date.now() - upSince < 3000) return;
      if (++misses < 2) return;
      misses = 0;
      rebuild();
    }
    const connect = () => {
      if (stopped) return;
      const ch = supabase.channel(screenTopic(token), { config: { private: true } });
      channel = ch;
      ch.on("broadcast", { event: SCREEN_EVENT }, ({ payload }) => {
        heardAt = Date.now();
        apply(payload as ScreenPayload, "live");
      });
      ch.on("broadcast", { event: TICKER_EVENT }, ({ payload }) => {
        heardAt = Date.now();
        if (isTickerMessage(payload)) hearTicker({ ...payload, at: Number(payload.at) || 0 });
      });
      if (pointsOnly)
        ch.on("broadcast", { event: POINTS_EVENT }, ({ payload }) => {
          heardAt = Date.now();
          hearPoints(payload as PointsMessage, false);
        });
      ch.on("broadcast", { event: VIDEO_EVENT }, ({ payload }) => {
        hearLinkVideo(payload as FromConsole);
        keeper?.heard(payload as FromConsole);
      });
      // The console's "still here": answer it (its warning clears once this
      // screen is back on the live link), and fetch an update it names that
      // never arrived here.
      ch.on("broadcast", { event: PING_EVENT }, ({ payload }) => {
        heardAt = Date.now();
        const id = (payload as { id?: unknown } | null)?.id;
        if (typeof id !== "string") return;
        if (id === showing) receipt(id, "live");
        else if (!applied.current.has(id)) void refresh();
      });
      ch.subscribe((status) => {
        if (stopped || channel !== ch) return;
        if (status === "SUBSCRIBED") {
          up = true;
          upSince = Date.now();
          backoff = 1000;
          setLost(false);
          void refresh();
          keeper?.hello();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          up = false;
          setLost(true);
          channel = null;
          void supabase.removeChannel(ch);
          if (retry) clearTimeout(retry);
          retry = setTimeout(connect, backoff);
          backoff = Math.min(backoff * 2, 10_000);
        }
      });
    };

    // Receipts for the consoles: over the network (sent as a plain request,
    // so they get through even when the socket can't), and straight across
    // to a console in this same browser.
    const screenId = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random());
    const label = describe(layout, online, only, tickerOnly, pointsOnly);
    const receipts = supabase.channel(receiptTopic(token), { config: { private: true } });
    const localReceipts = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(localReceiptChannel(token));
    /** How the update on screen came, for a receipt about its sound. */
    let lastVia: ScreenReceipt["via"] = "live";
    function receipt(id: string, via: ScreenReceipt["via"], sound?: ScreenReceipt["sound"]) {
      if (via !== "gone") lastVia = via;
      const r: ScreenReceipt = { screen: screenId, label, id, via, ...(sound && { sound }) };
      localReceipts?.postMessage(r);
      if (via !== "local") void receipts.send({ type: "broadcast", event: RECEIPT_EVENT, payload: r }).catch(() => {});
    }
    // A video this window has no file for: asked of the console that has it.
    const tellConsoles = (m: FromOutput) => void receipts.send({ type: "broadcast", event: VIDEO_EVENT, payload: m }).catch(() => {});
    const closeLinkVideo = openLinkVideo({ screen: screenId, label, send: tellConsoles });
    // Copies of the videos coming up, on the outputs that show videos.
    keeper = tickerOnly || pointsOnly || only || noSlides || layout === "lower" ? null : new CopyKeeper(screenId, label, tellConsoles);
    // A video that should be heard playing silent (the browser wants a click in this window first), and back.
    const soundBlocked = () => {
      if (showing) receipt(showing, lastVia, "blocked");
    };
    const soundOk = () => {
      if (showing) receipt(showing, lastVia, "ok");
    };
    window.addEventListener(SOUND_BLOCKED, soundBlocked);
    window.addEventListener(SOUND_OK, soundOk);
    connect();
    // Closing (the projector window shut, the tab closed): the consoles hear
    // it's gone at once, rather than still counting it for minutes.
    const bye = () => receipt("gone", "gone");
    window.addEventListener("pagehide", bye);

    // When this page runs in the operator's own browser (projector on a
    // second monitor), updates arrive here first, in about a millisecond.
    const local = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(localScreenChannel(token));
    if (local) local.onmessage = (e: MessageEvent<ScreenPayload | TickerMessage>) => (isTickerMessage(e.data) ? hearTicker(e.data) : apply(e.data, "local"));
    const localPoints = !pointsOnly || typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(localPointsChannel(token));
    if (localPoints) localPoints.onmessage = (e: MessageEvent<PointsMessage>) => hearPoints(e.data, false);
    // Videos played from the computer come the same way, file and all.
    const stopVideos = listenLocalVideos(token);

    // The saved copy: every 5 s while the socket is up (a socket can look up
    // and deliver nothing, and a wrong verse must not sit there), every second while it's down.
    let lastRead = Date.now();
    const poll = setInterval(() => {
      // Pings were coming and have stopped: the live link has gone quiet without
      // saying so. Rebuilt now, before the next slide, not after it arrives late.
      if (up && heardAt && Date.now() - heardAt > PING_MS * 2.5) rebuild();
      if (!up || Date.now() - lastRead >= 5_000) {
        lastRead = Date.now();
        void refresh();
      }
    }, 1000);
    return () => {
      stopped = true;
      window.removeEventListener("pagehide", bye);
      bye();
      stopVideos();
      closeLinkVideo();
      keeper?.close();
      local?.close();
      localPoints?.close();
      localReceipts?.close();
      window.removeEventListener(SOUND_BLOCKED, soundBlocked);
      window.removeEventListener(SOUND_OK, soundOk);
      clearInterval(poll);
      if (retry) clearTimeout(retry);
      if (channel) void supabase.removeChannel(channel);
      void supabase.removeChannel(receipts);
    };
  }, [token, only, noSlides, layout, online, tickerOnly, pointsOnly]);

  return (
    <div className="corners-plain fixed inset-0">
      {!tickerOnly && (
      <SlideView
        slide={slide}
        layout={online ? (slide?.kind === "song" ? "lower" : "full") : layout}
        // An announcement on the livestream takes the lower third's place: the
        // lyrics or verse drawn there make way while it crosses the bottom.
        visible={visible && !(!pointsOnly && ticker?.lower && (layout === "lower" || (online && slide?.kind === "song")))}
        showWords={words}
        chroma={online ? CHROMA_GREEN : chroma}
        look={look}
        projector
      />
      )}
      {/* An announcement crossing the screen: at its top or bottom on the
          projector, along the bottom of a livestream lower third if chosen;
          never in the words-in-a-box frame. */}
      {/* The announcements-only output: always, wherever it was asked for. */}
      {ticker && tickerOnly && <TickerBand text={ticker.text} look={{ ...ticker, position: tickerEdge }} />}
      {ticker && !tickerOnly && !pointsOnly && layout !== "frame" && (online || layout === "lower" ? ticker.lower && <TickerBand text={ticker.text} look={ticker} at="bottom" /> : <TickerBand text={ticker.text} look={ticker} />)}
      {/* A dot the operator can see on the projector; invisible to the room from a distance. */}
      {lost && !replaced && <div className="absolute right-3 bottom-3 h-2 w-2 rounded-full bg-warning" title="Reconnecting" />}
      {needsClick && (
        <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center">
          <span className="rounded-full bg-white/10 px-4 py-2 font-sans text-sm text-white/60">Click anywhere or press any key to fill the screen</span>
        </div>
      )}
      {replaced && (
        // Small and dim: readable by the operator up close, not distracting to the room.
        <p className="absolute bottom-4 left-5 font-sans text-sm text-white/40">This output link was replaced. Load the new one from Settings.</p>
      )}
    </div>
  );
}
