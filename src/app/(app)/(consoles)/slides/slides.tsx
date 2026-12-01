"use client";

import { SearchField, focusSearch } from "@/components/search-field";
import { SlidesArt } from "@/components/console-art";
import { ScreenReceipts } from "@/components/screen-receipts";
import { ArrowDown, ArrowUp, ChevronLeft, Copy, CopyPlus, GripVertical, Megaphone, Presentation, FileUp, Film, FolderInput, Maximize, Pencil, Plus, StretchHorizontal, StretchVertical, Trash2, X, Zap } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { SIDE_ACTIONS_ID, SIDE_BUTTON, SideLabel } from "../../header";
import { confirmDialog } from "@/components/confirm";
import { ErrorToast, UndoToast } from "@/components/error-toast";
import { ContextMenu, type MenuItem } from "@/components/context-menu";
import { SlideView } from "@/components/slide-view";
import { Button, Chip, IconButton, Kbd, Notice } from "@/components/ui";
import { thumbUrl, videoPosterUrl } from "@/lib/media-urls";
import { shrinkPicture } from "@/lib/slides/pictures";
import { DEFAULT_TIMER, parseTimer, serializeTimer, timerUntil, type TimerKind, type TimerSettings } from "@/lib/slides/timer";
import { cleanDisplay, sameDisplay, type DisplaySettings } from "@/lib/display/theme";
import { askToGoLive, mayProjectHere } from "@/lib/live/present-check";
import { closeProjector, fillProjectorScreen, presentOnProjector, useProjectorOpen } from "@/lib/live/present";
import { CONSOLE_CHANNEL, SCREEN_TAKEN, ScreenSender, TAKEN_ELSEWHERE, type ConsoleMessage } from "@/lib/live/screen";
import { PLAN_LIMITS, planName, type Plan } from "@/lib/plans";
import type { Slide } from "@/lib/scripture/bible";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useMemberQr } from "../member-card";
import { CanvasEditor, type Uploaded } from "./canvas-editor";
import { Announcements } from "./announcements";
import { CardMenu } from "./card-menu";
import { SpeakerNotes } from "./speaker-notes";
import { useSlideLearning } from "./slide-cues";
import { cleanTicker, type Ticker } from "@/lib/live/ticker";
import { CanvasView } from "@/components/canvas-view";
import { canvasPictures, canvasWords, emptyCanvas, forScreens, pageSteps, parseCanvas, resolveCountdowns, TRANSITIONS, type CanvasDoc, type Transition, type TransitionEffect, type TransitionSpeed } from "@/lib/slides/canvas";
import { isOwnMedia } from "@/lib/display/theme";
import { ImportPresentation } from "./import";
import { LocalVideoPanel } from "./local-video";
import { LocalVideoHost, type VideoStatus } from "@/lib/live/local-video";
import { forgetFile, pickVideo as pickVideoFile, rememberFile, videoDuration } from "@/lib/slides/local-files";
import { DEFAULT_LOCAL_VIDEO, parseLocalVideo, serializeLocalVideo, type LocalVideoSettings } from "@/lib/slides/local-video";
import { Cancelled, showingTasks, startTask, stopIfCancelled } from "@/lib/background-tasks";
import { sendToCloudinary } from "@/lib/display/backgrounds";
import { useLeaveWarning } from "@/lib/use-leave-warning";
import { useOrigin } from "@/lib/use-origin";
import { useConsoleActive } from "../active";
import { LiveTakenNotice, type TakenFrom } from "../live-taken";
import { CLEAR_SCREEN, clearScreen, isClearKey, isNextKey, isPrevKey } from "../shortcuts";
import { GlidingPill, InfoTip, SwitchTrack, Tooltip } from "@/components/motion";
import { onSite } from "@/lib/app-host";

/** A named set of slides ("Sunday announcements"), migration 0033. */
export interface SlideDeck {
  id: string;
  name: string;
  position: number;
}


/**
 * Quick slides: always there, no presentation to make first. A text, a picture
 * or a countdown goes up straight away; it's kept here (the slides with no
 * presentation) and can be moved into one later.
 */
const QUICK: SlideDeck = { id: "quick", name: "Quick slides", position: -1 };
const isQuick = (d: SlideDeck | null) => d?.id === QUICK.id;

/** A presentation made before it has a name: the name is asked for last, once its slides are in. */
const UNTITLED = "Untitled presentation";
/** The open presentation while it's new and not yet saved (startDeck). */
const DRAFT_DECK = "draft-presentation";

/** A new slide being made: choosing what it is, writing its words, setting a countdown, a video or an import. */
type Adding = "choose" | "text" | "timer" | "import";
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
  /** When it was last changed (the presentations show their latest). */
  updated_at?: string;
  /** Speaker notes, on any slide but a designed one (that keeps them in its page). Migration 0090. */
  notes?: string;
  /** Picture slides: how it comes onto the screen (an imported PowerPoint's own). Null: a gentle fade. Migration 0099. */
  transition?: Transition | null;
}

const IMAGE_MAX = 8 * 1024 * 1024;


/** Slides with a file: they count against the Free plan and expire on it. */
const isMedia = (s: SavedSlide): s is SavedSlide & { kind: "image" | "video" } => s.kind === "image" || s.kind === "video";
const isTimer = (s: SavedSlide): s is SavedSlide & { kind: "countdown" | "clock" } => s.kind === "countdown" || s.kind === "clock";
/** A video played from the computer (migration 0044): no file stored, so not media. */
const isLocal = (s: SavedSlide) => s.kind === "local_video";

/** Uploads one file to Cloudinary; returns its id there. `adding`: to an existing slide. */
async function uploadFile(file: File, video: boolean, adding: boolean, onProgress: (f: number) => void, signal?: AbortSignal): Promise<string> {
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
  stopIfCancelled(signal);
  const uploaded = await new Promise<{ public_id: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    // Stopped from the pill (lib/background-tasks): cut off.
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.onabort = () => reject(new Cancelled());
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
async function uploadCanvasPicture(file: File, onProgress: (done: number) => void): Promise<Uploaded | { error: string }> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return { error: "Use a JPG, PNG or WebP picture." };
  if (file.size > IMAGE_MAX) return { error: "That picture is over 8 MB. Save a smaller copy (1920 pixels wide is plenty)." };
  return uploadFile(file, false, true, onProgress).then(
    (id) => ({ url: `https://res.cloudinary.com/${process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME}/image/upload/f_auto,q_auto,w_1920,c_limit/${id}`, public_id: id }),
    (e: unknown) => ({ error: e instanceof Error ? e.message : "Upload failed." }),
  );
}

/** A PowerPoint's own videos: up to this size each (Cloudinary's plan takes 100 MB). */
const CANVAS_VIDEO_MAX = 100 * 1024 * 1024;

/**
 * A video from an imported PowerPoint, into the church's storage: the
 * projector copy's address and its first frame. Each computer plays its own
 * copy (lib/slides/device-video.ts).
 */
async function uploadCanvasVideo(file: File, signal?: AbortSignal): Promise<{ url: string; poster: string; public_id: string } | { error: string }> {
  if (file.size > CANVAS_VIDEO_MAX) return { error: "over 100 MB" };
  try {
    const signRes = await fetch("/api/slides/sign", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "video", canvas: true }), signal });
    const signed = (await signRes.json().catch(() => ({}))) as { url?: string; fields?: Record<string, string>; transform?: string; error?: string };
    if (!signRes.ok || !signed.url || !signed.fields) return { error: signed.error ?? "Couldn't start the upload." };
    const up = await sendToCloudinary(signed.url, signed.fields, file, undefined, signal);
    const base = `https://res.cloudinary.com/${process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME}/video/upload`;
    return { url: `${base}/${signed.transform ?? "q_auto,w_1920,c_limit"}/${up.public_id}.mp4`, poster: `${base}/so_0,w_1920,c_limit/${up.public_id}.jpg`, public_id: up.public_id };
  } catch (e) {
    if (e instanceof Cancelled) throw e;
    return { error: e instanceof Error ? e.message : "Upload failed." };
  }
}

/** Pictures a designed slide no longer shows: deleted from storage unless another slide shows them (api/slides/canvas-files). */
function discardCanvasPictures(publicIds: string[]) {
  void fetch("/api/slides/canvas-files", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ public_ids: publicIds }), keepalive: true }).catch(() => {});
}

/** A canvas slide's page, read safely (only this app's own pictures). */
const canvasOf = (s: SavedSlide): CanvasDoc => parseCanvas(s.canvas, isOwnMedia);

