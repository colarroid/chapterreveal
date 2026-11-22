"use client";

import { SlidesArt } from "@/components/console-art";
import { CardsThree } from "@phosphor-icons/react";
import { ScreenReceipts } from "@/components/screen-receipts";
import { ChevronLeft, ChevronRight, Clock, Copy, Megaphone, FileUp, Film, FolderInput, FolderPlus, Maximize, Pencil, Play, Plus, Square, StretchHorizontal, StretchVertical, TimerIcon, Trash2, Type, X, Zap } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { SIDE_ACTIONS_ID, SIDE_BUTTON, SideLabel } from "../../header";
import { confirmDialog } from "@/components/confirm";
import { SlideView } from "@/components/slide-view";
import { Button, Chip, IconButton, Kbd, Notice } from "@/components/ui";
import { Dropdown } from "@/components/dropdown";
import { thumbUrl, videoPosterUrl } from "@/lib/media-urls";
import { shrinkPicture } from "@/lib/slides/pictures";
import { DEFAULT_TIMER, parseTimer, serializeTimer, timerUntil, type TimerKind, type TimerSettings } from "@/lib/slides/timer";
import { DisplayQuick } from "@/components/display-quick";
import { cleanDisplay, sameDisplay, type DisplaySettings } from "@/lib/display/theme";
import { askToGoLive, mayProjectHere } from "@/lib/live/present-check";
import { closeProjector, fillProjectorScreen, presentOnProjector, useProjectorOpen } from "@/lib/live/present";
import { CONSOLE_CHANNEL, SCREEN_TAKEN, ScreenSender, TAKEN_ELSEWHERE, type ConsoleMessage } from "@/lib/live/screen";
import { PLAN_LIMITS, planName, type Plan } from "@/lib/plans";
import type { Slide } from "@/lib/scripture/bible";
import { supabaseBrowser } from "@/lib/supabase/client";
import { SideColumn, useMemberQr } from "../member-card";
import { AddSlideChoice } from "./add-slide";
import { CanvasEditor, type Uploaded } from "./canvas-editor";
import { CanvasView } from "@/components/canvas-view";
import { canvasPictures, canvasWords, emptyCanvas, parseCanvas, type CanvasDoc } from "@/lib/slides/canvas";
import { isOwnMedia } from "@/lib/display/theme";
import { ImportPresentation } from "./import";
import { LocalVideoPanel } from "./local-video";
import { LocalVideoHost, type VideoStatus } from "@/lib/live/local-video";
import { forgetFile, pickVideo as pickVideoFile, rememberFile, videoDuration } from "@/lib/slides/local-files";
import { DEFAULT_LOCAL_VIDEO, formatDuration, parseLocalVideo, serializeLocalVideo, type LocalVideoSettings } from "@/lib/slides/local-video";
import { useLeaveWarning } from "@/lib/use-leave-warning";
import { useOrigin } from "@/lib/use-origin";
import { useConsoleActive } from "../active";
import { LiveTakenNotice, type TakenFrom } from "../live-taken";
import { CLEAR_SCREEN, clearScreen, isClearKey, isNextKey, isPrevKey } from "../shortcuts";
import { InfoTip, SwitchTrack, Tooltip } from "@/components/motion";

/** A named set of slides ("Sunday announcements"), migration 0033. */
export interface SlideDeck {
  id: string;
  name: string;
  position: number;
}

const DECK_KEY = "reedark.slideDeck";

/**
 * Quick slides: always there, no presentation to make first. A text, a picture
 * or a countdown goes up straight away; it's kept here (the slides with no
 * presentation) and can be moved into one later.
 */
const QUICK: SlideDeck = { id: "quick", name: "Quick slides", position: -1 };
const isQuick = (d: SlideDeck | null) => d?.id === QUICK.id;

/** A presentation made before it has a name: the name is asked for last, once its slides are in. */
const UNTITLED = "Untitled presentation";

/** A new slide being made: choosing what it is, writing its words, setting a countdown, a video or an import. */
type Adding = "choose" | "text" | "timer" | "import";
const LOOP_KEY = "reedark.slideLoop";
/** How long each slide stays up when a presentation plays on its own. */
const LOOP_SECONDS = [5, 8, 10, 15, 20, 30];
/** How many of the following slides' pictures the projector fetches ahead. */
const PRELOAD_AHEAD = 3;

export interface SavedSlide {
  /** The presentation it's in. */
  deck_id: string | null;
  id: string;
  kind: "text" | "image" | "video" | "countdown" | "clock" | "local_video" | "canvas";
  title: string;
  body: string;
  image_url: string | null;
  /** Picture slides: their pictures, side by side on screen. */
  images?: { url: string; public_id: string }[];
  position: number;
  /** Free plan: when a picture or video slide is removed. */
  expires_at?: string | null;
  /** Picture slides: full height (the default) or full width on screen. */
  fit?: "height" | "width";
  /** Text slides: the title shows on screen as a heading above the lines. */
  heading?: boolean;
  /** Canvas slides: the page as designed (lib/slides/canvas.ts, migration 0088). */
  canvas?: unknown;
}

const IMAGE_MAX = 8 * 1024 * 1024;
const DAY = 86_400_000;

/** "Deletes in 3 days", for Free plan pictures and videos. */
function expiresIn(iso: string): string {
  const days = Math.ceil((new Date(iso).getTime() - Date.now()) / DAY);
  return days <= 1 ? "Deletes within a day" : `Deletes in ${days} days`;
}

/** Slides with a file: they count against the Free plan and expire on it. */
const isMedia = (s: SavedSlide): s is SavedSlide & { kind: "image" | "video" } => s.kind === "image" || s.kind === "video";
const isTimer = (s: SavedSlide): s is SavedSlide & { kind: "countdown" | "clock" } => s.kind === "countdown" || s.kind === "clock";
/** A video played from the computer (migration 0044): no file stored, so not media. */
const isLocal = (s: SavedSlide) => s.kind === "local_video";

/** Uploads one file to Cloudinary; returns its id there. `adding`: to an existing slide. */
async function uploadFile(file: File, video: boolean, adding: boolean, onProgress: (f: number) => void): Promise<string> {
  const signRes = await fetch("/api/slides/sign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind: video ? "video" : "image", adding }),
  });
  const signed = await signRes.json().catch(() => ({}));
  if (!signRes.ok) throw new Error(signed.error ?? "Couldn't start the upload.");
  const form = new FormData();
  for (const [k, v] of Object.entries(signed.fields as Record<string, string>)) form.append(k, v);
  form.append("file", file, file.name);
  const uploaded = await new Promise<{ public_id: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", signed.url);
    xhr.upload.onprogress = (e) => e.total && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      const d = JSON.parse(xhr.responseText || "{}");
      if (xhr.status >= 200 && xhr.status < 300) resolve(d);
      else reject(new Error(d.error?.message ? `Upload failed: ${d.error.message}` : "Upload failed."));
    };
    xhr.onerror = () => reject(new Error("Upload failed. Check the connection and try again."));
    xhr.send(form);
  });
  return uploaded.public_id;
}

/** A picture for a designed slide: into the church's storage, as the projector loads it. */
async function uploadCanvasPicture(file: File): Promise<Uploaded | { error: string }> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return { error: "Use a JPG, PNG or WebP picture." };
  if (file.size > IMAGE_MAX) return { error: "That picture is over 8 MB. Save a smaller copy (1920 pixels wide is plenty)." };
  return uploadFile(file, false, true, () => {}).then(
    (id) => ({ url: `https://res.cloudinary.com/${process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME}/image/upload/f_auto,q_auto,w_1920,c_limit/${id}`, public_id: id }),
    (e: unknown) => ({ error: e instanceof Error ? e.message : "Upload failed." }),
  );
}

/** Pictures a designed slide no longer shows: deleted from storage unless another slide shows them (api/slides/canvas-files). */
function discardCanvasPictures(publicIds: string[]) {
  void fetch("/api/slides/canvas-files", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ public_ids: publicIds }), keepalive: true }).catch(() => {});
}

/** A canvas slide's page, read safely (only this app's own pictures). */
const canvasOf = (s: SavedSlide): CanvasDoc => parseCanvas(s.canvas, isOwnMedia);

/** What goes to the screen for a saved slide. A countdown counts to an instant worked out now. */
function toSlide(s: SavedSlide): Slide {
  if (s.kind === "canvas") return { kind: "canvas", canvas: canvasOf(s), label: s.title, translation: "", lines: [] };
  if (isLocal(s)) {
    const v = parseLocalVideo(s.body);
    return { kind: "video", local: s.id, muted: v.muted, end: v.end, label: s.title, translation: "", lines: [] };
  }
  if (isMedia(s)) {
    return { kind: s.kind, image: s.image_url ?? "", images: s.images?.map((i) => i.url), fit: s.fit === "width" ? "width" : "height", label: s.title, translation: "", lines: [] };
  }
  if (isTimer(s)) {
    const t = parseTimer(s.body);
    return { kind: s.kind, label: s.title, translation: "", lines: [], message: t.message, after: t.after, until: s.kind === "countdown" ? timerUntil(t) : undefined };
  }
  return { kind: "text", label: s.title, heading: s.heading && s.title.trim() ? s.title.trim() : undefined, translation: "", lines: s.body.split("\n").filter((l) => l.trim()).map((text) => ({ verse: 0, text })) };
}

/** The pictures of a slide, as the projector loads them. */
const picturesOf = (s: SavedSlide): string[] => (s.kind === "canvas" ? canvasPictures(canvasOf(s)) : s.kind === "image" ? (s.images?.length ? s.images.map((i) => i.url) : s.image_url ? [s.image_url] : []) : []);

const nameOf = (s: SavedSlide) =>
  s.title ||
  (s.kind === "canvas" ? canvasWords(canvasOf(s)) || "Designed slide" : "") || (s.kind === "image" ? "Picture" : s.kind === "video" || s.kind === "local_video" ? "Video" : s.kind === "countdown" ? "Countdown" : s.kind === "clock" ? "Clock" : s.body.split("\n").find((l) => l.trim()) || "Text slide");