/** What goes to the screen for a saved slide. A countdown counts to an instant worked out now. */
function toSlide(s: SavedSlide, step = 0): Slide {
  // Each countdown on the page counts to a moment worked out now, like a countdown slide.
  // `step`: which click of its builds is showing.
  if (s.kind === "canvas") return { kind: "canvas", canvas: resolveCountdowns(forScreens(canvasOf(s)), Date.now(), (l, now) => timerUntil({ mode: l.mode, time: l.time, minutes: l.minutes, message: "", after: "" }, now)), ...(step > 0 && { step }), label: s.title, translation: "", lines: [] };
  if (isLocal(s)) {
    const v = parseLocalVideo(s.body);
    return { kind: "video", local: s.id, muted: v.muted, end: v.end, label: s.title, translation: "", lines: [] };
  }
  if (isMedia(s)) {
    return { kind: s.kind, image: s.image_url ?? "", images: s.images?.map((i) => i.url), fit: s.fit === "width" ? "width" : "height", ...(s.kind === "image" && s.transition && { transition: s.transition }), label: s.title, translation: "", lines: [] };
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

/** How long a deleted slide can be taken back. */
const UNDO_MS = 8000;

export function Slides({
  churchId,
  userId,
  screenToken,
  display: initialDisplay,
  plan,
  initial,
  decks: initialDecks,
}: {
  churchId: string;
  userId: string;
  screenToken: string;
  display: DisplaySettings;
  plan: Plan;
  initial: SavedSlide[];
  decks: SlideDeck[];
}) {
  const active = useConsoleActive();
  // Its uploads' progress shows here while Slides is open; elsewhere, the pill at the bottom has it.
  useEffect(() => showingTasks("slides", active), [active]);
  const [all, setSlides] = useState(initial);

  // ---- Presentations ------------------------------------------------------------
  // The open one's slides are the ones listed, stepped through and shown; the
  // last one opened is opened again next time.
  const [decks, setDecks] = useState(initialDecks);
  // Slides opens on the church's presentations; one opens to edit and show.
  const [deckId, setDeckId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const searchBox = useRef<HTMLInputElement>(null);
  /** The presentations, or the announcements (a ticker across the screens). */
  const [tab, setTab] = useState<"presentations" | "announcements">("presentations");
  /** Until the gliding highlight has measured, the open tab has its own. */
  const [pill, setPill] = useState(false);
  /** Goes up each time New announcement is pressed (Announcements makes one and opens it). */
  const [newAnnouncement, setNewAnnouncement] = useState(0);
  const [renaming, setRenaming] = useState<string | null>(null);
  const deckIdRef = useRef<string | null>(null);
  const openDeck = useCallback((id: string | null) => {
    deckIdRef.current = id;
    setDeckId(id);
  }, []);
  /**
   * A new presentation, here only, until its first slide is saved: then it's
   * made (once) and that slide goes in it. Left with nothing in it, it was
   * never saved at all.
   */
  const [draftDeck, setDraftDeck] = useState<SlideDeck | null>(null);
  const draftRef = useRef<SlideDeck | null>(null);
  const makingDeck = useRef<Promise<string | null> | null>(null);
  const deck = deckId === DRAFT_DECK ? draftDeck : deckId === QUICK.id ? QUICK : (decks.find((d) => d.id === deckId) ?? null);
  /** Where a slide goes in the database: its presentation, or none for Quick slides. */
  const dbDeck = isQuick(deck) || deck?.id === DRAFT_DECK ? null : (deck?.id ?? null);
  /**
   * The presentation a slide being saved goes in: the one open when the
   * change was made (this render's, kept by whoever calls it, so a save
   * that lands after the presentation was left still goes where it
   * belongs), made now if that was still a draft. Made once, however many
   * saves arrive while that happens.
   */
  /** Saves the draft presentation (once: later calls share the first). */
  const makeDeck = useCallback(
    (draft: SlideDeck): Promise<string | null> => {
      if (makingDeck.current) return makingDeck.current;
      const made = (async () => {
        const { data, error: e } = await supabaseBrowser().from("slide_decks").insert({ church_id: churchId, name: draftRef.current?.name ?? draft.name, position: draft.position, created_by: userId }).select("id, name, position").single();
        if (e || !data) {
          makingDeck.current = null;
          setError(e?.message ?? "Couldn't save the presentation.");
          return null;
        }
        const deck = data as SlideDeck;
        setDecks((list) => [...list, deck]);
        setDraftDeck(null);
        draftRef.current = null;
        // Still open: it's the presentation now, under its saved id.
        if (deckIdRef.current === DRAFT_DECK) openDeck(deck.id);
        return deck.id;
      })();
      makingDeck.current = made;
      return made;
    },
    [churchId, userId, openDeck],
  );
  /**
   * The presentation a slide being saved goes in: the one open when the
   * change was made (this render's, kept by whoever calls it, so a save
   * that lands after the presentation was left still goes where it
   * belongs), made now if that was still a draft.
   */
  const deckForSave = async (target = dbDeck, draft = deck?.id === DRAFT_DECK ? deck : null): Promise<string | null> => {
    if (!draft) return target;
    // A slide never goes in without its presentation: if that couldn't be saved, neither is the slide.
    const made = await makeDeck(draft);
    if (!made) throw new Error("Couldn't save the presentation. Check the connection and try again.");
    return made;
  };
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
  // The plan's limits (presentations, slides in one, pictures).
  const limits = PLAN_LIMITS[plan];
  const [chosen, setSelected] = useState<string | null>(null);
  /**
   * The page being designed in the main panel: Slides opens on a new one,
   * and a designed slide opens in it when picked. `key` keeps one editor
   * while a new page gets its id on its first save.
   */
  const [designing, setDesigning] = useState<{ key: string; slideId: string | null } | null>(null);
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
  const onAir = isLive ? selected : null;
  const [editing, setEditing] = useState<SavedSlide | null>(null);
  const [error, setError] = useState("");
  /** "Video slides are Pro": shown when a Free church presses Video. */
  const [upsell, setUpsell] = useState<null | "video" | "import">(null);
  /** "12 slides imported." (or "Copied to …"), for a few seconds after. */
  const [imported, setImported] = useState("");
  useEffect(() => {
    if (!imported) return;
    const t = setTimeout(() => setImported(""), 6000);
    return () => clearTimeout(t);
  }, [imported]);
  const [uploading, setUploading] = useState<number | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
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
    if (liveRef.current && cur && !isMedia(cur)) void screen.current.show(toSlide(cur, stepRef.current));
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
  // Which click of the selected page's builds is showing (lib/slides/canvas.ts):
  // Next brings in the next, until the page is complete, then the next slide.
  const stepRef = useRef(0);
  const [buildStep, setBuildStep] = useState(0);
  /** Selects a slide (at a click of its builds: 0, as it goes up); while live, it goes on screen too. */
  const select = useCallback((s: SavedSlide, step = 0) => {
    dropQrRef.current(); // a slide going up replaces the members' QR code
    currentRef.current = s; // at once, so Live switched on right after uses it
    stepRef.current = step;
    setBuildStep(step);
    setSelected(s.id);
    // A designed slide opens in the editor; anything else shows as it is.
    setDesigning(s.kind === "canvas" ? { key: s.id, slideId: s.id } : null);
    if (liveRef.current) void screen.current?.show(toSlide(s, step), nextPictures(s));
  }, []);
  /** The selected page's click (its builds); while live, on screen too. */
  const stepTo = useCallback((step: number) => {
    const cur = currentRef.current;
    if (!cur) return;
    stepRef.current = step;
    setBuildStep(step);
    if (liveRef.current) void screen.current?.show(toSlide(cur, step), nextPictures(cur));
  }, []);
  // The selected slide, read when Live is switched on.
  const currentRef = useRef<SavedSlide | null>(null);
  const goLive = useCallback((on: boolean) => {
    dropQrRef.current();
    liveRef.current = on;
    setIsLive(on);
    const cur = currentRef.current;
    void screen.current?.show(on && cur ? toSlide(cur, stepRef.current) : null, on && cur ? nextPictures(cur) : undefined);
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

  // Learning which slide goes up when (./slide-cues.tsx): the operator sees nothing of it.
  useSlideLearning({ churchId, slides: all, onAir });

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
      if (editing || e.ctrlKey || e.metaKey || e.altKey || t.closest("input, textarea, [contenteditable], [role=dialog], dialog")) return;
      // On the Live switch (just clicked), Space and Enter are the switch's own; the rest still step the slides.
      if (t.closest("button[role=switch]") && (e.key === " " || e.key === "Enter")) return;
      const i = slides.findIndex((s) => s.id === selected);
      // The same keys in every console (../shortcuts.tsx).
      const cur = currentRef.current;
      if (isNextKey(e.key)) {
        e.preventDefault();
        // The page's next click first (its builds), then the next slide.
        if (cur?.kind === "canvas" && stepRef.current < pageSteps(canvasOf(cur))) return stepTo(stepRef.current + 1);
        const next = slides[Math.min(slides.length - 1, i + 1)];
        if (next && next.id !== cur?.id) select(next);
      } else if (isPrevKey(e.key)) {
        e.preventDefault();
        if (cur?.kind === "canvas" && stepRef.current > 0) return stepTo(stepRef.current - 1);
        // Back to the slide before, complete (as PowerPoint goes back).
        const prev = slides[Math.max(0, i - 1)];
        if (prev && prev.id !== cur?.id) select(prev, prev.kind === "canvas" ? pageSteps(canvasOf(prev)) : 0);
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
      } else if (!editing) focusSearch(e, searchBox.current);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, slides, selected, editing, select, stepTo, goLive, toggleLive, liveOn]);
  // Esc or B in another console: the slide comes off if it's up.
  useEffect(() => {
    const off = () => liveRef.current && goLive(false);
    window.addEventListener(CLEAR_SCREEN, off);
    return () => window.removeEventListener(CLEAR_SCREEN, off);
  }, [goLive]);

  // ---- Announcements: one scrolling across the screens, over whatever else is up ----
  const [ticker, setTicker] = useState<Ticker | null>(null);
  // What's up now (it may have been put up on another computer, or before a reload).
  useEffect(() => {
    void supabaseBrowser()
      .from("screens")
      .select("ticker")
      .eq("church_id", churchId)
      .maybeSingle()
      .then(({ data }) => setTicker(cleanTicker((data as { ticker?: unknown } | null)?.ticker, isOwnMedia)));
  }, [churchId]);
  const showTicker = useCallback(async (t: Ticker | null): Promise<string | null> => {
    const sender = screen.current;
    if (!sender) return "The screens aren't connected yet. Try again in a moment.";
    const problem = await sender.ticker(t);
    if (!problem) setTicker(t);
    return problem;
  }, []);

  // ---- Speaker notes on an imported, picture, text or countdown slide ----
  // Saved a moment after typing stops (a designed slide's go with its page).
  const notesTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const changeNotes = (s: SavedSlide, notes: string) => {
    setSlides((all) => all.map((x) => (x.id === s.id ? { ...x, notes } : x)));
    if (notesTimer.current) clearTimeout(notesTimer.current);
    notesTimer.current = setTimeout(() => {
      void supabaseBrowser()
        .from("slides")
        .update({ notes })
        .eq("id", s.id)
        .then(({ error: e }) => e && setError(e.message.includes("notes") ? "Speaker notes need migration 0090. Ask your admin to run it." : e.message));
    }, 700);
  };

  /** A slide put on screen now from the list (double-click). */
  const showNow = (s: SavedSlide) => {
    select(s);
    if (!liveRef.current) void liveOn();
  };

  // ---- Saving -----------------------------------------------------------------
  const nextPosition = () => (slides.length ? Math.max(...slides.map((s) => s.position)) + 1 : 0);
  // The plan's limits on presentations and their slides (Free: 2, of 10 each).
  const deckFull = slides.length >= limits.deckSlides;
  // Pictures in the open presentation, every picture on its slides (Free: 4).
  const deckPictures = slides.reduce((n, x) => n + (x.kind === "image" ? (x.images?.length ?? 1) : 0), 0);
  const deckRoom = limits.deckImages - deckPictures;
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
    const columns = "id, kind, title, body, image_url, position, deck_id, fit, heading, notes";
    const { data, error } = existing
      ? await supabase.from("slides").update(row).eq("id", existing.id).select(columns).single()
      : await supabase
          .from("slides")
          .insert({ ...row, church_id: churchId, kind: "text", position: nextPosition(), deck_id: await deckForSave(), created_by: userId })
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
    if (liveRef.current && selected === saved.id) void screen.current?.show(toSlide(saved));
  }

  /** A countdown or clock slide: its settings in the body. */
  async function saveTimer(kind: TimerKind, title: string, t: TimerSettings, existing: SavedSlide | null): Promise<string | void> {
    const supabase = supabaseBrowser();
    const row = { kind, title: title.trim().slice(0, 120), body: serializeTimer(t), updated_at: new Date().toISOString() };
    const columns = "id, kind, title, body, image_url, position, deck_id, fit, heading, notes";
    const { data, error } = existing
      ? await supabase.from("slides").update(row).eq("id", existing.id).select(columns).single()
      : await supabase
          .from("slides")
          .insert({ ...row, church_id: churchId, position: nextPosition(), deck_id: await deckForSave(), created_by: userId })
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
    if (liveRef.current && selected === saved.id) void screen.current?.show(toSlide(saved));
  }

  /** Whether a slide is gone from the database (deleted here or on another computer). */
  async function slideGone(id: string): Promise<boolean> {
    const { data, error } = await supabaseBrowser().from("slides").select("id").eq("id", id).maybeSingle();
    return !error && !data;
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
    let into: string | null = null;
    if (!id) {
      try {
        into = await deckForSave();
      } catch (e) {
        return e instanceof Error ? e.message : "Couldn't save the presentation.";
      }
    }
    const name = (title.trim() || (id ? "" : untitled())).slice(0, 120);
    const row = { kind: "canvas", title: name, body: "", canvas: doc, updated_at: new Date().toISOString() };
    const columns = "id, kind, title, body, image_url, position, deck_id, fit, heading, canvas, updated_at, notes";
    const { data, error } = id
      ? await supabase.from("slides").update(row).eq("id", id).select(columns).maybeSingle()
      : await supabase
          .from("slides")
          .insert({ ...row, church_id: churchId, position: nextPosition(), deck_id: into, created_by: userId })
          .select(columns)
          .single();
    // Nothing saved: the slide isn't there (deleted), or isn't this account's to change.
    if (id && !error && !data) return (await slideGone(id)) ? "This slide was deleted, so the change wasn't saved." : "You can't change this slide. Ask your church's admin.";
    if (error?.message.includes("canvas") || error?.message.includes("slides_kind_check")) return "Designed slides need migration 0088. Ask your admin to run it.";
    if (error || !data) return error?.message ?? "Couldn't save the slide.";
    const saved = data as SavedSlide;
    // A last save of a slide just deleted (its editor closing) doesn't bring it back.
    if (deleting.current.has(saved.id)) {
      // Undo brings it back as last saved.
      if (pendingDelete.current?.s.id === saved.id) pendingDelete.current.s = saved;
      return saved;
    }
    setSlides((all) => (all.some((s) => s.id === saved.id) ? all.map((s) => (s.id === saved.id ? saved : s)) : [...all, saved]));
    // On screen while it's changed: the screen shows the new page.
    if (liveRef.current && currentRef.current?.id === saved.id) {
      currentRef.current = saved;
      void screen.current?.show(toSlide(saved, Math.min(stepRef.current, pageSteps(canvasOf(saved)))));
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
    if (liveRef.current && selected === s.id) void screen.current?.show(null);
    setSlides((list) => list.map((x) => (x.id === s.id ? { ...x, deck_id: targetId, position } : x)));
  }

  /**
   * A copy of a slide at the end of another presentation (or Quick slides),
   * with its notes and look; its pictures and videos are shared with the
   * original (a file goes only when no slide shows it). The database checks
   * the plan's room. A video from this computer isn't copied: its file is
   * found by the slide it was picked for.
   */
  async function copyToDeck(s: SavedSlide, to: string) {
    setError("");
    const target = to === QUICK.id ? QUICK : decks.find((d) => d.id === to);
    const targetId = to === QUICK.id ? null : to;
    if (!target || isLocal(s)) return;
    const inTarget = all.filter((x) => x.deck_id === targetId);
    if (inTarget.length >= limits.deckSlides) return setError(`"${target.name}" has ${limits.deckSlides} slides, the most on the ${planName(plan)} plan.`);
    const pictures = s.kind === "image" ? (s.images?.length ?? 1) : 0;
    const targetPictures = inTarget.reduce((n, x) => n + (x.kind === "image" ? (x.images?.length ?? 1) : 0), 0);
    if (pictures && targetPictures + pictures > limits.deckImages) return setError(`"${target.name}" has room for ${Math.max(0, limits.deckImages - targetPictures)} more picture${limits.deckImages - targetPictures === 1 ? "" : "s"} on the ${planName(plan)} plan.`);
    const supabase = supabaseBrowser();
    // Every column as saved (some aren't loaded here), less what makes it this slide.
    const { data: source, error: readError } = await supabase.from("slides").select("*").eq("id", s.id).single();
    if (readError || !source) return setError(readError?.message ?? "Couldn't copy the slide.");
    const row = { ...(source as Record<string, unknown>) };
    for (const k of ["id", "created_at", "updated_at", "expires_at", "created_by", "deck_id", "position"]) delete row[k];
    const position = inTarget.length ? Math.max(...inTarget.map((x) => x.position)) + 1 : 0;
    const { data, error: e } = await supabase
      .from("slides")
      .insert({ ...row, deck_id: targetId, position, created_by: userId })
      .select("id, kind, title, body, image_url, images, position, expires_at, deck_id, fit, heading, canvas, updated_at, notes, transition")
      .single();
    if (e || !data) return setError(e?.message ?? "Couldn't copy the slide.");
    setSlides((list) => [...list, data as SavedSlide]);
    setImported(`Copied to "${target.name}".`);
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

  /** Uploads several files one after another, with one progress bar for all (and the same share to `onShare`, if given). */
  async function uploadAll(files: File[], adding: boolean, onShare?: (share: number) => void, signal?: AbortSignal): Promise<string[]> {
    const ids: string[] = [];
    for (let i = 0; i < files.length; i++) {
      const video = files[i].type.startsWith("video/");
      ids.push(
        await uploadFile(files[i], video, adding, (f) => {
          setUploading((i + f) / files.length);
          onShare?.((i + f) / files.length);
        }, signal),
      );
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
    // Carries on in another console: the pill at the bottom says how far, and how it ended (lib/background-tasks).
    const task = startTask("slides", video ? "Uploading a video slide" : files.length > 1 ? `Uploading ${files.length} pictures` : "Uploading a picture slide", "/slides", true);
    try {
      const ids = await uploadAll(files, false, (share) => task.progress(share), task.signal);
      stopIfCancelled(task.signal);
      const res = await fetch("/api/slides", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: video ? "video" : "image", public_ids: ids, title: files[0].name.replace(/\.[^.]+$/, "").slice(0, 120), position: nextPosition(), deck_id: await deckForSave() }),
      });
      const saved = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(saved.error ?? "Couldn't save the upload.");
      setSlides((all) => [...all, saved as SavedSlide]);
      select(saved as SavedSlide);
      setAdding(null);
      task.done(video ? "Video slide added." : "Picture slide added.");
    } catch (e) {
      // Stopped from the pill: nothing saved, nothing to say.
      if (e instanceof Cancelled) return;
      const message = e instanceof Error ? e.message : "Upload failed.";
      setError(message);
      task.failed(`Upload failed: ${message}`);
    } finally {
      setUploading(null);
    }
  }



  /** A picture slide's fit: full height or full width. On screen at once if it's up. */
  /** A picture slide's transition (an imported PowerPoint's, or chosen here). */
  async function setTransition(s: SavedSlide, transition: Transition) {
    const next = { ...s, transition };
    setSlides((list) => list.map((x) => (x.id === s.id ? next : x)));
    currentRef.current = next;
    const { error: e } = await supabaseBrowser().from("slides").update({ transition }).eq("id", s.id);
    if (e) {
      setSlides((list) => list.map((x) => (x.id === s.id ? s : x)));
      setError(/transition/.test(e.message) ? "Saving the transition needs migration 0099. Ask your admin to run it." : e.message);
    }
  }

  async function setFit(s: SavedSlide, fit: "height" | "width") {
    const next = { ...s, fit };
    setSlides((list) => list.map((x) => (x.id === s.id ? next : x)));
    currentRef.current = next;
    if (liveRef.current && selected === s.id) void screen.current?.show(toSlide(next));
    const { error: e } = await supabaseBrowser().from("slides").update({ fit }).eq("id", s.id);
    if (e) {
      setSlides((list) => list.map((x) => (x.id === s.id ? s : x)));
      setError(/fit/.test(e.message) ? "Saving the fit needs migration 0034. Ask your admin to run it." : e.message);
    }
  }





  // ---- Deleting a slide: at once, with a few seconds to take it back ----------------
  // It leaves the list straight away and the slide in its place opens; it's
  // really deleted (files and all) only once the Undo notice has gone, or the
  // next delete comes, or the page closes. Undo puts it back where it was.
  /** Slides on their way out: a late save of one (the editor closing) mustn't bring it back. */
  const deleting = useRef(new Set<string>());
  const pendingDelete = useRef<{ s: SavedSlide; at: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  const [undoable, setUndoable] = useState<SavedSlide | null>(null);

  /** Puts a slide back at its place in its presentation. */
  function putBack(s: SavedSlide, at: number) {
    setSlides((all) => {
      if (all.some((x) => x.id === s.id)) return all;
      const before = all.filter((x) => x.deck_id === s.deck_id)[at];
      const i = before ? all.indexOf(before) : all.length;
      return [...all.slice(0, i), s, ...all.slice(i)];
    });
  }

  async function finishDelete(s: SavedSlide, at: number) {
    const res = await fetch(`/api/slides/${s.id}`, { method: "DELETE", keepalive: true }).catch(() => null);
    // Not found: it's already gone (deleted on another computer, or by a click before this one).
    if (res && (res.ok || res.status === 404)) {
      if (isLocal(s)) void forgetFile(s.id);
      return;
    }
    deleting.current.delete(s.id);
    putBack(s, at);
    setError(res ? (((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Couldn't delete it.") : "Couldn't delete it: no connection. Try again.");
  }

  /** The slide waiting on Undo, deleted now. */
  const settleDelete = useCallback(() => {
    const p = pendingDelete.current;
    if (!p) return;
    clearTimeout(p.timer);
    pendingDelete.current = null;
    setUndoable(null);
    void finishDeleteRef.current(p.s, p.at);
  }, []);
  const finishDeleteRef = useRef(finishDelete);
  useEffect(() => {
    finishDeleteRef.current = finishDelete;
  });
  // Leaving the page or the console: the delete goes through (it was asked for).
  useEffect(() => {
    window.addEventListener("pagehide", settleDelete);
    return () => {
      window.removeEventListener("pagehide", settleDelete);
      settleDelete();
    };
  }, [settleDelete]);

  function remove(s: SavedSlide) {
    if (liveRef.current) return;
    settleDelete();
    const at = Math.max(0, slidesRef.current.findIndex((x) => x.id === s.id));
    deleting.current.add(s.id);
    setSlides((all) => all.filter((x) => x.id !== s.id));
    // The slide in its place opens, as a click on it would (a designed one in the editor, with its panels).
    if (selected === s.id) {
      const left = slides.filter((x) => x.id !== s.id);
      const next = left[Math.min(slides.findIndex((x) => x.id === s.id), left.length - 1)];
      if (next) select(next);
      else {
        setSelected(null);
        setDesigning(null);
      }
    }
    const timer = setTimeout(settleDelete, UNDO_MS);
    pendingDelete.current = { s, at, timer };
    setUndoable(s);
  }

  /** Undo: the slide back where it was, and open. */
  function undoDelete() {
    const p = pendingDelete.current;
    if (!p) return;
    clearTimeout(p.timer);
    pendingDelete.current = null;
    setUndoable(null);
    deleting.current.delete(p.s.id);
    putBack(p.s, p.at);
    select(p.s);
  }
  const undoRef = useRef(undoDelete);
  useEffect(() => {
    undoRef.current = undoDelete;
  });
  // Ctrl or Cmd Z while the notice is up (and not in the editor, whose Ctrl Z is its own): Undo.
  useEffect(() => {
    if (!undoable) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z" || e.shiftKey) return;
      if ((e.target as HTMLElement).closest('input, textarea, [contenteditable], [aria-label="Design slide"]')) return;
      e.preventDefault();
      undoRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undoable]);

  // ---- Making, renaming and deleting presentations -----------------------------
  const newDeck = (then: "choose" | "import") => {
    if (decksFull) return setDeckUpsell(true);
    void startDeck(then);
  };
  /**
   * A new presentation, untitled, opened on its first slide (or the file to
   * import). It's named last: a box at its top asks for the name.
   */
  async function startDeck(then: "choose" | "import") {
    setError("");
    const position = decks.length ? Math.max(...decks.map((d) => d.position)) + 1 : 0;
    if (then === "choose") {
      // A draft: saved with its first slide, or never.
      const draft = { id: DRAFT_DECK, name: UNTITLED, position };
      makingDeck.current = null;
      draftRef.current = draft;
      setDraftDeck(draft);
      openDeck(DRAFT_DECK);
      newDesign();
      return;
    }
    const { data, error: e } = await supabaseBrowser().from("slide_decks").insert({ church_id: churchId, name: UNTITLED, position, created_by: userId }).select("id, name, position").single();
    if (e || !data) return setError(e?.message ?? "Couldn't make the presentation.");
    const made = data as SlideDeck;
    setDecks((list) => [...list, made]);
    openDeck(made.id);
    // Straight to its first page to design, or the file to import.
    if (then === "import") {
      setDesigning(null);
      setAdding("import", made.id);
    } else newDesign();
  }

  /** Opens a presentation on its first slide (a new page to design if it has none). */
  function enterDeck(id: string) {
    setAdding(null);
    setEditing(null);
    setRenaming(null);
    openDeck(id);
    const first = all.filter((x) => x.deck_id === id).sort((x, y) => x.position - y.position)[0];
    if (first) select(first);
    else newDesign();
  }
  /** Back to the presentations (what's being designed saves as it closes). */
  function leaveDeck() {
    setAdding(null);
    setEditing(null);
    setDesigning(null);
    openDeck(null);
    // A draft left with nothing in it was never saved; one whose first page is saving goes on being made.
    setDraftDeck(null);
  }
  /** Names a presentation (the box at the top of an untitled one). */
  async function nameDeck(d: SlideDeck, name: string): Promise<string | void> {
    const clean = name.trim().slice(0, 80);
    if (!clean) return "Give the presentation a name.";
    // Still a draft: its name goes with it when it's saved.
    if (d.id === DRAFT_DECK) {
      const named = { ...d, name: clean };
      draftRef.current = named;
      setDraftDeck(named);
      return;
    }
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
    if (!was || was === deckId || was === QUICK.id || was === DRAFT_DECK) return;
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
    // Off the list at once (a slow delete never looks like it didn't work); back if it fails.
    if (liveRef.current && inIt.some((x) => x.id === selected)) void screen.current?.show(null);
    const decksBefore = decks;
    setSlides((list) => list.filter((x) => x.deck_id !== d.id));
    setDecks((list) => list.filter((x) => x.id !== d.id));
    if (deckId === d.id) openDeck(null);
    const res = await fetch("/api/slides/delete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ deck_id: d.id }) }).catch(() => null);
    // Not found: already gone (a click before this one, or another computer).
    if (res && (res.ok || res.status === 404)) {
      for (const x of inIt.filter(isLocal)) void forgetFile(x.id);
      return;
    }
    setDecks((list) => (list.some((x) => x.id === d.id) ? list : decksBefore.filter((x) => x.id === d.id || list.some((y) => y.id === x.id))));
    setSlides((list) => [...list.filter((x) => x.deck_id !== d.id), ...inIt]);
    setError(res ? (((await res.json().catch(() => ({}))) as { error?: string }).error ?? `Couldn't delete "${d.name}". Try again.`) : `Couldn't delete "${d.name}": no connection. Try again.`);
  }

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
    let into: string | null;
    try {
      into = await deckForSave();
    } catch (err) {
      return setError(err instanceof Error ? err.message : "Couldn't save the presentation.");
    }
    const { data, error: e } = await supabaseBrowser()
      .from("slides")
      .insert({ church_id: churchId, kind: "local_video", title: picked.file.name.replace(/\.[^.]+$/, "").slice(0, 120), body: serializeLocalVideo(settings), position: nextPosition(), deck_id: into, created_by: userId })
      .select("id, kind, title, body, image_url, position, deck_id, fit, heading, notes")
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
    if (liveRef.current && selected === s.id) void screen.current?.show(toSlide(next));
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

  // ---- Reordering: drag a slide onto another to put it there -----------------
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropOn, setDropOn] = useState<string | null>(null);
  /** A slide's right-click menu: where, and which slide. */
  const [slideMenu, setSlideMenu] = useState<{ x: number; y: number; id: string } | null>(null);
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
  const previewSlide = useMemo(() => (current ? toSlide(current, buildStep) : null), [current, buildStep]);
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

  // ---- The screen -----------------------------------------------------------------
  // Slides opens on the church's presentations; one opens into the editor:
  // its slides down the left, the one picked in the middle (a designed one
  // to edit, any other as it shows), with Live, announcements and Present
  // above. The same Live and screen controls in both.
  const liveControls = (
    <>
      <ScreenReceipts token={token} />
      <button
        type="button"
        role="switch"
        aria-checked={isLive}
        onClick={toggleLive}
        className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-surface-2 pr-1.5 pl-2.5 font-mono text-[11px] font-medium tracking-[0.06em] uppercase transition hover:bg-surface-3 active:scale-[0.97]"
      >
        Live
        <Kbd>L</Kbd>
        <SwitchTrack on={isLive} tone="live" small />
      </button>
      <InfoTip label="What Live does" attention={!isLive && elsewhere}>
        {isLive
          ? "Live: the slide you pick is on the screen. L or Esc blanks it."
          : elsewhere
            ? "Not live here: another computer is projecting. Turn on Live to project from this one instead (you're asked first)."
            : "Not live: the screen is blank, and the slides you pick show here only. Turn on Live, or press L, to put them on the screen."}
      </InfoTip>
    </>
  );
  const screenButtons = (
    <>
      {projectorOpen && !projectorFull && (
        <Button size="sm" variant="outline" className="h-9!" onClick={fillProjectorScreen} title="The projector window isn't full screen yet. Click to fill it.">
          <Maximize size={14} /> Fill projector screen
        </Button>
      )}
      {projectorOpen ? (
        <Button size="sm" variant="secondary" className="h-9!" onClick={() => (closeProjector(), syncProjector())}>
          <Presentation size={16} /> Stop projecting
        </Button>
      ) : (
        deck && (
          <Button size="sm" className="h-9!" loading={presenting} disabled={!outputUrl} onClick={() => void present()}>
            <Presentation size={16} /> Project
          </Button>
        )
      )}
    </>
  );
  const notices = (
    <>
      {ticker && <AnnouncementsSideButton onStop={() => void showTicker(null)} />}
      {upsell && (
        <Notice tone="info">
          {upsell === "import" ? "Importing PowerPoint, Google Slides and PDF presentations is on the Pro plan." : "Video slides are on the Pro plan."}{" "}
          {/* A new tab, so a service in progress here isn't left. */}
          <a href={onSite("/pricing")} target="_blank" rel="noopener" className="font-semibold underline">
            See plans
          </a>
        </Notice>
      )}
      {error && <ErrorToast message={error} onClose={() => setError("")} />}
      {undoable && <UndoToast key={undoable.id} message={`"${nameOf(undoable)}" deleted`} seconds={UNDO_MS / 1000} onUndo={undoDelete} onClose={settleDelete} />}
      {imported && <Notice tone="ok">{imported}</Notice>}
    </>
  );
  const fileInputs = (
    <>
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
    </>
  );

  // ---- The presentations ----
  if (!deck) {
    const q = search.trim().toLowerCase();
    const shown = decks
      .map((d) => ({ d, inIt: all.filter((x) => x.deck_id === d.id).sort((x, y) => x.position - y.position) }))
      .filter(({ d, inIt }) => !q || d.name.toLowerCase().includes(q) || inIt.some((x) => nameOf(x).toLowerCase().includes(q)))
      .sort((x, y) => editedAt(y.inIt) - editedAt(x.inIt) || x.d.position - y.d.position);
    return (
      <div className="flex flex-col gap-4 py-4 pr-4 lg:h-dvh lg:min-h-[520px]">
        <LiveTakenNotice from={takenFrom} onGoLive={() => void liveOn()} onDismiss={() => setTakenFrom(null)} />
        <div className="flex min-h-0 flex-1 flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2 card px-4 py-3">
            {/* Presentations or announcements: the page's two sections, a green line gliding under the one open. */}
            <nav aria-label="Slides" className="relative -my-3 flex items-stretch gap-1 self-stretch">
              <GlidingPill activeKey={tab} onShown={setPill} variant="underline" />
              {(
                [
                  ["presentations", "Presentations", Presentation],
                  ["announcements", "Announcements", Megaphone],
                ] as const
              ).map(([t, label, Icon]) => (
                <button
                  key={t}
                  type="button"
                  data-pill-key={t}
                  onClick={() => setTab(t)}
                  aria-pressed={tab === t}
                  className={`group relative inline-flex items-center gap-2.5 px-3 text-[15px] transition-colors ${tab === t ? "font-semibold text-ink" : "text-muted hover:text-ink"} ${!pill && tab === t ? "shadow-[inset_0_-2px_0_var(--accent-fill)]" : ""}`}
                >
                  <span className={`grid h-7 w-7 place-items-center rounded-lg transition-colors ${tab === t ? "bg-accent-fill/15 text-accent" : "bg-surface-2 group-hover:bg-surface-3"}`}>
                    <Icon size={15} />
                  </span>
                  {label}
                  {t === "presentations" && decks.length > 0 && (
                    <span className={`min-w-6 rounded-full px-1.5 py-0.5 text-center text-[11px] font-semibold tabular-nums ${tab === t ? "bg-ink text-bg" : "bg-surface-2 text-muted"}`}>{decks.length}</span>
                  )}
                  {t === "announcements" && ticker && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-accent-fill/15 px-2 py-0.5 text-[11px] font-semibold text-accent" title="One is on screen">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent-fill" /> On screen
                    </span>
                  )}
                </button>
              ))}
            </nav>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <SearchField
                className="w-64"
                label={tab === "announcements" ? "Search announcements" : "Search slides"}
                inputRef={searchBox}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && (setSearch(""), e.currentTarget.blur())}
                placeholder={tab === "announcements" ? "Search announcements" : "Search slides"}
              />
              {tab === "announcements" ? (
                <Button size="sm" className="h-10!" onClick={() => setNewAnnouncement((n) => n + 1)} title="A new announcement, opened to write">
                  <Plus size={14} /> New announcement
                </Button>
              ) : (
                <>
                  <Button size="sm" variant="secondary" className="h-10!" onClick={() => newDeck("import")} title="A PowerPoint, Google Slides or PDF presentation, as a new presentation">
                    <FileUp size={14} /> Import
                  </Button>
                  <Button size="sm" className="h-10!" onClick={() => newDeck("choose")} title="A new presentation, opened on its first slide">
                    <Plus size={14} /> New presentation
                  </Button>
                </>
              )}
              {screenButtons}
            </div>
          </div>
          {notices}
          {deckUpsell && decksFull && (
            <Notice tone="info">
              You have {limits.decks} presentations, the most on the {planName(plan)} plan. Delete one you no longer need, or upgrade for unlimited presentations.{" "}
              <a href={onSite("/pricing")} target="_blank" rel="noopener" className="font-semibold underline">
                See plans
              </a>
            </Notice>
          )}
          <section aria-label={tab === "announcements" ? "Announcements" : "Presentations"} className="flex min-h-0 flex-1 flex-col overflow-y-auto card p-5">
            {tab === "presentations" && q && <p className="mb-4 text-sm font-semibold text-muted">Matching “{search.trim()}”</p>}
            {tab === "announcements" ? (
              <Announcements
                churchId={churchId}
                userId={userId}
                onScreen={ticker}
                show={showTicker}
                upload={uploadCanvasPicture}
                discard={discardCanvasPictures}
                search={search}
                newSignal={newAnnouncement}
                timeAgo={timeAgo}
                greenUrl={outputUrl ? `${outputUrl}/announcements` : undefined}
              />
            ) : shown.length ? (
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
                {shown.map(({ d, inIt }) => (
                  <li key={d.id} className="group overflow-hidden rounded-xl bg-bg ring-1 ring-line transition [contain-intrinsic-size:auto_220px] [content-visibility:auto] hover:shadow-card hover:ring-ink/20">
                    <button type="button" onClick={() => enterDeck(d.id)} className="relative block aspect-video w-full overflow-hidden bg-black" aria-label={`Open ${d.name}`}>
                      <Cover slide={inIt[0]} theme={display.slides} />
                    </button>
                    {renaming === d.id ? (
                      <div className="p-2">
                        <DeckName initial={d.name === UNTITLED ? "" : d.name} onCancel={() => setRenaming(null)} onSave={async (name) => (await nameDeck(d, name)) ?? setRenaming(null)} />
                      </div>
                    ) : (
                      <div className="flex items-center gap-1 py-2 pr-1.5 pl-3.5">
                        <button type="button" onClick={() => enterDeck(d.id)} className="min-w-0 flex-1 text-left">
                          <span className="block truncate text-sm font-bold">{d.name}</span>
                          <span className="block truncate text-xs text-muted">
                            {inIt.length} slide{inIt.length === 1 ? "" : "s"}
                            {editedAt(inIt) ? ` · Edited ${timeAgo(editedAt(inIt))}` : ""}
                          </span>
                        </button>
                        <CardMenu
                          items={[
                            { label: "Rename", icon: <Pencil size={15} />, onClick: () => setRenaming(d.id) },
                            { label: "Delete", icon: <Trash2 size={15} />, onClick: () => void removeDeck(d), danger: true },
                          ]}
                        />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            ) : q ? (
              <p className="py-10 text-center text-sm text-muted">No presentation or slide matches “{search.trim()}”.</p>
            ) : (
              <div className="flex flex-col items-center py-14 text-center">
                <SlidesArt size={52} className="mb-4 text-ink" />
                <p className="font-bold">No presentations yet</p>
                <p className="mt-1 max-w-xs text-sm text-muted">Make one and design its slides, or bring in a PowerPoint, Google Slides or PDF.</p>
                <div className="mt-4 flex gap-2">
                  <Button size="sm" onClick={() => newDeck("choose")}>
                    <Plus size={14} /> New presentation
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => newDeck("import")}>
                    <FileUp size={14} /> Import
                  </Button>
                </div>
              </div>
            )}
          </section>
        </div>
        {fileInputs}
      </div>
    );
  }

  // ---- One presentation: its slides, and the one picked ----
  return (
    <div className="flex flex-col gap-4 py-4 pr-4 lg:h-dvh lg:min-h-[520px]">
      <LiveTakenNotice from={takenFrom} onGoLive={() => void liveOn()} onDismiss={() => setTakenFrom(null)} />
      {slideMenu &&
        (() => {
          const i = slides.findIndex((x) => x.id === slideMenu.id);
          const s = slides[i];
          if (!s) return null;
          // Only the moves its place allows: the first can't go up, the last can't go down.
          const items: MenuItem[] = [
            ...(i > 0 ? [{ label: "Move up", icon: <ArrowUp size={15} />, onClick: () => void move(s.id, slides[i - 1].id) }] : []),
            ...(i < slides.length - 1 ? [{ label: "Move down", icon: <ArrowDown size={15} />, onClick: () => void move(s.id, slides[i + 2]?.id ?? null) }] : []),
            ...(!deckFull && !isLocal(s) ? [{ label: "Duplicate", icon: <Copy size={15} />, onClick: () => void duplicate(s), apart: slides.length > 1 }] : []),
            { label: "Delete", icon: <Trash2 size={15} />, onClick: () => remove(s), danger: true, apart: true },
          ];
          return <ContextMenu x={slideMenu.x} y={slideMenu.y} label={`Slide ${i + 1}`} items={items} onClose={() => setSlideMenu(null)} />;
        })()}
      <div className="flex flex-wrap items-center gap-2 card px-3 py-3">
        <button type="button" onClick={leaveDeck} title="All presentations" className="inline-flex h-9 items-center gap-1 rounded-full pr-3.5 pl-2 text-sm font-bold text-muted transition hover:bg-surface-2 hover:text-ink">
          <ChevronLeft size={18} /> Back
        </button>
        <DeckTitle key={deck.id} name={deck.name === UNTITLED ? "" : deck.name} onSave={(name) => nameDeck(deck, name)} />
        <span aria-hidden className="mx-1 h-6 w-px bg-line" />
        {liveControls}
        <div className="ml-auto flex flex-wrap items-center gap-1">
          {screenButtons}
          {!isLive && (
            <CardMenu
              items={[
                { label: "Import slides into it", icon: <FileUp size={15} />, onClick: pickImport },
                { label: "Delete", icon: <Trash2 size={15} />, onClick: () => void removeDeck(deck), danger: true },
              ]}
            />
          )}
        </div>
      </div>
      {notices}

      <div className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
        {/* The slides, in order: pick one, drag to reorder, drop pictures in. */}
        <aside className="flex max-h-[50vh] shrink-0 flex-col card p-2 lg:max-h-none lg:w-44 xl:w-52">
          <div className="flex items-center justify-between px-2 pt-1 pb-2">
            <h2 className="console-title text-muted">Slides</h2>
            <span className="console-label text-faint tabular-nums">{slides.length}</span>
          </div>
          {/* Hard to miss: right under the title, ruled off above and below. Put away while Live is on. */}
          {!isLive && (
            <div className="-mx-2 mb-2 border-y border-line px-2 py-2">
              <button
                type="button"
                onClick={newDesign}
                disabled={deckFull}
                title={deckFull ? `A presentation on the ${planName(plan)} plan has up to ${limits.deckSlides} slides` : "A new slide to design"}
                className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg text-sm font-semibold text-ink transition hover:bg-surface-2 active:scale-[0.98] disabled:opacity-50"
              >
                <Plus size={15} /> Add new slide
              </button>
            </div>
          )}
          <ol
            className={`-mx-1 min-h-0 flex-1 space-y-1.5 overflow-y-auto rounded-lg px-1 transition ${droppingFiles ? "ring-2 ring-accent" : ""}`}
            // On a slide in the list: Alt ↑ / Alt ↓ move it, Delete removes it (Undo brings it back), Ctrl D copies it.
            onKeyDown={(e) => {
              if (isLive) return;
              const id = (e.target as HTMLElement).closest<HTMLElement>("[data-slide]")?.dataset.slide;
              const i = slides.findIndex((x) => x.id === id);
              if (i < 0) return;
              const s = slides[i];
              const focusAt = (slideId: string) => requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-slide="${slideId}"] button`)?.focus());
              if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
                e.preventDefault();
                e.stopPropagation();
                if (e.key === "ArrowUp" && i > 0) void move(s.id, slides[i - 1].id);
                if (e.key === "ArrowDown" && i < slides.length - 1) void move(s.id, slides[i + 2]?.id ?? null);
                focusAt(s.id);
              } else if ((e.key === "Delete" || e.key === "Backspace") && !e.altKey && !e.ctrlKey && !e.metaKey) {
                e.preventDefault();
                e.stopPropagation();
                remove(s);
                const next = slides.filter((x) => x.id !== s.id)[Math.min(i, slides.length - 2)];
                if (next) focusAt(next.id);
              } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
                e.preventDefault();
                e.stopPropagation();
                if (!deckFull && !isLocal(s)) void duplicate(s);
              }
            }}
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
                data-slide={s.id}
                // Live: present mode, nothing moves.
                draggable={!isLive}
                onDragStart={(e) => {
                  setDragging(s.id);
                  e.dataTransfer.effectAllowed = "move";
                }}
                onDragOver={(e) => {
                  if (!dragging) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  // Over its top half: before it; its bottom half: before the next (or at the end).
                  const r = e.currentTarget.getBoundingClientRect();
                  setDropOn(e.clientY < r.top + r.height / 2 ? s.id : (slides[i + 1]?.id ?? "end"));
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragging && dropOn) void move(dragging, dropOn === "end" ? null : dropOn);
                  setDragging(null);
                  setDropOn(null);
                }}
                onDragEnd={() => {
                  setDragging(null);
                  setDropOn(null);
                }}
                // Right-click: move it up or down a place, or delete it (not while Live: nothing changes then).
                onContextMenu={(e) => {
                  if (isLive) return;
                  e.preventDefault();
                  setSlideMenu({ x: e.clientX, y: e.clientY, id: s.id });
                }}
                // Out of view, a slide's thumbnail isn't drawn until it's scrolled to (a long presentation opens quickly).
                className={`relative rounded-lg transition-opacity [contain-intrinsic-size:auto_110px] [content-visibility:auto] ${dragging === s.id ? "opacity-35" : ""}`}
              >
                {/* Where it lands: a line between slides. */}
                {dragging && dropOn === s.id && <DropLine edge="top" />}
                <button
                  type="button"
                  onClick={() => select(s)}
                  onDoubleClick={() => showNow(s)}
                  title={isLive ? nameOf(s) : `${nameOf(s)} · drag or Alt ↑↓ to reorder · Delete to remove · right-click for more`}
                  className={`group/slide flex w-full items-start gap-1.5 rounded-lg p-1 text-left ${isLive ? "" : "cursor-grab active:cursor-grabbing"}`}
                >
                  {/* Its number, and the dots that say it can be dragged into another place. */}
                  <span className="flex w-4 shrink-0 flex-col items-center gap-1.5 pt-0.5">
                    <span className={`text-xs font-bold tabular-nums ${s.id === selected ? "text-ink" : "text-faint"}`}>{i + 1}</span>
                    {!isLive && <GripVertical size={14} aria-hidden className="text-faint transition group-hover/slide:text-ink" />}
                  </span>
                  <span
                    className={`relative block aspect-video min-w-0 flex-1 overflow-hidden rounded-md bg-black ring-2 transition ${
                      onAir === s.id ? "ring-negative" : s.id === selected ? "ring-accent" : "ring-transparent hover:ring-line-strong"
                    }`}
                  >
                    <Cover slide={s} theme={display.slides} />
                  </span>
                </button>
              </li>
            ))}
            {/* The new page being designed, until its first save puts it in the list. */}
            {drafting && (
              <li className="flex items-start gap-1.5 p-1">
                <span className="w-4 shrink-0 pt-0.5 text-right text-xs font-bold text-ink tabular-nums">{slides.length + 1}</span>
                <span className="grid aspect-video min-w-0 flex-1 place-items-center rounded-md bg-black text-[10px] font-semibold text-white/60 ring-2 ring-accent">New</span>
              </li>
            )}
            {dragging && (
              <li
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropOn("end");
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragging) void move(dragging, null);
                  setDragging(null);
                  setDropOn(null);
                }}
                className="relative h-8"
              >
                {dropOn === "end" && <DropLine edge="top" />}
              </li>
            )}
          </ol>
        </aside>

        {/* The slide picked: designed ones open to edit; any other shows as it is */}
        <div className={`flex min-h-[420px] min-w-0 flex-1 flex-col lg:min-h-0 ${adding === "import" || (designing && !designGone && !qr && !isLive && uploading === null) ? "" : "card p-3"}`}>
          {adding === "import" ? (
            <div className="canvas-dots grid flex-1 place-items-center rounded-2xl p-6 ring-1 ring-line">
              <div className="w-full max-w-[480px]">
                <ImportPresentation<SavedSlide> churchId={churchId} deckId={deck.id} onAdded={addImported} onCancel={() => setAdding(null)} uploadPicture={(file) => uploadCanvasPicture(file, () => {})} uploadVideo={limits.videoSlides ? uploadCanvasVideo : undefined} />
              </div>
            </div>
          ) : uploading !== null ? (
            <div className="grid flex-1 place-items-center text-sm font-bold">Uploading {Math.round(uploading * 100)}%</div>
          ) : designing && !designGone && !qr && !isLive ? (
            // The page being designed: it saves itself as it changes.
            <CanvasEditor
              key={designing.key}
              initial={designSlide ? canvasOf(designSlide) : emptyCanvas()}
              title={designSlide?.title ?? ""}
              save={(doc, title) => saveDesign(designing.key, doc, title)}
              upload={uploadCanvasPicture}
              discard={discardCanvasPictures}
              onVideo={pickVideo}
              slideNumber={designSlide ? slides.findIndex((x) => x.id === designSlide.id) + 1 : slides.length + 1}
              footer={
                designSlide && (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {onAir === designSlide.id && <Chip tone="live">On screen: changes show as they save</Chip>}
                    {/* Its builds: which click is on screen (Next brings in the next). */}
                    {pageSteps(canvasOf(designSlide)) > 0 && (
                      <Chip>
                        {buildStep === 0 ? "Before its first click" : `Click ${buildStep} of ${pageSteps(canvasOf(designSlide))}`}
                      </Chip>
                    )}
                    <div role="toolbar" aria-label="This slide" className="inline-flex items-center gap-0.5 rounded-full bg-bg p-1 shadow-card ring-1 ring-line">
                      <ToolbarButton label={deckFull ? "This presentation is full" : "Duplicate (a copy at the end)"} onClick={() => void duplicate(designSlide)} disabled={deckFull}>
                        <Copy size={15} />
                      </ToolbarButton>
                      {decks.filter((d) => d.id !== designSlide.deck_id).length > 0 && (
                        <>
                          <MoveMenu label="Copy to…" copy options={decks.filter((d) => d.id !== designSlide.deck_id)} onPick={(id) => void copyToDeck(designSlide, id)} />
                          <MoveMenu label="Move to…" options={decks.filter((d) => d.id !== designSlide.deck_id)} onPick={(id) => void moveToDeck(designSlide, id)} />
                        </>
                      )}
                      <span aria-hidden className="mx-0.5 h-5 w-px bg-line-strong" />
                      <ToolbarButton label="Delete this slide" danger onClick={() => remove(designSlide)}>
                        <Trash2 size={15} />
                      </ToolbarButton>
                    </div>
                  </div>
                )
              }
            />
          ) : qr && !current ? (
            // The members' QR code is up and no slide is chosen: just what's on screen.
            <div className="overflow-hidden rounded-lg ring-2 ring-negative">
              <div className="aspect-video">
                <SlideView slide={qr} muted />
              </div>
            </div>
          ) : current ? (
            <>
              {/* The whole slide, always: as wide as fits, and no taller than the space (smaller if it must). */}
              <div className="grid min-h-[200px] flex-1 place-items-center [container-type:size]">
              <div
                className={`overflow-hidden rounded-lg ${qr || onAir === current.id ? "ring-2 ring-negative" : "ring-1 ring-line"}`}
                style={{ width: "min(100cqw, calc(100cqh * 16 / 9))" }}
              >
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
                      className="absolute right-2 bottom-2 z-10 inline-flex h-8 items-center gap-1.5 rounded-full bg-black/70 px-3 console-action text-white ring-1 ring-white/25 backdrop-blur-sm transition hover:bg-black/85 active:scale-[0.97]"
                    >
                      {current.fit === "width" ? <StretchVertical size={14} /> : <StretchHorizontal size={14} />}
                      {current.fit === "width" ? "Fit height" : "Fill width"}
                    </button>
                  )}
                </div>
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
                  {!isLocal(current) && [QUICK, ...decks].filter((d) => d.id !== deckId).length > 0 && (
                    <MoveMenu label="Copy to…" copy options={[QUICK, ...decks].filter((d) => d.id !== deckId)} onPick={(id) => void copyToDeck(current, id)} />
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
                  <ToolbarButton label="Delete this slide" danger onClick={() => remove(current)}>
                    <Trash2 size={15} />
                  </ToolbarButton>
                </div>
                )}
                {isLive && <Chip>Projecting: turn Live off to edit</Chip>}
                {/* A picture slide's transition: an imported PowerPoint brings its own. */}
                {!isLive && current.kind === "image" && <PictureTransition value={current.transition ?? null} onChange={(t) => void setTransition(current, t)} />}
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
              <div className="mt-3 flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <SpeakerNotes key={current.id} slide={slides.findIndex((x) => x.id === current.id) + 1} readOnly={isLive} value={current.notes ?? ""} onChange={(notes) => changeNotes(current, notes)} />
                </div>
                {/* Presenting: what Next brings, the slide's next click or the next slide. */}
                {isLive && <UpNext slide={current} step={buildStep} next={slides[slides.findIndex((x) => x.id === current.id) + 1]} theme={display.slides} />}
              </div>
              <p className="mt-2 text-xs text-muted">Arrows or Space to step · Enter to go live · Esc to blank</p>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center text-center text-sm text-muted">
              <SlidesArt size={52} className="mb-4 text-ink" />
              <p className="max-w-xs">This presentation has no slides yet.</p>
              <Button size="sm" className="mt-4" onClick={newDesign}>
                <Plus size={14} /> Add new page
              </Button>
            </div>
          )}
          {/* An older kind of slide being changed: its words, or its countdown. */}
          {editing && isTimer(editing) && (
            <div className="mt-3">
              <TimerEditor key={editing.id} existing={editing} onCancel={() => setEditing(null)} onSave={(kind, title, t) => saveTimer(kind, title, t, editing)} />
            </div>
          )}
          {editing && !isTimer(editing) && editing.kind !== "canvas" && (
            <div className="mt-3">
              <TextEditor key={editing.id} existing={editing} onCancel={() => setEditing(null)} onSave={(title, body, heading) => saveText(title, body, heading, editing)} />
            </div>
          )}
        </div>
      </div>
      {fileInputs}
    </div>
  );
}

/** A slide's little picture: its picture, its video, or a T for text. Nothing yet: an empty frame. */

const EFFECT_NAMES: Record<TransitionEffect, string> = { none: "None", fade: "Fade", push: "Push", zoom: "Zoom", wipe: "Wipe" };

/** How a picture slide comes onto the screen: the effect, and how quickly. */
function PictureTransition({ value, onChange }: { value: Transition | null; onChange: (t: Transition) => void }) {
  const t = value ?? { effect: "fade" as const, speed: "medium" as const };
  const pill = "h-8 rounded-full bg-surface-2 px-2.5 text-xs font-semibold outline-none ring-1 ring-line focus-visible:ring-2 focus-visible:ring-ink/70 disabled:opacity-50";
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted">
      Transition
      <select aria-label="Transition" value={t.effect} onChange={(e) => onChange({ ...t, effect: e.target.value as TransitionEffect })} className={pill}>
        {TRANSITIONS.map((x) => (
          <option key={x} value={x}>
            {EFFECT_NAMES[x]}
          </option>
        ))}
      </select>
      <select aria-label="Transition speed" value={t.speed} disabled={t.effect === "none"} onChange={(e) => onChange({ ...t, speed: e.target.value as TransitionSpeed })} className={pill}>
        <option value="fast">Fast</option>
        <option value="medium">Medium</option>
        <option value="slow">Slow</option>
      </select>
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
  const pill = (on: boolean) => `h-8 rounded-full px-3 console-action transition ${on ? "bg-bg text-ink shadow-card" : "text-muted hover:text-ink"}`;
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
              <span className="console-label text-muted">Counts down to</span>
              <input type="time" required value={t.time} onChange={(e) => setT({ ...t, time: e.target.value })} className={`${field} mt-1`} />
            </label>
          ) : (
            <label className="block">
              <span className="console-label text-muted">Minutes, from when it goes on screen</span>
              <input type="number" min={1} max={600} required value={t.minutes} onChange={(e) => setT({ ...t, minutes: Number(e.target.value) })} className={`${field} mt-1`} />
            </label>
          )}
        </>
      )}
      <label className="block">
        <span className="console-label text-muted">Words above the numbers</span>
        <input value={t.message} onChange={(e) => setT({ ...t, message: e.target.value })} maxLength={120} placeholder={kind === "clock" ? "e.g. The time is" : "e.g. Service starts in"} className={`${field} mt-1`} />
      </label>
      {kind === "countdown" && (
        <label className="block">
          <span className="console-label text-muted">When it reaches zero</span>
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
/** Another presentation to move (or, `copy`, copy) a slide to. */
function MoveMenu({ label, options, onPick, copy = false }: { label: string; options: SlideDeck[]; onPick: (id: string) => void; copy?: boolean }) {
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
        {copy ? <CopyPlus size={15} /> : <FolderInput size={15} />}
      </ToolbarButton>
      {open && (
        <div role="menu" aria-label={label} className="absolute right-0 bottom-full z-30 mb-2 w-60 overflow-hidden rounded-xl bg-bg p-1 shadow-pop ring-1 ring-line">
          <p className="console-label px-3 pt-2 pb-1 text-faint">{label}</p>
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



/**
 * While an announcement is scrolling across the screens: a round green button
 * in the sidebar, seen from every console, to take it down from anywhere.
 */
function AnnouncementsSideButton({ onStop }: { onStop: () => void }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the sidebar's slot exists only once the page is in the browser
  useEffect(() => setSlot(document.getElementById(SIDE_ACTIONS_ID)), []);
  if (!slot) return null;
  return createPortal(
    <button type="button" aria-label="Take the announcement down" onClick={onStop} className={`${SIDE_BUTTON} bg-accent-fill text-on-accent shadow-card hover:brightness-105`}>
      <Megaphone size={17} className="motion-safe:animate-pulse" />
      <SideLabel icon={<Megaphone size={18} />} label="Take announcement down" />
    </button>,
    slot,
  );
}

/** When a presentation was last changed: its latest slide's change (0 when none is known). */
function editedAt(slides: SavedSlide[]): number {
  return slides.reduce((n, x) => Math.max(n, x.updated_at ? Date.parse(x.updated_at) || 0 : 0), 0);
}

/** "just now", "5 min ago", "3 hours ago", "2 days ago", then the date. */
function timeAgo(at: number, now = Date.now()): string {
  const s = Math.max(0, (now - at) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86_400) {
    const h = Math.floor(s / 3600);
    return `${h} hour${h === 1 ? "" : "s"} ago`;
  }
  if (s < 7 * 86_400) {
    const d = Math.floor(s / 86_400);
    return `${d} day${d === 1 ? "" : "s"} ago`;
  }
  return new Date(at).toLocaleDateString("en", { day: "numeric", month: "short" });
}

/**
 * A slide drawn small, filling its box: a presentation's cover, a page in the
 * list. Still (a countdown shows a time without ticking) and only redrawn
 * when its slide changes: a presentation's whole list doesn't redraw every
 * second, or with every save, in a console that may be out of sight while
 * a service runs.
 */
const Cover = memo(function Cover({ slide, theme }: { slide?: SavedSlide; theme: DisplaySettings["slides"] }) {
  const shown = useMemo(() => (slide && (slide.kind === "canvas" || slide.kind === "text" || isTimer(slide)) ? toSlide(slide) : null), [slide]);
  if (!slide) return <span className="grid h-full w-full place-items-center text-xs font-semibold text-white/50">No slides yet</span>;
  if (slide.kind === "local_video")
    return (
      <span className="grid h-full w-full place-items-center text-white/60">
        <Film size={18} />
      </span>
    );
  if (slide.kind === "image" && slide.image_url)
    // eslint-disable-next-line @next/next/no-img-element -- a small copy of the church's own picture
    return <img src={thumbUrl(slide.image_url)} alt="" loading="lazy" className="h-full w-full object-cover" />;
  if (slide.kind === "video" && slide.image_url && videoPosterUrl(slide.image_url))
    // eslint-disable-next-line @next/next/no-img-element -- the video's first frame, small
    return <img src={videoPosterUrl(slide.image_url)!} alt="" loading="lazy" className="h-full w-full object-cover" />;
  if (shown?.kind === "canvas" && shown.canvas) return <CanvasView doc={shown.canvas} still />;
  // Words, countdowns and clocks, in the church's slides look.
  return (
    <span className="pointer-events-none absolute inset-0">
      <SlideView slide={shown} theme={theme} muted still />
    </span>
  );
});

/** While presenting, beside the notes: what Next brings (the slide's next click, or the next slide, small). */
function UpNext({ slide, step, next, theme }: { slide: SavedSlide; step: number; next?: SavedSlide; theme: DisplaySettings["slides"] }) {
  const clicks = slide.kind === "canvas" ? pageSteps(canvasOf(slide)) : 0;
  const click = step < clicks ? step + 1 : 0;
  return (
    <section aria-label="Up next" className="w-40 shrink-0 card p-2">
      <p className="console-label px-0.5 pb-1.5 text-muted">{click ? `Next: click ${click} of ${clicks}` : next ? "Up next" : "Last slide"}</p>
      {!click && next && (
        <div className="relative aspect-video overflow-hidden rounded-md bg-black ring-1 ring-line">
          <Cover slide={next} theme={theme} />
        </div>
      )}
      {!click && next && <p className="mt-1.5 truncate px-0.5 text-xs text-muted">{nameOf(next)}</p>}
    </section>
  );
}

/** A presentation's name, changed where it shows (Enter or leaving the box saves it). */
function DeckTitle({ name, onSave }: { name: string; onSave: (name: string) => Promise<string | void> }) {
  const [value, setValue] = useState(name);
  const [problem, setProblem] = useState("");
  const save = async () => {
    if (value.trim() === name.trim() || !value.trim()) return setValue(name);
    const p = await onSave(value);
    setProblem(p ?? "");
  };
  return (
    <span className="flex min-w-0 items-center gap-2">
      <input
        value={value}
        onChange={(e) => setValue(e.target.value.slice(0, 80))}
        onBlur={() => void save()}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") {
            setValue(name);
            (e.target as HTMLInputElement).blur();
          }
        }}
        placeholder="Name this presentation"
        aria-label="Presentation name"
        className="h-9 w-56 min-w-0 rounded-full bg-transparent px-3 text-base font-bold outline-none placeholder:font-semibold placeholder:text-faint hover:bg-surface-2 focus:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ink/70"
      />
      {problem && <span className="text-xs text-negative">{problem}</span>}
    </span>
  );
}

/** Where a dragged slide will land: a bright line with a dot at its start. */
function DropLine({ edge }: { edge: "top" }) {
  return (
    <span aria-hidden className={`pointer-events-none absolute right-1 left-5 z-10 flex items-center ${edge === "top" ? "-top-[4px]" : ""}`}>
      <span className="h-2 w-2 shrink-0 rounded-full bg-accent-fill ring-2 ring-surface" />
      <span className="h-0.5 flex-1 rounded-full bg-accent-fill" />
    </span>
  );
}