export function Slides({
  churchId,
  userId,
  screenToken,
  display: initialDisplay,
  canEditDisplay,
  plan,
  initial,
  decks: initialDecks,
}: {
  churchId: string;
  userId: string;
  screenToken: string;
  display: DisplaySettings;
  canEditDisplay: boolean;
  plan: Plan;
  initial: SavedSlide[];
  decks: SlideDeck[];
}) {
  const active = useConsoleActive();
  const [all, setSlides] = useState(initial);

  // ---- Presentations ------------------------------------------------------------
  // The open one's slides are the ones listed, stepped through and shown; the
  // last one opened is opened again next time.
  const [decks, setDecks] = useState(initialDecks);
  // Quick slides unless this computer had a presentation open (or the list).
  const [deckId, setDeckId] = useState<string | null>(QUICK.id);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(DECK_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- this computer's choice, known only in the browser
      if (saved && initialDecks.some((d) => d.id === saved)) setDeckId(saved);
    } catch {}
  }, [initialDecks]);
  const openDeck = useCallback((id: string | null) => {
    setDeckId(id);
    try {
      localStorage.setItem(DECK_KEY, id ?? "list");
    } catch {}
  }, []);
  const deck = deckId === QUICK.id ? QUICK : (decks.find((d) => d.id === deckId) ?? null);
  /** Where a slide goes in the database: its presentation, or none for Quick slides. */
  const dbDeck = isQuick(deck) ? null : (deck?.id ?? null);
  const slides = useMemo(() => (deck ? all.filter((x) => x.deck_id === (isQuick(deck) ? null : deck.id)) : []), [all, deck]);
  /** A new slide being made: choosing what it is, writing its words, or setting a countdown. */
  const [addingTo, setAddingTo] = useState<{ deck: string | null; kind: Adding } | null>(null);
  // Leaving the presentation leaves it behind (coming back doesn't reopen it).
  if (addingTo && addingTo.deck !== deckId) setAddingTo(null);
  const adding = addingTo && addingTo.deck === deckId ? addingTo.kind : null;
  const setAdding = (kind: Adding | null, deck = deckId) => setAddingTo(kind ? { deck, kind } : null);
  // Free plan pictures and videos leave the list the moment they expire
  // (the files go when the page is next opened).
  useEffect(() => {
    const t = setInterval(() => {
      const now = Date.now();
      setSlides((all) => (all.some((s) => s.expires_at && new Date(s.expires_at).getTime() <= now) ? all.filter((s) => !s.expires_at || new Date(s.expires_at).getTime() > now) : all));
    }, 60_000);
    return () => clearInterval(t);
  }, []);
  // The Free plan's allowance: picture and video slides kept at a time.
  const limits = PLAN_LIMITS[plan];
  const limit = limits.slide;
  const mediaCount = all.filter(isMedia).length;
  const full = mediaCount >= limit;
  const [chosen, setSelected] = useState<string | null>(null);
  /**
   * The page being designed in the main panel: Slides opens on a new one,
   * and a designed slide opens in it when picked. `key` keeps one editor
   * while a new page gets its id on its first save.
   */
  const [designing, setDesigning] = useState<{ key: string; slideId: string | null } | null>({ key: "new-0", slideId: null });
  /** Each new page's id once it's saved, by editor key (read at once by the next save, before React has re-rendered). */
  const designIds = useRef(new Map<string, string>());
  // The slide chosen while it's in the open presentation, else its first; none while a new page is being designed.
  const drafting = designing !== null && designing.slideId === null;
  const selected = drafting ? null : chosen && slides.some((x) => x.id === chosen) ? chosen : (slides[0]?.id ?? null);
  // Live, as in the other consoles: while on, the selected slide is on
  // screen; off, slides only preview here and the screen is blank. Starts
  // off; L toggles it, Esc turns it off.
  const [isLive, setIsLive] = useState(false);
  // Live went off because another computer took the screen.
  const [elsewhere, setElsewhere] = useState(false);
  /** Live went off here because something else took the screen: told in a pill. */
  const [takenFrom, setTakenFrom] = useState<TakenFrom | null>(null);
  const liveRef = useRef(false);
  /** Announcements playing (see below): read by everything that would otherwise put the picked slide on screen. */
  const announcingRef = useRef<{ deck: string | null; slide: string } | null>(null);
  /** What's playing: the presentation (null: Quick slides) and the slide on screen now. */
  const [announcing, setAnnouncing] = useState<{ deck: string | null; slide: string; started: number } | null>(null);
  const onAir = isLive && !announcing ? selected : null;
  const [editing, setEditing] = useState<SavedSlide | null>(null);
  const [error, setError] = useState("");
  /** "Video slides are Pro": shown when a Free church presses Video. */
  const [upsell, setUpsell] = useState<null | "video" | "import">(null);
  /** "12 slides imported.", for a few seconds after an import. */
  const [imported, setImported] = useState("");
  useEffect(() => {
    if (!imported) return;
    const t = setTimeout(() => setImported(""), 6000);
    return () => clearTimeout(t);
  }, [imported]);
  const [uploading, setUploading] = useState<number | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const addInput = useRef<HTMLInputElement>(null);
  useLeaveWarning(uploading !== null);

  // ---- The screen ------------------------------------------------------------
  const [token, setToken] = useState(screenToken);
  const [display, setDisplay] = useState(initialDisplay);
  // Saved in Settings, here or on another computer: used straight away.
  const onMessage = useCallback((m: ConsoleMessage) => {
    if (m?.type === "screen-token" && m.token) setToken(m.token);
    else if (m?.type === "display") setDisplay((d) => sameDisplay(d, cleanDisplay(m.display)));
  }, []);
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const bc = new BroadcastChannel(CONSOLE_CHANNEL);
    bc.onmessage = (e: MessageEvent<ConsoleMessage>) => onMessage(e.data);
    return () => bc.close();
  }, [onMessage]);
  const screen = useRef<ScreenSender | null>(null);
  useEffect(() => {
    if (!token) return;
    const s = new ScreenSender(supabaseBrowser(), churchId, token);
    s.onMessage = onMessage;
    screen.current = s;
    return () => s.close();
  }, [churchId, token, onMessage]);

  // Videos from the computer: the file goes to the projector window in this
  // browser, and it says where it's up to (lib/live/local-video.ts).
  const videos = useRef<LocalVideoHost | null>(null);
  const [videoStatus, setVideoStatus] = useState<{ s: VideoStatus; at: number } | null>(null);
  useEffect(() => {
    if (!token) return;
    const h = new LocalVideoHost(token);
    h.onStatus = (st) => setVideoStatus({ s: st, at: Date.now() });
    // "Go to the next slide" when it ends: only if it's still the one up.
    h.onEnded = (id) => {
      if (!liveRef.current || currentRef.current?.id !== id) return;
      const list = slidesRef.current;
      const next = list[list.findIndex((x) => x.id === id) + 1];
      if (next) select(next);
    };
    videos.current = h;
    return () => h.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- select reads refs only
  }, [token]);
  // A file picked again for a slide: its panel looks for it again.
  const [videoFound, setVideoFound] = useState(0);

  // Live stays on while another console is open (Auto keeps following the
  // sermon), until another console puts something on the screen: then this
  // one's Live goes off, so it can't knock that off again.
  useEffect(() => {
    const onTaken = (e: Event) => {
      const by = (e as CustomEvent).detail;
      if (by === screen.current) return;
      // Only when it was live here and another computer took it: then say so,
      // plainly (../live-taken.tsx). Another console on this computer was the
      // operator's own move: nothing to tell them.
      if (liveRef.current && by === TAKEN_ELSEWHERE) setTakenFrom("computer");
      liveRef.current = false;
      setIsLive(false);
      stopAnnouncing();
      setElsewhere(by === TAKEN_ELSEWHERE);
    };
    window.addEventListener(SCREEN_TAKEN, onTaken);
    return () => window.removeEventListener(SCREEN_TAKEN, onTaken);
  }, []);
  // Text slides, countdowns and clocks wear the church's slides look (Design
  // → Slides). A change while one is live redraws the screen.
  const shownLook = useRef(display.slides);
  useEffect(() => {
    if (!screen.current) return;
    screen.current.theme = display.slides;
    if (shownLook.current === display.slides) return;
    shownLook.current = display.slides;
    const cur = currentRef.current;
    if (liveRef.current && !announcingRef.current && cur && !isMedia(cur)) void screen.current.show(toSlide(cur));
  }, [display, token]);

  // The open presentation's slides, for what comes after the selected one.
  const slidesRef = useRef<SavedSlide[]>([]);
  /** The following slides' pictures, for the projector to fetch before they're up. */
  const nextPictures = (s: SavedSlide): string[] => {
    const list = slidesRef.current;
    const i = list.findIndex((x) => x.id === s.id);
    return list.slice(i + 1, i + 1 + PRELOAD_AHEAD).flatMap(picturesOf);
  };

  const dropQrRef = useRef<() => void>(() => {});
  /** Selects a slide; while live, it goes on screen too. */
  const select = useCallback((s: SavedSlide) => {
    dropQrRef.current(); // a slide going up replaces the members' QR code
    currentRef.current = s; // at once, so Live switched on right after uses it
    setSelected(s.id);
    // A designed slide opens in the editor; anything else shows as it is.
    setDesigning(s.kind === "canvas" ? { key: s.id, slideId: s.id } : null);
    // While announcements play, picking a slide only shows it here.
    if (liveRef.current && !announcingRef.current) void screen.current?.show(toSlide(s), nextPictures(s));
  }, []);
  // The selected slide, read when Live is switched on.
  const currentRef = useRef<SavedSlide | null>(null);
  const goLive = useCallback((on: boolean) => {
    dropQrRef.current();
    liveRef.current = on;
    setIsLive(on);
    if (!on) stopAnnouncing();
    const cur = currentRef.current;
    void screen.current?.show(on && cur ? toSlide(cur) : null, on && cur ? nextPictures(cur) : undefined);
  }, []);
  // The member card's QR code, when it's put on screen from this console
  // (member-card.tsx): it shows in the preview, Live goes on, and taking it
  // off puts back what was there.
  const qrBefore = useRef<{ live: boolean } | null>(null);
  const takeQr = useCallback((slide: Slide) => {
    qrBefore.current ??= { live: liveRef.current };
    liveRef.current = true;
    setIsLive(true);
    void screen.current?.show(slide);
  }, []);
  const giveQr = useCallback(() => {
    const before = qrBefore.current;
    qrBefore.current = null;
    if (before) goLive(before.live);
  }, [goLive]);
  const { qr, drop: dropQr } = useMemberQr(active, takeQr, giveQr);
  useEffect(() => {
    dropQrRef.current = () => {
      qrBefore.current = null;
      dropQr();
    };
  }, [dropQr]);
  // Going live asks first when another computer (or tab) has something on
  // the screen (lib/live/present-check.ts); going off never asks.
  const liveOn = useCallback(async () => {
    if (!(await mayProjectHere(screen.current))) return;
    setElsewhere(false);
    setTakenFrom(null);
    goLive(true);
  }, [goLive]);
  const toggleLive = useCallback(() => {
    if (liveRef.current) goLive(false);
    else void liveOn();
  }, [goLive, liveOn]);

  const origin = useOrigin();
  const outputUrl = token && origin ? `${origin}/screen/${token}` : "";
  const [presenting, setPresenting] = useState(false);
  const [projectorOpen, syncProjector, projectorFull] = useProjectorOpen();
  async function present() {
    if (!outputUrl) return;
    if (!liveRef.current) {
      if (screen.current?.otherOnScreen()) await liveOn();
      else if (await askToGoLive("slides")) goLive(true);
    }
    setPresenting(true);
    await presentOnProjector(outputUrl);
    setPresenting(false);
    syncProjector();
  }

  // The keys a presenter remote sends (Page Down, Page Up; many send
  // Space and B) and the usual ones: arrows step through the list (on screen
  // too while live), Enter goes live with the selected slide, L toggles
  // Live, Esc and B turn it off (a blank screen).
  useEffect(() => {
    // Only the console on screen answers the keyboard (see ../active.ts).
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (editing || e.ctrlKey || e.metaKey || e.altKey || t.closest("input, textarea, [contenteditable], [role=dialog], dialog, button[role=switch]")) return;
      const i = slides.findIndex((s) => s.id === selected);
      // The same keys in every console (../shortcuts.tsx).
      if (isNextKey(e.key)) {
        e.preventDefault();
        const next = slides[Math.min(slides.length - 1, i + 1)];
        if (next) select(next);
      } else if (isPrevKey(e.key)) {
        e.preventDefault();
        const prev = slides[Math.max(0, i - 1)];
        if (prev) select(prev);
      } else if (e.key === "Enter") {
        if (!liveRef.current && currentRef.current) {
          e.preventDefault();
          void liveOn();
        }
      } else if (e.key === "l" || e.key === "L") {
        e.preventDefault();
        toggleLive();
      } else if (isClearKey(e.key)) {
        // Not live here: whatever another console put up comes off.
        if (liveRef.current) goLive(false);
        else clearScreen();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, slides, selected, editing, select, goLive, toggleLive, liveOn]);
  // Esc or B in another console: the slide comes off if it's up.
  useEffect(() => {
    const off = () => liveRef.current && goLive(false);
    window.addEventListener(CLEAR_SCREEN, off);
    return () => window.removeEventListener(CLEAR_SCREEN, off);
  }, [goLive]);

  // ---- Announcements -------------------------------------------------------------
  // A presentation going round on the screen on its own, like a slideshow,
  // each slide up for a set time, for as long as it's wanted (before the
  // service, after it, at a break). It plays whatever is open here: the
  // console stays free to browse, edit and design meanwhile (picking a slide
  // only shows it here). It stops with Stop, with Live, or when anything
  // else goes on the screen (a verse from Scriptures, another computer).
  const [loopSeconds, setLoopSeconds] = useState(10);
  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(LOOP_KEY));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- this computer's choice, known only in the browser
      if (LOOP_SECONDS.includes(saved)) setLoopSeconds(saved);
    } catch {}
  }, []);
  const chooseLoopSeconds = (n: number) => {
    setLoopSeconds(n);
    try {
      localStorage.setItem(LOOP_KEY, String(n));
    } catch {}
  };
  const allRef = useRef(all);
  useEffect(() => {
    allRef.current = all;
  }, [all]);
  /** A presentation's slides in order, as they are now (one deleted meanwhile is skipped). */
  const deckSlides = (deck: string | null) => allRef.current.filter((x) => x.deck_id === deck).sort((x, y) => x.position - y.position);
  const putUp = (deck: string | null, s: SavedSlide) => {
    const list = deckSlides(deck);
    const i = list.findIndex((x) => x.id === s.id);
    announcingRef.current = { deck, slide: s.id };
    setAnnouncing({ deck, slide: s.id, started: Date.now() });
    void screen.current?.show(toSlide(s), [...list.slice(i + 1), ...list].slice(0, PRELOAD_AHEAD).flatMap(picturesOf));
  };
  /** The next (or previous) slide of what's playing, round and round. */
  const stepAnnouncing = (by: 1 | -1) => {
    const now = announcingRef.current;
    if (!now) return;
    const list = deckSlides(now.deck);
    if (!list.length) return stopAnnouncing();
    const i = list.findIndex((x) => x.id === now.slide);
    putUp(now.deck, list[(Math.max(i, by === 1 ? -1 : 0) + by + list.length) % list.length]);
  };
  async function startAnnouncing(deck: string | null) {
    const first = deckSlides(deck)[0];
    if (!first) return;
    dropQrRef.current();
    if (!liveRef.current) {
      // Asks first when another computer is projecting, as going live does.
      if (!(await mayProjectHere(screen.current))) return;
      setElsewhere(false);
      setTakenFrom(null);
      liveRef.current = true;
      setIsLive(true);
    }
    putUp(deck, first);
  }
  /** Stops going round; what's up stays until Live goes off or something replaces it. */
  function stopAnnouncing() {
    announcingRef.current = null;
    setAnnouncing(null);
  }
  /** Stop, and the screen goes blank. */
  const endAnnouncing = () => {
    stopAnnouncing();
    goLive(false);
  };
  // Round it goes. Restarted on each slide, so Next and Previous give the new one its full time.
  useEffect(() => {
    if (!announcing) return;
    const t = setTimeout(() => stepAnnouncing(1), loopSeconds * 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new timer for each slide put up
  }, [announcing, loopSeconds]);
  /** A slide put on screen now from the list (double-click): announcements make way. */
  const showNow = (s: SavedSlide) => {
    stopAnnouncing();
    select(s);
    if (!liveRef.current) void liveOn();
    else void screen.current?.show(toSlide(s), nextPictures(s));
  };
  const announcingDeck = announcing ? (announcing.deck === null ? QUICK : (decks.find((d) => d.id === announcing.deck) ?? null)) : null;
  const announcingList = announcing ? all.filter((x) => x.deck_id === announcing.deck).sort((x, y) => x.position - y.position) : [];
  const announcingAt = announcing ? announcingList.findIndex((x) => x.id === announcing.slide) : -1;

  // ---- Saving -----------------------------------------------------------------
  const nextPosition = () => (slides.length ? Math.max(...slides.map((s) => s.position)) + 1 : 0);
  // The plan's limits on presentations and their slides (Free: 2, of 10 each).
  const deckFull = slides.length >= limits.deckSlides;
  // Pictures in the open presentation, every picture on its slides (Free: 4).
  const deckPictures = slides.reduce((n, x) => n + (x.kind === "image" ? (x.images?.length ?? 1) : 0), 0);
  const deckRoom = limits.deckImages - deckPictures;
  /** Room for no more pictures: the presentation's, or the plan's picture slides. */
  const picturesFull = full || deckRoom <= 0;
  /** Too many pictures for the presentation: why, or null. */
  const overDeck = (n: number) =>
    n > deckRoom
      ? deckRoom <= 0
        ? `This presentation has its ${limits.deckImages} pictures, the most on the ${planName(plan)} plan. Take one off, or upgrade.`
        : `This presentation has room for ${deckRoom} more picture${deckRoom === 1 ? "" : "s"} on the ${planName(plan)} plan (${limits.deckImages} in a presentation).`
      : null;
  const decksFull = decks.length >= limits.decks;

  async function saveText(title: string, body: string, heading: boolean, existing: SavedSlide | null): Promise<string | void> {
    const supabase = supabaseBrowser();
    const row = { title: title.trim().slice(0, 120), body: body.trim().slice(0, 2000), heading: heading && !!title.trim(), updated_at: new Date().toISOString() };
    const columns = "id, kind, title, body, image_url, position, deck_id, fit, heading";
    const { data, error } = existing
      ? await supabase.from("slides").update(row).eq("id", existing.id).select(columns).single()
      : await supabase
          .from("slides")
          .insert({ ...row, church_id: churchId, kind: "text", position: nextPosition(), deck_id: dbDeck, created_by: userId })
          .select(columns)
          .single();
    if (error?.message.includes("heading")) return "Headings on slides need migration 0039. Ask your admin to run it.";
    if (error || !data) return error?.message ?? "Couldn't save the slide.";
    const saved = data as SavedSlide;
    setSlides((all) => (existing ? all.map((s) => (s.id === saved.id ? saved : s)) : [...all, saved]));
    setSelected(saved.id);
    setEditing(null);
    setAdding(null);
    // Edited while on screen: the screen shows the new words.
    if (liveRef.current && !announcingRef.current && selected === saved.id) void screen.current?.show(toSlide(saved));
  }

  /** A countdown or clock slide: its settings in the body. */
  async function saveTimer(kind: TimerKind, title: string, t: TimerSettings, existing: SavedSlide | null): Promise<string | void> {
    const supabase = supabaseBrowser();
    const row = { kind, title: title.trim().slice(0, 120), body: serializeTimer(t), updated_at: new Date().toISOString() };
    const columns = "id, kind, title, body, image_url, position, deck_id, fit, heading";
    const { data, error } = existing
      ? await supabase.from("slides").update(row).eq("id", existing.id).select(columns).single()
      : await supabase
          .from("slides")
          .insert({ ...row, church_id: churchId, position: nextPosition(), deck_id: dbDeck, created_by: userId })
          .select(columns)
          .single();
    if (error?.message.includes("slides_kind_check") || error?.message.includes("slides_media_check")) return "Countdown and clock slides need migration 0041. Ask your admin to run it.";
    if (error || !data) return error?.message ?? "Couldn't save the slide.";
    const saved = data as SavedSlide;
    setSlides((all) => (existing ? all.map((s) => (s.id === saved.id ? saved : s)) : [...all, saved]));
    setSelected(saved.id);
    setEditing(null);
    setAdding(null);
    currentRef.current = saved;
    if (liveRef.current && !announcingRef.current && selected === saved.id) void screen.current?.show(toSlide(saved));
  }

  /** "Untitled 01", "Untitled 02"…: the next free name for a new page saved before it's named. */
  const untitled = () => {
    const taken = all.map((x) => /^Untitled (\d+)$/.exec(x.title)?.[1]).filter(Boolean).map(Number);
    return `Untitled ${String((taken.length ? Math.max(...taken) : 0) + 1).padStart(2, "0")}`;
  };

  /**
   * Saves a designed (canvas) slide: makes it the first time (in the open
   * presentation, or Quick slides), updates it after. Its page goes in
   * slides.canvas (migration 0088).
   */
  async function storeDesign(doc: CanvasDoc, title: string, id: string | null): Promise<SavedSlide | string> {
    const supabase = supabaseBrowser();
    const name = (title.trim() || (id ? "" : untitled())).slice(0, 120);
    const row = { kind: "canvas", title: name, body: "", canvas: doc, updated_at: new Date().toISOString() };
    const columns = "id, kind, title, body, image_url, position, deck_id, fit, heading, canvas";
    const { data, error } = id
      ? await supabase.from("slides").update(row).eq("id", id).select(columns).single()
      : await supabase
          .from("slides")
          .insert({ ...row, church_id: churchId, position: nextPosition(), deck_id: dbDeck, created_by: userId })
          .select(columns)
          .single();
    if (error?.message.includes("canvas") || error?.message.includes("slides_kind_check")) return "Designed slides need migration 0088. Ask your admin to run it.";
    if (error || !data) return error?.message ?? "Couldn't save the slide.";
    const saved = data as SavedSlide;
    setSlides((all) => (all.some((s) => s.id === saved.id) ? all.map((s) => (s.id === saved.id ? saved : s)) : [...all, saved]));
    // On screen while it's changed: the screen shows the new page.
    if (liveRef.current && !announcingRef.current && currentRef.current?.id === saved.id) {
      currentRef.current = saved;
      void screen.current?.show(toSlide(saved));
    }
    return saved;
  }

  /** The page in the editor, saved (the editor calls this a moment after each change). */
  async function saveDesign(key: string, doc: CanvasDoc, title: string): Promise<{ title: string } | { error: string }> {
    const id = designIds.current.get(key) ?? (key.startsWith("new-") ? null : key);
    const got = await storeDesign(doc, title, id);
    if (typeof got === "string") return { error: got };
    if (!id) {
      // A new page, just made: it's in the list now, picked (Quick slides opens if no presentation was).
      designIds.current.set(key, got.id);
      if (!deck) openDeck(QUICK.id);
      currentRef.current = got;
      setSelected(got.id);
      setDesigning((d) => (d && d.key === key ? { key, slideId: got.id } : d));
    }
    return { title: got.title };
  }

  /** A new page in the editor. */
  const newDesign = () => {
    setAdding(null);
    setDesigning({ key: `new-${Date.now()}`, slideId: null });
  };

  /** A copy of a text, countdown or clock slide at the end of the presentation. (Pictures aren't copied: each file is one slide's.) */
  async function duplicate(s: SavedSlide) {
    setError("");
    const copy = s.kind === "canvas" ? await storeDesign(canvasOf(s), `${s.title || "Designed slide"} copy`.slice(0, 120), null) : null;
    const err = typeof copy === "string" ? copy : copy ? undefined : isTimer(s) ? await saveTimer(s.kind as TimerKind, s.title, parseTimer(s.body), null) : await saveText(s.title, s.body, !!s.heading, null);
    if (err) setError(err);
  }

  /** Puts a slide at the end of another presentation (or Quick slides). The database checks that presentation's room. */
  async function moveToDeck(s: SavedSlide, to: string) {
    setError("");
    const target = to === QUICK.id ? QUICK : decks.find((d) => d.id === to);
    const targetId = to === QUICK.id ? null : to;
    if (!target || targetId === s.deck_id) return;
    const inTarget = all.filter((x) => x.deck_id === targetId);
    if (inTarget.length >= limits.deckSlides) return setError(`"${target.name}" has ${limits.deckSlides} slides, the most on the ${planName(plan)} plan.`);
    const position = inTarget.length ? Math.max(...inTarget.map((x) => x.position)) + 1 : 0;
    const { error: e } = await supabaseBrowser().from("slides").update({ deck_id: targetId, position, updated_at: new Date().toISOString() }).eq("id", s.id);
    if (e) return setError(e.message);
    if (liveRef.current && !announcingRef.current && selected === s.id) void screen.current?.show(null);
    setSlides((list) => list.map((x) => (x.id === s.id ? { ...x, deck_id: targetId, position } : x)));
  }

  /** Puts a presentation before another (or, with null, last), and saves the new places. */
  async function moveDeck(id: string, before: string | null) {
    if (id === before) return;
    const order = decks.filter((d) => d.id !== id);
    const moved = decks.find((d) => d.id === id);
    const at = before === null ? order.length : order.findIndex((d) => d.id === before);
    if (!moved || at < 0) return;
    order.splice(at, 0, moved);
    const next = order.map((d, position) => ({ ...d, position }));
    const previous = decks;
    setDecks(next);
    const changed = next.filter((d) => previous.find((o) => o.id === d.id)?.position !== d.position);
    const supabase = supabaseBrowser();
    const results = await Promise.all(changed.map((d) => supabase.from("slide_decks").update({ position: d.position }).eq("id", d.id)));
    const failed = results.find((r) => r.error);
    if (failed) {
      setDecks(previous);
      setError(failed.error!.message);
    }
  }

  /** Checks picked files: pictures (up to the plan's per-slide number) or one video. */
  function checkFiles(files: File[], room: number): string | null {
    const videos = files.filter((f) => f.type.startsWith("video/"));
    // Videos aren't uploaded: they play from this computer (the Video button).
    if (videos.length) return "Videos play from this computer and aren't uploaded. Use Video, then choose the file.";
    if (files.some((f) => !/^image\/(jpeg|png|webp)$/.test(f.type))) return "Use JPG, PNG or WebP pictures.";
    if (files.some((f) => !f.type.startsWith("video/") && f.size > IMAGE_MAX)) return "A picture is over 8 MB. Save a smaller copy (1920 pixels wide is plenty).";
    if (!videos.length && files.length > room)
      return room <= 0 ? `This slide already has ${limits.slideImages} pictures, the most on the ${planName(plan)} plan.` : `Pick up to ${room} picture${room === 1 ? "" : "s"}: the ${planName(plan)} plan shows ${limits.slideImages} on one slide.`;
    return null;
  }

  /** Uploads several files one after another, with one progress bar for all. */
  async function uploadAll(files: File[], adding: boolean): Promise<string[]> {
    const ids: string[] = [];
    for (let i = 0; i < files.length; i++) {
      const video = files[i].type.startsWith("video/");
      ids.push(await uploadFile(files[i], video, adding, (f) => setUploading((i + f) / files.length)));
    }
    return ids;
  }

  /**
   * Pictures made projector-sized here before they go up (a phone photo is
   * far bigger than the screen needs), with a plain message for one the
   * browser can't read. Videos go as they are.
   */
  async function prepare(files: File[]): Promise<File[] | null> {
    try {
      return await Promise.all(files.map((f) => (f.type.startsWith("video/") ? Promise.resolve(f) : shrinkPicture(f))));
    } catch (e) {
      setError(e instanceof Error ? e.message : "That picture couldn't be read.");
      return null;
    }
  }

  /** A new slide from the picked pictures (side by side) or video. */
  async function upload(picked: File[]) {
    setError("");
    setUploading(0);
    const files = await prepare(picked);
    if (!files) return setUploading(null);
    const problem = checkFiles(files, limits.slideImages) ?? (files[0]?.type.startsWith("video/") ? null : overDeck(files.length));
    if (problem) {
      setUploading(null);
      return setError(problem);
    }
    const video = files[0].type.startsWith("video/");
    try {
      const ids = await uploadAll(files, false);
      const res = await fetch("/api/slides", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: video ? "video" : "image", public_ids: ids, title: files[0].name.replace(/\.[^.]+$/, "").slice(0, 120), position: nextPosition(), deck_id: dbDeck }),
      });
      const saved = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(saved.error ?? "Couldn't save the upload.");
      setSlides((all) => [...all, saved as SavedSlide]);
      select(saved as SavedSlide);
      setAdding(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setUploading(null);
    }
  }

  /** Saves a picture slide's new list of pictures (adding or taking some off). */
  async function setPictures(s: SavedSlide, publicIds: string[]) {
    const res = await fetch(`/api/slides/${s.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ public_ids: publicIds }) });
    const saved = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(saved.error ?? "Couldn't change the pictures.");
    setSlides((all) => all.map((x) => (x.id === s.id ? (saved as SavedSlide) : x)));
    currentRef.current = saved as SavedSlide;
    if (liveRef.current && !announcingRef.current && selected === s.id) void screen.current?.show(toSlide(saved as SavedSlide));
  }

  /** A picture slide's fit: full height or full width. On screen at once if it's up. */
  async function setFit(s: SavedSlide, fit: "height" | "width") {
    const next = { ...s, fit };
    setSlides((list) => list.map((x) => (x.id === s.id ? next : x)));
    currentRef.current = next;
    if (liveRef.current && !announcingRef.current && selected === s.id) void screen.current?.show(toSlide(next));
    const { error: e } = await supabaseBrowser().from("slides").update({ fit }).eq("id", s.id);
    if (e) {
      setSlides((list) => list.map((x) => (x.id === s.id ? s : x)));
      setError(/fit/.test(e.message) ? "Saving the fit needs migration 0034. Ask your admin to run it." : e.message);
    }
  }

  async function addPictures(s: SavedSlide, picked: File[]) {
    setError("");
    setUploading(0);
    const files = await prepare(picked);
    if (!files) return setUploading(null);
    const have = s.images?.length ?? 1;
    const problem = checkFiles(files, limits.slideImages - have) ?? overDeck(files.length);
    if (problem) {
      setUploading(null);
      return setError(problem);
    }
    try {
      const ids = await uploadAll(files, true);
      await setPictures(s, [...(s.images ?? []).map((i) => i.public_id), ...ids]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setUploading(null);
    }
  }

  async function removePicture(s: SavedSlide, publicId: string) {
    setError("");
    try {
      await setPictures(s, (s.images ?? []).map((i) => i.public_id).filter((p) => p !== publicId));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't remove the picture.");
    }
  }

  async function remove(s: SavedSlide) {
    const ok = await confirmDialog({ title: `Delete "${nameOf(s)}"?`, body: "It's removed from your church's slides.", confirmLabel: "Delete", danger: true });
    if (!ok) return;
    const res = await fetch(`/api/slides/${s.id}`, { method: "DELETE" });
    if (!res.ok) return setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Couldn't delete it.");
    if (liveRef.current && !announcingRef.current && selected === s.id) void screen.current?.show(null);
    if (isLocal(s)) void forgetFile(s.id);
    setSlides((all) => all.filter((x) => x.id !== s.id));
    setSelected((cur) => (cur === s.id ? null : cur));
  }

  // ---- Making, renaming and deleting presentations -----------------------------
  const [naming, setNaming] = useState<null | "new" | "rename">(null);
  /**
   * What a new presentation opens on once it's named: its first slide,
   * importing one, or the Quick slides moved into it ("Save as presentation").
   */
  const [afterNaming, setAfterNaming] = useState<"choose" | "import" | "quick">("choose");
  const newDeck = (then: "choose" | "import" | "quick") => {
    if (decksFull) return setDeckUpsell(true);
    if (then !== "quick") return void startDeck(then);
    setAfterNaming(then);
    setNaming("new");
  };
  /**
   * A new presentation, untitled, opened on its first slide (or the file to
   * import). It's named last: a box at its top asks for the name.
   */
  async function startDeck(then: "choose" | "import") {
    setError("");
    const position = decks.length ? Math.max(...decks.map((d) => d.position)) + 1 : 0;
    const { data, error: e } = await supabaseBrowser().from("slide_decks").insert({ church_id: churchId, name: UNTITLED, position, created_by: userId }).select("id, name, position").single();
    if (e || !data) return setError(e?.message ?? "Couldn't make the presentation.");
    const made = data as SlideDeck;
    setDecks((list) => [...list, made]);
    openDeck(made.id);
    setAdding(then, made.id);
  }
  /** Names a presentation (the box at the top of an untitled one). */
  async function nameDeck(d: SlideDeck, name: string): Promise<string | void> {
    const clean = name.trim().slice(0, 80);
    if (!clean) return "Give the presentation a name.";
    const { error: e } = await supabaseBrowser().from("slide_decks").update({ name: clean, updated_at: new Date().toISOString() }).eq("id", d.id);
    if (e) return e.message;
    setDecks((list) => list.map((x) => (x.id === d.id ? { ...x, name: clean } : x)));
  }
  // An untitled presentation left with no slides in it is removed, so empty ones don't pile up.
  const left = useRef<string | null>(null);
  const decksNow = useRef(decks);
  const slidesNow = useRef(all);
  useEffect(() => {
    decksNow.current = decks;
    slidesNow.current = all;
  });
  useEffect(() => {
    const was = left.current;
    left.current = deckId;
    if (!was || was === deckId || was === QUICK.id) return;
    const d = decksNow.current.find((x) => x.id === was);
    if (d?.name !== UNTITLED || slidesNow.current.some((x) => x.deck_id === was)) return;
    void supabaseBrowser()
      .from("slide_decks")
      .delete()
      .eq("id", was)
      .then(({ error: e }) => {
        if (!e) setDecks((list) => list.filter((x) => x.id !== was));
      });
  }, [deckId]);
  /** "Delete one or upgrade": shown when + New is pressed at the plan's presentations. */
  const [deckUpsell, setDeckUpsell] = useState(false);
  async function saveDeck(name: string): Promise<string | void> {
    const clean = name.trim().slice(0, 80);
    if (!clean) return "Give the presentation a name.";
    const supabase = supabaseBrowser();
    if (naming === "rename" && deck) {
      const { error: e } = await supabase.from("slide_decks").update({ name: clean, updated_at: new Date().toISOString() }).eq("id", deck.id);
      if (e) return e.message;
      setDecks((list) => list.map((d) => (d.id === deck.id ? { ...d, name: clean } : d)));
    } else {
      const position = decks.length ? Math.max(...decks.map((d) => d.position)) + 1 : 0;
      const { data, error: e } = await supabase.from("slide_decks").insert({ church_id: churchId, name: clean, position, created_by: userId }).select("id, name, position").single();
      if (e || !data) return e?.message ?? "Couldn't make the presentation.";
      const made = data as SlideDeck;
      setDecks((list) => [...list, made]);
      if (afterNaming === "quick") {
        // Every quick slide, in its order, into the new presentation; Quick slides is empty again.
        const { error: moveError } = await supabase.from("slides").update({ deck_id: made.id, updated_at: new Date().toISOString() }).eq("church_id", churchId).is("deck_id", null);
        if (moveError) {
          setNaming(null);
          return setError(`"${clean}" was made, but the quick slides couldn't go into it: ${moveError.message}`);
        }
        setSlides((list) => list.map((x) => (x.deck_id === null ? { ...x, deck_id: made.id } : x)));
        openDeck(made.id);
      } else {
        openDeck(made.id);
        // Straight on to its first slide, or to the file to import.
        setAdding(afterNaming, made.id);
      }
    }
    setNaming(null);
  }

  async function removeDeck(d: SlideDeck) {
    const inIt = all.filter((x) => x.deck_id === d.id);
    const ok = await confirmDialog({
      title: `Delete "${d.name}"?`,
      body: inIt.length ? `Its ${inIt.length} slide${inIt.length === 1 ? "" : "s"} go too. This can't be undone.` : "This can't be undone.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    // In one go through the server, files and all (an imported PowerPoint
    // is one file). If a file can't be deleted, nothing is: the
    // presentation stays, so nothing is left behind in storage.
    const res = await fetch("/api/slides/delete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ deck_id: d.id }) });
    if (!res.ok) return setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? `Couldn't delete "${d.name}". Try again.`);
    for (const x of inIt.filter(isLocal)) void forgetFile(x.id);
    if (liveRef.current && !announcingRef.current && inIt.some((x) => x.id === selected)) void screen.current?.show(null);
    setSlides((list) => list.filter((x) => x.deck_id !== d.id));
    setDecks((list) => list.filter((x) => x.id !== d.id));
    if (deckId === d.id) openDeck(null);
  }

  // Choosing what a new slide is.
  const pickText = () => {
    setDesigning(null);
    setAdding("text");
  };
  const pickDesign = newDesign;
  const pickTimer = () => {
    setDesigning(null);
    setAdding("timer");
  };
  const pickPicture = () => fileInput.current?.click();
  // Videos play from this computer, never uploaded: the file never leaves it.
  const pickVideo = () => (limits.videoSlides ? void addLocalVideo() : setUpsell("video"));

  // Browsers that can't remember files pick one the usual way, for this visit.
  const localInput = useRef<HTMLInputElement>(null);
  const localPicked = useRef<((f: File | null) => void) | null>(null);
  const pickFallback = () =>
    new Promise<File | null>((resolve) => {
      localPicked.current = resolve;
      localInput.current?.click();
    });

  /** Asks for a video file and checks the browser can play it. Null: cancelled, or a problem (shown). */
  async function chooseVideoFile() {
    setError("");
    let picked: Awaited<ReturnType<typeof pickVideoFile>>;
    try {
      picked = await pickVideoFile(pickFallback);
    } catch {
      setError("Couldn't open that file. Try again.");
      return null;
    }
    if (!picked) return null;
    const duration = await videoDuration(picked.file);
    if (duration === null) {
      setError(`"${picked.file.name}" can't play in the browser. Export it as MP4 (H.264) and choose that.`);
      return null;
    }
    return { ...picked, duration };
  }

  /** A video from this computer: saved by its name, never uploaded. */
  async function addLocalVideo() {
    const picked = await chooseVideoFile();
    if (!picked) return;
    const settings: LocalVideoSettings = { ...DEFAULT_LOCAL_VIDEO, file: picked.file.name, size: picked.file.size, duration: picked.duration };
    const { data, error: e } = await supabaseBrowser()
      .from("slides")
      .insert({ church_id: churchId, kind: "local_video", title: picked.file.name.replace(/\.[^.]+$/, "").slice(0, 120), body: serializeLocalVideo(settings), position: nextPosition(), deck_id: dbDeck, created_by: userId })
      .select("id, kind, title, body, image_url, position, deck_id, fit, heading")
      .single();
    if (e || !data) {
      return setError(/local_video|kind_check|media_check/.test(e?.message ?? "") ? "Videos from this computer need migration 0044. Ask your admin to run it." : (e?.message ?? "Couldn't add the video."));
    }
    const saved = data as SavedSlide;
    if (picked.handle) await rememberFile(saved.id, picked.handle);
    videos.current?.offer(saved.id, picked.file);
    setSlides((all) => [...all, saved]);
    setAdding(null);
    select(saved);
  }

  /** Finds a slide's video on this computer again (moved, or first time on this computer). */
  async function findLocalVideo(s: SavedSlide) {
    const picked = await chooseVideoFile();
    if (!picked) return;
    if (picked.handle) await rememberFile(s.id, picked.handle);
    videos.current?.offer(s.id, picked.file);
    const v = parseLocalVideo(s.body);
    if (v.file !== picked.file.name || v.size !== picked.file.size) await saveLocalVideo(s, { file: picked.file.name, size: picked.file.size, duration: picked.duration });
    setVideoFound((n) => n + 1);
  }

  /** Changes how a video from the computer plays; on screen at once if it's up. */
  async function saveLocalVideo(s: SavedSlide, patch: Partial<LocalVideoSettings>) {
    const next = { ...s, body: serializeLocalVideo({ ...parseLocalVideo(s.body), ...patch }) };
    setSlides((list) => list.map((x) => (x.id === s.id ? next : x)));
    if (currentRef.current?.id === s.id) currentRef.current = next;
    if (liveRef.current && !announcingRef.current && selected === s.id) void screen.current?.show(toSlide(next));
    const { error: e } = await supabaseBrowser().from("slides").update({ body: next.body, updated_at: new Date().toISOString() }).eq("id", s.id);
    if (e) setError(e.message);
  }
  // Every plan imports presentations (plans differ only in service time).
  const pickImport = () => {
    setDesigning(null);
    setAdding("import");
  };
  /** An imported presentation's slides, at the end of the open one. */
  const addImported = (added: SavedSlide[], note: string) => {
    setSlides((all) => [...all, ...added]);
    setAdding(null);
    if (added[0]) select(added[0]);
    setImported(note);
  };

  // ---- Reordering: drag a slide (or a presentation) onto another to put it there -----------------
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropOn, setDropOn] = useState<string | null>(null);
  const [draggingDeck, setDraggingDeck] = useState<string | null>(null);
  const [dropOnDeck, setDropOnDeck] = useState<string | null>(null);
  /** Puts a slide before another (or, with null, at the end). */
  async function move(id: string, before: string | null) {
    if (id === before) return;
    const order = slides.filter((s) => s.id !== id);
    const others = all.filter((x) => x.deck_id !== dbDeck);
    const at = before === null ? order.length : order.findIndex((s) => s.id === before);
    const moved = slides.find((s) => s.id === id);
    if (!moved || at < 0) return;
    order.splice(at, 0, moved);
    const next = order.map((s, position) => ({ ...s, position }));
    const previous = slides;
    setSlides([...others, ...next]);
    // Only rows whose place changed are saved.
    const changed = next.filter((s) => previous.find((o) => o.id === s.id)?.position !== s.position);
    const supabase = supabaseBrowser();
    const results = await Promise.all(changed.map((s) => supabase.from("slides").update({ position: s.position }).eq("id", s.id)));
    const failed = results.find((r) => r.error);
    if (failed) {
      setSlides([...others, ...previous]);
      setError(failed.error!.message);
    }
  }

  const current = slides.find((s) => s.id === selected) ?? null;
  // The designed slide open in the editor (gone if it was deleted).
  const designSlide = designing?.slideId ? (all.find((s) => s.id === designing.slideId) ?? null) : null;
  const designGone = !!designing?.slideId && !designSlide;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the slide it was editing was deleted
    if (designGone) setDesigning(null);
  }, [designGone]);
  // Worked out once per selection, so a countdown "for 10 minutes" doesn't restart on every render.
  const previewSlide = useMemo(() => (current ? toSlide(current) : null), [current]);
  // The open presentation's slides, for the callbacks.
  useEffect(() => {
    slidesRef.current = slides;
  }, [slides]);
  // Files dragged in from the desktop land as new slides.
  const [droppingFiles, setDroppingFiles] = useState(false);
  const hasFiles = (e: React.DragEvent) => !dragging && [...e.dataTransfer.types].includes("Files");
  useEffect(() => {
    currentRef.current = current;
  }, [current]);

  return (
    <div className="flex flex-col gap-4 py-4 pr-4 lg:grid lg:h-dvh lg:min-h-[520px] lg:grid-cols-[minmax(0,1fr)_minmax(320px,400px)]">
      {/* Preview and screen controls */}
        <LiveTakenNotice from={takenFrom} onGoLive={() => void liveOn()} onDismiss={() => setTakenFrom(null)} />
      <div className="flex min-h-0 flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2 card px-4 py-3">
          <ScreenReceipts token={token} />
          <button
            type="button"
            role="switch"
            aria-checked={isLive}
            onClick={toggleLive}
            className="inline-flex h-9 items-center gap-2 rounded-full bg-surface-2 pr-2 pl-3 text-sm font-semibold transition hover:bg-surface-3"
          >
            Live
            <Kbd>L</Kbd>
            <SwitchTrack on={isLive} tone="live" />
          </button>
          <InfoTip label="What Live does" attention={!isLive && elsewhere}>
            {isLive
              ? "Live: the slide you pick is on the screen. L or Esc blanks it."
              : elsewhere
                ? "Not live here: another computer is projecting. Turn on Live to project from this one instead (you're asked first)."
                : "Not live: the screen is blank, and the slides you pick show in the preview only. Turn on Live, or press L, to put them on the screen."}
          </InfoTip>
          {/* The open presentation as announcements: round and round on the screen, on its own. */}
          {deck && slides.length > 0 && !announcing && (
            <Button size="sm" variant="outline" className="h-9!" onClick={() => void startAnnouncing(dbDeck)} title={`Play these slides round on the screen, each up for ${loopSeconds} seconds, until you stop them`}>
              <Megaphone size={14} /> Play announcements
            </Button>
          )}
          {/* The same height as the Live switch beside them. */}
          <div className="ml-auto flex flex-wrap items-center gap-1">
            {projectorOpen && !projectorFull && (
              <Button size="sm" variant="outline" className="h-9!" onClick={fillProjectorScreen} title="The projector window isn't full screen yet. Click to fill it.">
                <Maximize size={14} /> Fill projector screen
              </Button>
            )}
            {projectorOpen ? (
              <Button size="sm" variant="secondary" className="h-9!" onClick={() => (closeProjector(), syncProjector())}>
                <CardsThree size={16} weight="fill" /> Stop presenting
              </Button>
            ) : (
              // Stop presenting stays whatever is open; starting needs a presentation.
              deck && (
                <Button size="sm" className="h-9!" loading={presenting} disabled={!outputUrl} onClick={() => void present()}>
                  <CardsThree size={16} weight="bold" /> Present
                </Button>
              )
            )}
            {canEditDisplay && <DisplayQuick churchId={churchId} kind="slides" display={display} onChange={setDisplay} drop="down" />}
          </div>
        </div>

        {announcing && (
          <AnnouncementsBar
            name={announcingDeck?.name ?? "Announcements"}
            at={announcingAt}
            count={announcingList.length}
            slide={announcingList[announcingAt] ?? null}
            started={announcing.started}
            seconds={loopSeconds}
            onSeconds={chooseLoopSeconds}
            onPrev={() => stepAnnouncing(-1)}
            onNext={() => stepAnnouncing(1)}
            onStop={endAnnouncing}
          />
        )}
        {announcing && <AnnouncementsSideButton onStop={endAnnouncing} />}

        {upsell && (
          <Notice tone="info">
            {upsell === "import" ? "Importing PowerPoint, Google Slides and PDF presentations is on the Pro plan." : "Video slides are on the Pro plan."}{" "}
            {/* A new tab, so a service in progress here isn't left. */}
            <a href="/pricing" target="_blank" rel="noopener" className="font-semibold underline">
              See plans
            </a>
          </Notice>
        )}
        {error && <Notice tone="error">{error}</Notice>}
        {imported && <Notice tone="ok">{imported}</Notice>}

        <div className="flex min-h-0 flex-1 flex-col card p-3">
          {designing && !designGone && (!isLive || announcing) && !qr && adding !== "choose" && uploading === null ? (
            // The page being designed (Slides opens on a new one): it saves itself as it changes.
            <CanvasEditor
              key={designing.key}
              initial={designSlide ? canvasOf(designSlide) : emptyCanvas()}
              title={designSlide?.title ?? ""}
              save={(doc, title) => saveDesign(designing.key, doc, title)}
              upload={uploadCanvasPicture}
              discard={discardCanvasPictures}
              onVideo={() => {
                if (!deck) openDeck(QUICK.id);
                pickVideo();
              }}
              onCountdown={() => {
                setDesigning(null);
                if (!deck) openDeck(QUICK.id);
                setAdding("timer", deck ? deckId : QUICK.id);
              }}
              footer={
                designSlide && (
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="min-w-0 flex-1 truncate text-xs text-muted">Arrows or Space to step · Enter to go live · Esc to blank (click outside the page first)</p>
                    <div role="toolbar" aria-label="This slide" className="inline-flex items-center gap-0.5 rounded-full bg-surface-2 p-1 ring-1 ring-line">
                      <ToolbarButton label="New design" onClick={newDesign}>
                        <Plus size={15} />
                      </ToolbarButton>
                      <ToolbarButton label={deckFull ? "This presentation is full" : "Duplicate (a copy at the end)"} onClick={() => void duplicate(designSlide)} disabled={deckFull}>
                        <Copy size={15} />
                      </ToolbarButton>
                      {[QUICK, ...decks].filter((d) => d.id !== (designSlide.deck_id ?? QUICK.id)).length > 0 && (
                        <MoveMenu
                          label={designSlide.deck_id === null ? "Save to a presentation" : "Move to…"}
                          options={[QUICK, ...decks].filter((d) => d.id !== (designSlide.deck_id ?? QUICK.id))}
                          onPick={(id) => void moveToDeck(designSlide, id)}
                        />
                      )}
                      <span aria-hidden className="mx-0.5 h-5 w-px bg-line-strong" />
                      <ToolbarButton label="Delete this slide" danger onClick={() => void remove(designSlide)}>
                        <Trash2 size={15} />
                      </ToolbarButton>
                    </div>
                  </div>
                )
              }
            />
          ) : deck && slides.length > 0 && (adding === "choose" || uploading !== null) ? (
            // Adding a slide: what is it? Here, large, as for a presentation's first slide.
            <div className="grid flex-1 place-items-center p-4">
              <AddSlideChoice
                big
                videoAllowed={limits.videoSlides}
                pro
                mediaFull={picturesFull}
                uploading={uploading}
                onText={pickText}
                onDesign={pickDesign}
                onPicture={pickPicture}
                onVideo={pickVideo}
                onTimer={pickTimer}
                onImport={isQuick(deck) ? () => void newDeck("import") : pickImport}
                onCancel={() => setAdding(null)}
              />
            </div>
          ) : qr && !current ? (
            // The members' QR code is up and no slide is chosen: just what's on screen.
            <div className="overflow-hidden rounded-lg ring-2 ring-negative">
              <div className="aspect-video">
                <SlideView slide={qr} muted />
              </div>
            </div>
          ) : current ? (
            <>
              <div className={`overflow-hidden rounded-lg ${qr || onAir === current.id ? "ring-2 ring-negative" : "ring-1 ring-line"}`}>
                <div className="group relative aspect-video">
                  {/* The members' QR code, while it's on screen, in its own look. */}
                  <SlideView slide={qr ?? previewSlide} theme={!qr && !isMedia(current) ? display.slides : undefined} muted />
                  {/* Picture slides: full height (the default) or full width. Always shown. */}
                  {!qr && current.kind === "image" && (
                    <button
                      type="button"
                      onClick={() => void setFit(current, current.fit === "width" ? "height" : "width")}
                      title={current.fit === "width" ? "Fit height: show each picture's full height" : "Fill width: stretch each picture across the screen"}
                      aria-label={current.fit === "width" ? "Fit height" : "Fill width"}
                      className="absolute right-2 bottom-2 z-10 inline-flex h-8 items-center gap-1.5 rounded-full bg-black/70 px-3 text-xs font-bold text-white ring-1 ring-white/25 backdrop-blur-sm transition hover:bg-black/85 active:scale-[0.97]"
                    >
                      {current.fit === "width" ? <StretchVertical size={14} /> : <StretchHorizontal size={14} />}
                      {current.fit === "width" ? "Fit height" : "Fill width"}
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <p className="min-w-0 basis-full truncate font-bold sm:flex-1 sm:basis-auto">{nameOf(current)}</p>
                {!qr && onAir === current.id && <Chip tone="live">On screen</Chip>}
                {/* The slide's actions, as one bar of icons, each named on hover. Put away while Live is on:
                    nothing is edited, moved or deleted by a misclick while it's on the screen. */}
                {!isLive && (
                <div role="toolbar" aria-label="This slide" className="inline-flex items-center gap-0.5 rounded-full bg-surface-2 p-1 ring-1 ring-line">
                  {!isMedia(current) && !isLocal(current) && current.kind !== "canvas" && (
                    <>
                      <ToolbarButton label="Edit" onClick={() => setEditing(current)}>
                        <Pencil size={15} />
                      </ToolbarButton>
                      <ToolbarButton label={deckFull ? "This presentation is full" : "Duplicate (a copy at the end)"} onClick={() => void duplicate(current)} disabled={deckFull}>
                        <Copy size={15} />
                      </ToolbarButton>
                    </>
                  )}
                  {[QUICK, ...decks].filter((d) => d.id !== deckId).length > 0 && (
                    <MoveMenu
                      label={isQuick(deck) ? "Save to a presentation" : "Move to…"}
                      options={[QUICK, ...decks].filter((d) => d.id !== deckId)}
                      onPick={(id) => void moveToDeck(current, id)}
                    />
                  )}
                  <span aria-hidden className="mx-0.5 h-5 w-px bg-line-strong" />
                  {/* This slide only; the whole presentation goes from the bin beside its name. */}
                  <ToolbarButton label="Delete this slide" danger onClick={() => void remove(current)}>
                    <Trash2 size={15} />
                  </ToolbarButton>
                </div>
                )}
                {isLive && <span className="text-xs text-faint">Turn Live off to edit</span>}
              </div>
              {isLocal(current) && (
                <LocalVideoPanel
                  key={`${current.id}:${videoFound}`}
                  slideId={current.id}
                  settings={parseLocalVideo(current.body)}
                  host={videos.current}
                  onAir={onAir === current.id}
                  status={videoStatus}
                  onChange={(patch) => void saveLocalVideo(current, patch)}
                  onFind={() => void findLocalVideo(current)}
                />
              )}
              {/* A picture slide's pictures: add up to the plan's number, or take one off. */}
              {current.kind === "image" && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {(current.images ?? []).map((img) => (
                    <div key={img.public_id} className="group relative h-12 w-20 overflow-hidden rounded bg-black ring-1 ring-line">
                      {/* eslint-disable-next-line @next/next/no-img-element -- a small copy of the church's own picture */}
                      <img src={thumbUrl(img.url)} alt="" className="h-full w-full object-cover" />
                      {(current.images?.length ?? 0) > 1 && (
                        <button
                          type="button"
                          aria-label="Take this picture off the slide"
                          onClick={() => void removePicture(current, img.public_id)}
                          className="absolute top-0.5 right-0.5 grid h-5 w-5 place-items-center rounded-full bg-black/70 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100"
                        >
                          <X size={11} />
                        </button>
                      )}
                    </div>
                  ))}
                  {(current.images?.length ?? 1) < limits.slideImages && deckRoom > 0 && (
                    <button
                      type="button"
                      disabled={uploading !== null}
                      onClick={() => addInput.current?.click()}
                      className="grid h-12 w-20 place-items-center rounded border-2 border-dashed border-line-strong text-muted transition hover:text-ink disabled:opacity-40"
                      title={`Add a picture beside it (up to ${limits.slideImages} on the ${planName(plan)} plan)`}
                    >
                      <Plus size={16} />
                    </button>
                  )}
                  <span className="text-xs text-faint">
                    {current.images?.length ?? 1} of {limits.slideImages} pictures on this slide
                  </span>
                </div>
              )}
              <p className="mt-2 text-xs text-muted">Arrows or Space to step · Enter to go live · Esc to blank</p>
            </>
          ) : deck && !slides.length && adding !== "text" && adding !== "import" ? (
            <div className="grid flex-1 place-items-center p-4">
              <AddSlideChoice
                big
                first
                videoAllowed={limits.videoSlides}
                pro
                mediaFull={picturesFull}
                uploading={uploading}
                onText={pickText}
                onDesign={pickDesign}
                onPicture={pickPicture}
                onVideo={pickVideo}
                onTimer={pickTimer}
                onImport={isQuick(deck) ? () => void newDeck("import") : pickImport}
              />
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center text-center text-sm text-muted">
              <SlidesArt size={52} className="mb-4 text-ink" />
              <p className="max-w-xs">
                {deck
                  ? adding === "text"
                    ? "Write the slide's words on the right."
                    : adding === "timer"
                      ? "Set the countdown on the right."
                      : adding === "import"
                        ? "Choose the presentation on the right."
                        : "Pick a slide on the right."
                  : "Show a slide now, or build a presentation."}
              </p>
              {!deck && (
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <Button size="sm" onClick={() => openDeck(QUICK.id)}>
                    <Zap size={14} /> Show something now
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => newDeck("choose")}>
                    <Plus size={14} /> Build a presentation
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Presentations, or the open one's slides */}
      <SideColumn>
      <aside className="flex min-h-[420px] flex-1 flex-col gap-3 card p-3 lg:min-h-0">
        {!deck ? (
          <>
            <div className="flex items-center gap-2 px-1 pt-1">
              <h2 className="font-bold">Presentations</h2>
              <span className="text-sm text-faint tabular-nums">{decks.length}</span>
              <Button
                size="sm"
                variant="secondary"
                className="ml-auto"
                title="Make a presentation, then add its slides"
                // At the Free plan's presentations: say how to get another instead.
                onClick={() => newDeck("choose")}
              >
                <Plus size={14} /> New
              </Button>
            </div>
            {naming === "new" && <DeckName onCancel={() => setNaming(null)} onSave={saveDeck} />}
            {deckUpsell && decksFull && (
              <Notice tone="info">
                You have {limits.decks} presentations, the most on the {planName(plan)} plan. To make another, delete one you no longer need, or upgrade to Pro for
                unlimited presentations.{" "}
                {/* A new tab, so a service in progress here isn't left. */}
                <a href="/pricing" target="_blank" rel="noopener" className="font-semibold underline">
                  See plans
                </a>
              </Notice>
            )}
            {Number.isFinite(limits.decks) && !(deckUpsell && decksFull) && (
              <p className={`px-1 text-xs ${decksFull ? "font-semibold text-warning" : "text-faint"}`}>
                {decks.length} of {limits.decks} presentations on the {planName(plan)} plan, up to {limits.deckImages} pictures each.
                {decksFull && " Delete one to make another, or upgrade."}
              </p>
            )}
            <ol className="-mx-1 min-h-0 flex-1 space-y-1 overflow-y-auto px-1">
              {/* Always first, and always there: slides shown without a presentation. */}
              {(() => {
                const quick = all.filter((x) => x.deck_id === null).sort((x, y) => x.position - y.position);
                return (
                  <li className="group flex items-center gap-1 rounded-lg bg-accent-fill/[0.07] transition hover:bg-accent-fill/[0.12]">
                    {quick.length > 0 && <PlayDeckButton playing={announcing?.deck === null} onPlay={() => void startAnnouncing(null)} />}
                    <button type="button" onClick={() => openDeck(QUICK.id)} className="order-first flex min-w-0 flex-1 items-center gap-3 p-2 text-left">
                      {quick[0] ? <Thumb slide={quick[0]} /> : <span className="grid h-9 w-16 shrink-0 place-items-center rounded bg-accent-fill/15 text-accent"><Zap size={16} /></span>}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{QUICK.name}</span>
                        <span className="block text-xs text-muted">{quick.length ? `${quick.length} slide${quick.length === 1 ? "" : "s"}` : "Show without a presentation"}</span>
                      </span>
                    </button>
                  </li>
                );
              })()}
              {decks.map((d) => {
                const inIt = all.filter((x) => x.deck_id === d.id).sort((x, y) => x.position - y.position);
                return (
                  <li
                    key={d.id}
                    draggable
                    onDragStart={(e) => {
                      setDraggingDeck(d.id);
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onDragOver={(e) => {
                      if (!draggingDeck) return;
                      e.preventDefault();
                      setDropOnDeck(d.id);
                    }}
                    onDragLeave={() => setDropOnDeck((cur) => (cur === d.id ? null : cur))}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (draggingDeck) void moveDeck(draggingDeck, d.id);
                      setDraggingDeck(null);
                      setDropOnDeck(null);
                    }}
                    onDragEnd={() => {
                      setDraggingDeck(null);
                      setDropOnDeck(null);
                    }}
                    className={`group flex cursor-grab items-center gap-1 rounded-lg transition hover:bg-surface-2 active:cursor-grabbing ${dropOnDeck === d.id && draggingDeck !== d.id ? "ring-2 ring-accent" : ""} ${draggingDeck === d.id ? "opacity-40" : ""}`}
                    title="Drag to reorder"
                  >
                    {inIt.length > 0 && (
                      <PlayDeckButton playing={announcing?.deck === d.id} onPlay={() => void startAnnouncing(d.id)} />
                    )}
                    <button type="button" onClick={() => openDeck(d.id)} className="order-first flex min-w-0 flex-1 items-center gap-3 p-2 text-left">
                      <Thumb slide={inIt[0]} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{d.name}</span>
                        <span className="block text-xs text-muted">
                          {inIt.length} slide{inIt.length === 1 ? "" : "s"}
                        </span>
                      </span>
                    </button>
                    {!isLive && (
                      <IconButton label="Delete presentation" onClick={() => void removeDeck(d)} className="mr-1 h-8 w-8 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-negative">
                        <Trash2 size={14} />
                      </IconButton>
                    )}
                  </li>
                );
              })}
              {draggingDeck && (
                <li
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropOnDeck("end");
                  }}
                  onDragLeave={() => setDropOnDeck((cur) => (cur === "end" ? null : cur))}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (draggingDeck) void moveDeck(draggingDeck, null);
                    setDraggingDeck(null);
                    setDropOnDeck(null);
                  }}
                  className={`h-8 rounded-lg border-2 border-dashed ${dropOnDeck === "end" ? "border-accent" : "border-line-strong"}`}
                />
              )}
              {!decks.length && naming !== "new" && (
                <li className="px-4 py-10 text-center">
                  <p className="text-sm text-muted">No presentations yet.</p>
                  <Button size="sm" variant="secondary" className="mt-4" onClick={() => newDeck("choose")}>
                    <Plus size={13} /> New
                  </Button>
                </li>
              )}
            </ol>
          </>
        ) : (
          <>
            <div className="flex items-center gap-1 pt-1">
              {!isQuick(deck) && (
                <IconButton label="Back to Quick slides and your presentations" onClick={() => openDeck(QUICK.id)} className="h-8 w-8">
                  <ChevronLeft size={16} />
                </IconButton>
              )}
              {naming === "rename" ? (
                <div className="min-w-0 flex-1">
                  <DeckName initial={deck.name} onCancel={() => setNaming(null)} onSave={saveDeck} />
                </div>
              ) : (
                <>
                  <h2 className="min-w-0 truncate font-bold">{deck.name}</h2>
                  <span className="text-sm text-faint tabular-nums">
                    {slides.length}
                    {Number.isFinite(limits.deckSlides) ? `/${limits.deckSlides}` : ""}
                  </span>
                  {/* From Quick slides: a presentation from a file, or a new one. */}
                  {/* Importing, renaming and deleting presentations wait until Live is off. */}
                  {isQuick(deck) && !isLive && (
                    <span className="ml-auto flex gap-1.5">
                      <Button size="sm" variant="secondary" onClick={() => newDeck("import")} title="Import PowerPoint, Google Slides or PDF as a presentation">
                        <FileUp size={13} /> Import
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => newDeck("choose")} title="Make a presentation, then add its slides">
                        <Plus size={13} /> New
                      </Button>
                    </span>
                  )}
                  {!isQuick(deck) && !isLive && (
                    <span className="ml-auto flex">
                      <IconButton label="Rename presentation" onClick={() => setNaming("rename")} className="h-8 w-8">
                        <Pencil size={14} />
                      </IconButton>
                      <IconButton label="Delete presentation" onClick={() => void removeDeck(deck)} className="h-8 w-8 hover:text-negative">
                        <Trash2 size={14} />
                      </IconButton>
                    </span>
                  )}
                </>
              )}
            </div>

            {/* Which of the church's looks the presentation's text slides wear. */}
            {!isQuick(deck) && deck.name === UNTITLED && naming !== "rename" && (
              <div className="space-y-1.5 rounded-lg bg-accent-fill/10 p-2">
                <p className="px-1 text-xs font-semibold">{slides.length ? "Name this presentation" : "Add slides, then name it"}</p>
                {/* After an import, the file's name is offered. */}
                <DeckName key={slides[0]?.id ?? "empty"} initial={slides[0]?.title && slides.length > 1 ? slides[0].title.replace(/\s*\(\d+\)$/, "") : ""} focus={false} saveLabel="Save" onSave={(name) => nameDeck(deck, name)} />
              </div>
            )}
            {isQuick(deck) && (
              <div className="space-y-2 px-1">
                {slides.length > 0 && !(naming === "new" && afterNaming === "quick") && (
                  <Button size="sm" variant="secondary" onClick={() => newDeck("quick")} title="Keep these slides as a presentation">
                    <FolderPlus size={13} /> Save as presentation
                  </Button>
                )}
                {naming === "new" && afterNaming === "quick" && <DeckName onCancel={() => setNaming(null)} onSave={saveDeck} />}
              </div>
            )}

            {editing && isTimer(editing) && (
              <TimerEditor key={editing.id} existing={editing} onCancel={() => setEditing(null)} onSave={(kind, title, t) => saveTimer(kind, title, t, editing)} />
            )}
            {editing && !isTimer(editing) && editing.kind !== "canvas" && (
              <TextEditor key={editing.id} existing={editing} onCancel={() => setEditing(null)} onSave={(title, body, heading) => saveText(title, body, heading, editing)} />
            )}

            {/* The Free plan's allowance: pictures in this presentation; text is unlimited. */}
            {Number.isFinite(limits.deckImages) && (
              <p className={`px-1 text-xs ${picturesFull ? "font-semibold text-warning" : "text-faint"}`}>
                {Math.min(deckPictures, limits.deckImages)} of {limits.deckImages} pictures in this presentation on the {planName(plan)} plan, up to {limits.slideImages} on a slide, kept 7
                days.
                {picturesFull ? " Take one off to add another, or upgrade." : " Text slides are unlimited."}
              </p>
            )}

            <ol
              className={`-mx-1 min-h-0 flex-1 space-y-1 overflow-y-auto rounded-lg px-1 transition ${droppingFiles ? "ring-2 ring-accent" : ""}`}
              onDragOver={(e) => {
                if (!hasFiles(e)) return;
                e.preventDefault();
                setDroppingFiles(true);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setDroppingFiles(false);
              }}
              onDrop={(e) => {
                if (!hasFiles(e)) return;
                e.preventDefault();
                setDroppingFiles(false);
                const files = [...e.dataTransfer.files];
                if (files.length && uploading === null) void upload(files);
              }}
            >
              {slides.map((s, i) => (
                <li
                  key={s.id}
                  draggable
                  onDragStart={(e) => {
                    setDragging(s.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragOver={(e) => {
                    if (!dragging) return;
                    e.preventDefault();
                    setDropOn(s.id);
                  }}
                  onDragLeave={() => setDropOn((cur) => (cur === s.id ? null : cur))}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragging) void move(dragging, s.id);
                    setDragging(null);
                    setDropOn(null);
                  }}
                  onDragEnd={() => {
                    setDragging(null);
                    setDropOn(null);
                  }}
                  className={`group relative rounded-lg ${dropOn === s.id && dragging !== s.id ? "ring-2 ring-accent" : ""} ${dragging === s.id ? "opacity-40" : ""}`}
                >
                  <button
                    type="button"
                    onClick={() => select(s)}
                    onDoubleClick={() => showNow(s)}
                    title="Drag to reorder · double-click to show"
                    className={`flex w-full cursor-grab items-center gap-3 rounded-lg p-2 text-left transition active:cursor-grabbing ${s.id === selected ? "bg-surface-3" : "hover:bg-surface-2"}`}
                  >
                    <span className="w-4 shrink-0 text-right text-xs font-bold text-faint tabular-nums">{i + 1}</span>
                    <Thumb slide={s} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{nameOf(s)}</span>
                      {s.kind === "text" ? (
                        <span className="block truncate text-xs text-muted">{s.body.split("\n").filter(Boolean).join(" · ")}</span>
                      ) : isTimer(s) ? (
                        <span className="block truncate text-xs text-muted">{timerSummary(s)}</span>
                      ) : isLocal(s) ? (
                        <span className="block truncate text-xs text-muted">
                          From this computer{parseLocalVideo(s.body).duration ? ` · ${formatDuration(parseLocalVideo(s.body).duration)}` : ""}
                        </span>
                      ) : (
                        s.expires_at && <span className="block text-xs text-warning">{expiresIn(s.expires_at)}</span>
                      )}
                    </span>
                    {onAir === s.id && <span className="h-2 w-2 shrink-0 rounded-full bg-negative" title="On screen" />}
                  </button>
                </li>
              ))}

              {/* Dragging a slide past the last one puts it at the end. */}
              {dragging && (
                <li
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropOn("end");
                  }}
                  onDragLeave={() => setDropOn((cur) => (cur === "end" ? null : cur))}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragging) void move(dragging, null);
                    setDragging(null);
                    setDropOn(null);
                  }}
                  className={`h-8 rounded-lg border-2 border-dashed ${dropOn === "end" ? "border-accent" : "border-line-strong"}`}
                />
              )}
              {/* The next slide: what is it? Then its words, or its file. */}
              {slides.length > 0 && (
                <li className="pt-1">
                  {adding === "text" ? (
                    <TextEditor key="new" existing={null} onCancel={() => setAdding(null)} onSave={(title, body, heading) => saveText(title, body, heading, null)} />

                  ) : adding === "import" && deck ? (
                    <ImportPresentation<SavedSlide> deckId={deck.id} onAdded={addImported} onCancel={() => setAdding(null)} />
                  ) : adding === "timer" ? (
                    <TimerEditor key="new-timer" existing={null} onCancel={() => setAdding(null)} onSave={(kind, title, t) => saveTimer(kind, title, t, null)} />
                  ) : (
                    // The choice itself opens on the left, large (above).
                    <button
                      type="button"
                      aria-pressed={adding === "choose"}
                      onClick={() => setAdding(adding === "choose" ? null : "choose")}
                      disabled={deckFull}
                      title={deckFull ? `A presentation on the ${planName(plan)} plan has up to ${limits.deckSlides} slides` : "Add a slide: text, a picture or a video"}
                      className={`flex h-12 w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed text-sm font-bold transition hover:border-ink/30 hover:text-ink disabled:pointer-events-none disabled:opacity-50 ${adding === "choose" ? "border-accent text-ink" : "border-line-strong text-muted"}`}
                    >
                      <Plus size={16} /> {deckFull ? `${limits.deckSlides} slides, the most on ${planName(plan)}` : "Add slide"}
                    </button>
                  )}
                </li>
              )}
              {/* The first slide's words (or countdown), when chosen in the preview. */}
              {!slides.length && adding === "text" && (
                <li>
                  <TextEditor key="first" existing={null} onCancel={() => setAdding(null)} onSave={(title, body, heading) => saveText(title, body, heading, null)} />
                </li>
              )}
              {!slides.length && adding === "timer" && (
                <li>
                  <TimerEditor key="first-timer" existing={null} onCancel={() => setAdding(null)} onSave={(kind, title, t) => saveTimer(kind, title, t, null)} />
                </li>
              )}
              {!slides.length && adding === "import" && (
                <li>
                  <ImportPresentation<SavedSlide> deckId={deck.id} onAdded={addImported} onCancel={() => setAdding(null)} />
                </li>
              )}
              {!slides.length && adding !== "text" && adding !== "timer" && adding !== "import" && <li className="px-2 py-6 text-center text-sm text-faint">No slides yet. Choose what the first one is.</li>}
            </ol>

            {/* Under Quick slides: the presentations, to open one (Import and New are beside the title above). */}
            {isQuick(deck) && (
              <section aria-label="Presentations" className="-mx-3 border-t border-line px-3 pt-3">
                <div className="flex items-center gap-2 px-1">
                  <h3 className="text-sm font-bold">Presentations</h3>
                  <span className="text-sm text-faint tabular-nums">{decks.length}</span>
                </div>
                {naming === "new" && afterNaming !== "quick" && (
                  <div className="mt-2">
                    <DeckName onCancel={() => setNaming(null)} onSave={saveDeck} />
                  </div>
                )}
                {deckUpsell && decksFull && (
                  <div className="mt-2">
                    <Notice tone="info">
                      You have {limits.decks} presentations, the most on the {planName(plan)} plan. Delete one you no longer need, or upgrade to Pro for unlimited presentations.{" "}
                      <a href="/pricing" target="_blank" rel="noopener" className="font-semibold underline">
                        See plans
                      </a>
                    </Notice>
                  </div>
                )}
                <ol className="-mx-1 mt-2 max-h-60 space-y-1 overflow-y-auto px-1">
                  {decks.map((d) => {
                    const inIt = all.filter((x) => x.deck_id === d.id).sort((x, y) => x.position - y.position);
                    return (
                      <li key={d.id} className="group flex items-center gap-1 rounded-lg transition hover:bg-surface-2">
                        <button type="button" onClick={() => openDeck(d.id)} className="flex min-w-0 flex-1 items-center gap-3 p-2 text-left">
                          <Thumb slide={inIt[0]} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">{d.name}</span>
                            <span className="block text-xs text-muted">
                              {inIt.length} slide{inIt.length === 1 ? "" : "s"}
                            </span>
                          </span>
                          <ChevronRight size={15} className="shrink-0 text-faint transition group-hover:translate-x-0.5 group-hover:text-ink" />
                        </button>
                      </li>
                    );
                  })}
                  {!decks.length && naming !== "new" && <li className="px-2 py-4 text-center text-xs text-muted">No presentations yet.</li>}
                </ol>
              </section>
            )}
          </>
        )}
        <input
          ref={fileInput}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            if (files.length) void upload(files);
            e.target.value = "";
          }}
        />
        <input
          ref={localInput}
          type="file"
          accept="video/mp4,video/quicktime,video/webm"
          className="hidden"
          onChange={(e) => {
            localPicked.current?.(e.target.files?.[0] ?? null);
            localPicked.current = null;
            e.target.value = "";
          }}
        />
        <input
          ref={addInput}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            const sl = slides.find((x) => x.id === selected);
            if (files.length && sl) void addPictures(sl, files);
            e.target.value = "";
          }}
        />
      </aside>
      </SideColumn>
    </div>
  );
}

/** A slide's little picture: its picture, its video, or a T for text. Nothing yet: an empty frame. */
function Thumb({ slide }: { slide?: SavedSlide }) {
  if (!slide) return <span className="aspect-video w-20 shrink-0 rounded border-2 border-dashed border-line-strong" />;
  return (
    <span className="grid aspect-video w-20 shrink-0 place-items-center overflow-hidden rounded bg-black">
      {slide?.kind === "canvas" ? (
        <span className="relative block h-full w-full">
          <CanvasView doc={canvasOf(slide)} />
        </span>
      ) : slide?.kind === "image" && slide.image_url ? (
        // eslint-disable-next-line @next/next/no-img-element -- a small copy of the church's own picture
        <img src={thumbUrl(slide.image_url)} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : slide?.kind === "video" && slide.image_url && videoPosterUrl(slide.image_url) ? (
        // eslint-disable-next-line @next/next/no-img-element -- the video's first frame, small
        <img src={videoPosterUrl(slide.image_url)!} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : slide?.kind === "video" && slide.image_url ? (
        <video src={slide.image_url} muted playsInline preload="metadata" className="h-full w-full object-cover" />
      ) : slide?.kind === "local_video" ? (
        <Film size={16} className="text-white/60" />
      ) : slide?.kind === "countdown" ? (
        <TimerIcon size={16} className="text-white/60" />
      ) : slide?.kind === "clock" ? (
        <Clock size={16} className="text-white/60" />
      ) : (
        <Type size={16} className="text-white/60" />
      )}
    </span>
  );
}

/** A presentation's name, new or changed. Enter saves, Esc cancels. */
function DeckName({ initial = "", focus = true, saveLabel, onSave, onCancel }: { initial?: string; /** Off where it sits beside other work (an untitled presentation's name box). */ focus?: boolean; saveLabel?: string; onSave: (name: string) => Promise<string | void>; onCancel?: () => void }) {
  const [name, setName] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className="space-y-2 rounded-lg bg-surface-2 p-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        const err = await onSave(name);
        setSaving(false);
        if (err) setError(err);
      }}
    >
      <div className="flex gap-2">
        <input
          autoFocus={focus}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              onCancel?.();
            }
          }}
          maxLength={80}
          placeholder="Presentation name"
          aria-label="Presentation title"
          className="inset-field h-9 min-w-0 flex-1 rounded-md bg-bg px-3 text-sm"
        />
        <Button type="submit" size="sm" className="h-9!" loading={saving}>
          {!saving && !initial && !saveLabel && <Plus size={14} />}
          {saveLabel ?? (initial ? "Save" : "Create")}
        </Button>
        {onCancel && (
          <IconButton label="Cancel" onClick={onCancel} className="h-9 w-9">
            <X size={16} />
          </IconButton>
        )}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </form>
  );
}

/** "Counts down to 9:00 am", "10 minutes from when it goes up", "The time now". */
function timerSummary(s: SavedSlide): string {
  if (s.kind === "clock") return "The time now";
  const t = parseTimer(s.body);
  if (t.mode === "in") return `${t.minutes} minutes from when it goes up`;
  const [h, m] = t.time.split(":").map(Number);
  return `Counts down to ${new Date(2000, 0, 1, h, m).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit", hour12: true }).toLowerCase()}`;
}

/** A countdown (to a time, or for so many minutes) or a clock, with its words. */
function TimerEditor({
  existing,
  onCancel,
  onSave,
}: {
  existing: SavedSlide | null;
  onCancel: () => void;
  onSave: (kind: TimerKind, title: string, t: TimerSettings) => Promise<string | void>;
}) {
  const [kind, setKind] = useState<TimerKind>(existing?.kind === "clock" ? "clock" : "countdown");
  const [title, setTitle] = useState(existing?.title ?? "");
  const [t, setT] = useState<TimerSettings>(() => (existing ? parseTimer(existing.body) : DEFAULT_TIMER));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const pill = (on: boolean) => `h-8 rounded-full px-3 text-xs font-bold transition ${on ? "bg-bg text-ink shadow-card" : "text-muted hover:text-ink"}`;
  const field = "inset-field h-10 w-full rounded-md bg-bg px-3 text-sm";
  return (
    <form
      className="space-y-3 rounded-lg bg-surface-2 p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        setError("");
        const err = await onSave(kind, title, t);
        setSaving(false);
        if (err) setError(err);
      }}
    >
      <div className="flex items-center justify-between">
        <p className="text-sm font-bold">{existing ? "Edit countdown" : "New countdown"}</p>
        <IconButton label="Cancel" onClick={onCancel} className="h-8 w-8">
          <X size={15} />
        </IconButton>
      </div>
      <div className="inline-flex rounded-full bg-surface-3 p-0.5" role="group" aria-label="What it shows">
        {(
          [
            ["countdown", "Countdown"],
            ["clock", "Clock"],
          ] as const
        ).map(([v, label]) => (
          <button key={v} type="button" aria-pressed={kind === v} onClick={() => setKind(v)} className={pill(kind === v)}>
            {label}
          </button>
        ))}
      </div>
      {kind === "countdown" && (
        <>
          <div className="inline-flex rounded-full bg-surface-3 p-0.5" role="group" aria-label="Counts down">
            <button type="button" aria-pressed={t.mode === "at"} onClick={() => setT({ ...t, mode: "at" })} className={pill(t.mode === "at")}>
              To a time
            </button>
            <button type="button" aria-pressed={t.mode === "in"} onClick={() => setT({ ...t, mode: "in" })} className={pill(t.mode === "in")}>
              For minutes
            </button>
          </div>
          {t.mode === "at" ? (
            <label className="block">
              <span className="text-xs font-bold text-muted">Counts down to</span>
              <input type="time" required value={t.time} onChange={(e) => setT({ ...t, time: e.target.value })} className={`${field} mt-1`} />
            </label>
          ) : (
            <label className="block">
              <span className="text-xs font-bold text-muted">Minutes, from when it goes on screen</span>
              <input type="number" min={1} max={600} required value={t.minutes} onChange={(e) => setT({ ...t, minutes: Number(e.target.value) })} className={`${field} mt-1`} />
            </label>
          )}
        </>
      )}
      <label className="block">
        <span className="text-xs font-bold text-muted">Words above the numbers</span>
        <input value={t.message} onChange={(e) => setT({ ...t, message: e.target.value })} maxLength={120} placeholder={kind === "clock" ? "e.g. The time is" : "e.g. Service starts in"} className={`${field} mt-1`} />
      </label>
      {kind === "countdown" && (
        <label className="block">
          <span className="text-xs font-bold text-muted">When it reaches zero</span>
          <input value={t.after} onChange={(e) => setT({ ...t, after: e.target.value })} maxLength={120} placeholder="e.g. Welcome!" className={`${field} mt-1`} />
        </label>
      )}
      <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Name (optional)" className={field} />
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="sm" loading={saving}>
          {saving ? null : <Plus size={13} />} {existing ? "Save" : "Add slide"}
        </Button>
      </div>
    </form>
  );
}

function TextEditor({
  existing,
  onCancel,
  onSave,
}: {
  existing: SavedSlide | null;
  onCancel: () => void;
  onSave: (title: string, body: string, heading: boolean) => Promise<string | void>;
}) {
  const [title, setTitle] = useState(existing?.title ?? "");
  const [body, setBody] = useState(existing?.body ?? "");
  // A new slide shows its title; an existing one keeps what it was saved with.
  const [heading, setHeading] = useState(existing ? !!existing.heading : true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className="space-y-2 rounded-lg bg-surface-2 p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!body.trim()) return setError("Write the words for the slide.");
        setSaving(true);
        const err = await onSave(title, body, heading);
        setSaving(false);
        if (err) setError(err);
      }}
    >
      <div className="flex items-center justify-between">
        <p className="text-sm font-bold">{existing ? "Edit text slide" : "New text slide"}</p>
        <IconButton label="Cancel" onClick={onCancel} className="h-8 w-8">
          <X size={15} />
        </IconButton>
      </div>
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={120}
        placeholder="Name, e.g. Welcome"
        className="inset-field h-10 w-full rounded-md bg-bg px-3 text-sm"
      />
      <label className="flex items-center gap-2 px-0.5 text-sm">
        <input type="checkbox" checked={heading} disabled={!title.trim()} onChange={(e) => setHeading(e.target.checked)} className="h-4 w-4 accent-[var(--accent-fill)]" />
        <span className={title.trim() ? "" : "text-faint"}>Show the name on screen as a heading</span>
      </label>
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={2000}
        rows={5}
        autoFocus
        placeholder={"The words on screen, one line per line\ne.g. Welcome to church!\nService starts at 9am"}
        className="inset-field w-full resize-y rounded-md bg-bg px-3 py-2 text-sm"
      />
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="sm" loading={saving}>
          {saving ? null : <Plus size={13} />} {existing ? "Save" : "Add slide"}
        </Button>
      </div>
    </form>
  );
}

/** One icon in a slide's toolbar, named on hover (and to screen readers). */
function ToolbarButton({ label, danger = false, disabled, onClick, children }: { label: string; danger?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Tooltip label={label}>
      <button
        type="button"
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
        className={`grid h-8 w-8 place-items-center rounded-full text-muted transition hover:bg-bg hover:text-ink hover:shadow-card active:scale-[0.94] disabled:pointer-events-none disabled:opacity-40 ${danger ? "hover:text-negative" : ""}`}
      >
        {children}
      </button>
    </Tooltip>
  );
}

/** "Save to" / "Move to": an icon in the toolbar that opens the places a slide can go. */
function MoveMenu({ label, options, onPick }: { label: string; options: SlideDeck[]; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc, true);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc, true);
    };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <ToolbarButton label={label} onClick={() => setOpen((o) => !o)}>
        <FolderInput size={15} />
      </ToolbarButton>
      {open && (
        <div role="menu" aria-label={label} className="absolute right-0 bottom-full z-30 mb-2 w-60 overflow-hidden rounded-xl bg-bg p-1 shadow-pop ring-1 ring-line">
          <p className="px-3 pt-2 pb-1 text-[11px] font-bold tracking-wide text-faint uppercase">{label}</p>
          <ul className="max-h-64 overflow-y-auto">
            {options.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    onPick(d.id);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition hover:bg-surface-2"
                >
                  {isQuick(d) ? <Zap size={14} className="shrink-0 text-accent" /> : <FolderInput size={14} className="shrink-0 text-muted" />}
                  <span className="min-w-0 flex-1 truncate">{d.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** A presentation's ▶ in the list: plays it as announcements. Shown on hover, and always while it plays. */
function PlayDeckButton({ playing, onPlay }: { playing: boolean; onPlay: () => void }) {
  return (
    <button
      type="button"
      onClick={onPlay}
      aria-label={playing ? "Playing as announcements" : "Play as announcements"}
      title={playing ? "Playing as announcements" : "Play as announcements: round and round on the screen"}
      className={`grid h-8 w-8 shrink-0 place-items-center rounded-full transition ${playing ? "bg-accent-fill text-on-accent" : "text-muted opacity-0 group-hover:opacity-100 hover:bg-surface-3 hover:text-ink focus-visible:opacity-100"}`}
    >
      {playing ? <Megaphone size={14} /> : <Play size={14} className="fill-current" />}
    </button>
  );
}

/**
 * Announcements playing: which presentation, which slide (with how long it
 * has left), and the controls. Above the console's preview.
 */
function AnnouncementsBar({
  name,
  at,
  count,
  slide,
  started,
  seconds,
  onSeconds,
  onPrev,
  onNext,
  onStop,
}: {
  name: string;
  at: number;
  count: number;
  slide: SavedSlide | null;
  started: number;
  seconds: number;
  onSeconds: (n: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onStop: () => void;
}) {
  return (
    <div className="relative flex flex-wrap items-center gap-3 overflow-hidden rounded-xl bg-accent-fill/[0.09] px-3 py-2.5 ring-1 ring-accent/30">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent-fill text-on-accent">
        <Megaphone size={16} />
      </span>
      <Thumb slide={slide ?? undefined} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold">Announcements · {name}</span>
        <span className="block text-xs text-muted tabular-nums">
          {at >= 0 ? `${at + 1} of ${count}` : `${count} slides`} · on screen, round and round
        </span>
      </span>
      <div className="flex items-center gap-1">
        <button type="button" onClick={onPrev} aria-label="Previous announcement" title="Previous" className="grid h-9 w-9 place-items-center rounded-full hover:bg-ink/10">
          <ChevronLeft size={17} />
        </button>
        <button type="button" onClick={onNext} aria-label="Next announcement" title="Next" className="grid h-9 w-9 place-items-center rounded-full hover:bg-ink/10">
          <ChevronRight size={17} />
        </button>
        <Dropdown
          ariaLabel="Seconds each slide stays up"
          value={String(seconds)}
          onChange={(v) => onSeconds(Number(v))}
          options={LOOP_SECONDS.map((n) => ({ value: String(n), label: `${n} s each` }))}
          className="h-9 w-32 text-sm font-semibold"
        />
        <Button size="sm" variant="danger" className="h-9!" onClick={onStop} title="Stop the announcements: the screen goes blank">
          <Square size={11} className="fill-current" /> Stop
        </Button>
      </div>
      {/* How long this slide has left, restarted with each one. */}
      <span key={`${slide?.id}:${started}`} aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-accent-fill" style={{ animation: `announce-progress ${seconds}s linear forwards` }} />
    </div>
  );
}

/**
 * While announcements play: a round green button in the sidebar, seen from
 * every console, to stop them without coming back to Slides.
 */
function AnnouncementsSideButton({ onStop }: { onStop: () => void }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the sidebar's slot exists only once the page is in the browser
  useEffect(() => setSlot(document.getElementById(SIDE_ACTIONS_ID)), []);
  if (!slot) return null;
  return createPortal(
    <button type="button" aria-label="Stop announcements" onClick={onStop} className={`${SIDE_BUTTON} bg-accent-fill text-on-accent shadow-card hover:brightness-105`}>
      <Megaphone size={17} className="motion-safe:animate-pulse" />
      <SideLabel icon={<Megaphone size={18} />} label="Stop announcements" />
    </button>,
    slot,
  );
}
