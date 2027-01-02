"use client";

import {
Film,
ImagePlus, TimerIcon,
ChartColumnBig, Type
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { CanvasView, layerStyle } from "@/components/canvas-view";
import { SpeakerNotes } from "./speaker-notes";
import { confirmDialog } from "@/components/confirm";
import { ErrorToast } from "@/components/error-toast";
import { FONTS } from "@/lib/display/theme";
import {
addLayer,
alignLayers,
boundsOf,
distributeLayers,
duplicateLayers,
groupLayers,
groupOf,
moveLayers,
removeLayers,
type Align,
hasContent,
titleAndText,
DEFAULT_TRANSITION,
SPEEDS, newCountdown,
countdownWithWords, canvasFileIds,
CANVAS_H,
CANVAS_W,
duplicateLayer,
newImage,
newShape,
newChart, newQr, pageSteps, newText, inkOn, lightPage,
removeLayer,
snapMove,
updateLayer, markWords,
rebaseMarks, type CanvasDoc, type Layer, type TextLayer
} from "@/lib/slides/canvas";
import { copyLayers, heldClip, heldFiles, isHeld, pasteLayers } from "@/lib/slides/clipboard";
import { drawnBox, evenSnap, layersAt, placeNew } from "@/lib/slides/placing";
import { useConsoleActive } from "../active";
import { EditorMenu, type MenuAt } from "./editor-menu";
import { EditorActions, EditorTools } from "./editor-tools";
import { CornerTools, DragReadout, KeysCard, SelectionBar } from "./editor-float";
import { TypingBox, HtmlTypingBox } from "./editor-typing";
import { SidePanel } from "./editor-panels";
import { QrDialog } from "./editor-qr";
import { MIN } from "./editor-fields";
import { MIN_ZOOM, MAX_ZOOM } from "./editor-tools";

// The canvas slide editor: the page in the middle, drawn exactly as the
// screens draw it (components/canvas-view.tsx); the layers on the left, top
// first; the selected layer's settings (or the page's) on the right.
//
// On the page: click to select; drag to move (snapping to the page's edges
// and centre, and to the other layers' edges and centres; Alt to place
// freely); the handles resize (Shift keeps the shape; a picture's corners
// always do) and the one above rotates (Shift in 15° steps); double-click
// words to change them; Alt-click picks what's underneath. A bar by what's
// selected has its most used settings, and right-click the rest. Copy, cut
// and paste work between slides (lib/slides/clipboard.ts), and a picture or
// words copied anywhere paste onto the page. Every key is listed on "?"
// (editor-float.tsx KeysCard). While the editor has focus its keys are its own: none reach
// the console (where an arrow steps the slides on screen).
//
// It sits in the Slides console's main panel and saves itself: a moment
// after each change, and once more as it closes (another slide picked, the
// console left). A new page is saved the first time it has something on it,
// named "Untitled 01" (and so on) until it's given a name.

type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
const HANDLES: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
/** Changes to the same setting this close together are one undo step (typing a number, dragging a slider). */
const COALESCE_MS = 700;

type Drag =
  | { kind: "move"; ids: string[]; starts: Layer[]; x0: number; y0: number; before: CanvasDoc; /** Past the few pixels a click wobbles. */ moved?: boolean; /** Alt-click: what was picked, to pick the one under it. */ under?: string[]; /** Just clicked, not dragged: picks this instead. */ click?: string[] }
  /** A box dragged on the page: what it touches is picked (added to `base`, with Shift). */
  | { kind: "marquee"; x0: number; y0: number; px: number; py: number; base: string[]; before: CanvasDoc; moved?: boolean }
  | { kind: "resize"; id: string; handle: Handle; x0: number; y0: number; start: Layer; before: CanvasDoc }
  | { kind: "rotate"; id: string; cx: number; cy: number; before: CanvasDoc };

export type Uploaded = { url: string; public_id: string };
/** How far the mouse goes before a press on a layer becomes a drag. */
const DRAG_START_PX = 3;

/** How long after the last change the page saves itself. */
const AUTOSAVE_MS = 1000;

export function CanvasEditor({
  initial: opened,
  title: openedTitle,
  save,
  upload,
  discard,
  onVideo,
  footer,
  slideNumber,
}: {
  initial: CanvasDoc;
  title: string;
  /** Saves the page (made the first time); the name it's saved under (a new page's "Untitled 01"), or why not. */
  save: (doc: CanvasDoc, title: string) => Promise<{ title: string } | { error: string }>;
  /** Puts a picture in the church's storage; its address, or why not. */
  upload: (file: File, onProgress: (done: number) => void) => Promise<Uploaded | { error: string }>;
  /**
   * Pictures this slide no longer shows, once it's saved (taken off it) or
   * closed unsaved (uploaded meanwhile): for deleting from storage. Never
   * while editing, so Undo can always bring a picture back.
   */
  discard?: (publicIds: string[]) => void;
  /** An empty page offers a video too: a video slide, played from this computer. */
  onVideo?: () => void;
  /** Under the editor: the saved slide's own actions (move, duplicate, delete). */
  footer?: ReactNode;
  /** Where it is in the presentation (its notes say so). */
  slideNumber?: number;
}) {
  // The page as it was when the editor opened: later saves change the slide, not this.
  const [initial] = useState(opened);
  const [initialTitle] = useState(openedTitle);
  const [doc, setDoc] = useState(initial);
  const [title, setTitle] = useState(initialTitle);
  const [past, setPast] = useState<CanvasDoc[]>([]);
  const [future, setFuture] = useState<CanvasDoc[]>([]);
  /** The layers picked: one, a group, or several (Shift-click, or a box dragged round them). */
  const [picked, setPicked] = useState<string[]>([]);
  /** The one layer picked, when it's one (its handles and settings show). */
  const selected = picked.length === 1 ? picked[0] : null;
  /** The box being dragged round layers, in page units. */
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [typing, setTyping] = useState<string | null>(null);
  /** What a drag is doing, once it's moving: its size or gaps show, and the bar by the selection waits. */
  const [doing, setDoing] = useState<"move" | "resize" | "rotate" | null>(null);
  /** The list of keys, open or not. */
  const [keys, setKeys] = useState(false);
  const closeKeys = useCallback(() => {
    setKeys(false);
    root.current?.focus({ preventScroll: true });
  }, []);
  const [guides, setGuides] = useState<{ v: number[]; h: number[] }>({ v: [], h: [] });
  const [busy, setBusy] = useState<"uploading" | null>(null);
  /** How far a picture's upload has got, 0 to 1, shown on the page. */
  const [progress, setProgress] = useState(0);
  /** Bumped to play the page's transition in the editor. */
  const [replay, setReplay] = useState(0);
  const [status, setStatus] = useState<"saved" | "saving" | "failed" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const page = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);

  // ---- Zoom -------------------------------------------------------------------
  // 1 is the page fitted to the space (as it opens). Closer, it grows over the
  // whole canvas (under the tools and notes too, no scrollbars) and is moved
  // by panning: the Pan tool (on as soon as it's zoomed in), Space held down,
  // the middle button, or scrolling. Dragging and resizing read the page's
  // size as it is on screen (toPage), so they land where they're dropped at any zoom.
  const stage = useRef<HTMLDivElement>(null);
  /** The space the page fits in at 1 (its centre is where the page's centre sits, before panning). */
  const fitBox = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const zoomNow = useRef(1);
  /** How far the page is moved from the middle, in screen pixels. */
  const [pan, setPanState] = useState({ x: 0, y: 0 });
  const panNow = useRef({ x: 0, y: 0 });
  const [tool, setTool] = useState<"select" | "pan">("select");
  /** Space held down: panning for as long as it is. */
  const [spaceHeld, setSpaceHeld] = useState(false);
  /** A pan, kept so the page always stays partly in view. */
  const setPan = useCallback((p: { x: number; y: number }, z = zoomNow.current) => {
    const r = fitBox.current?.getBoundingClientRect();
    let next = { x: 0, y: 0 };
    if (r && z > 1) {
      const mx = (r.width * z - r.width) / 2 + r.width * 0.35;
      const my = (r.height * z - r.height) / 2 + r.height * 0.35;
      next = { x: Math.max(-mx, Math.min(mx, p.x)), y: Math.max(-my, Math.min(my, p.y)) };
    }
    panNow.current = next;
    setPanState(next);
  }, []);
  /** Zooms to `next`, keeping the point under the mouse (or the middle of the view) where it is. */
  const zoomTo = useCallback(
    (next: number, at?: { clientX: number; clientY: number }) => {
      const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(next * 100) / 100));
      const before = zoomNow.current;
      if (z === before) return;
      const r = fitBox.current?.getBoundingClientRect();
      const px = r && at ? at.clientX - (r.left + r.width / 2) : 0;
      const py = r && at ? at.clientY - (r.top + r.height / 2) : 0;
      const k = z / before;
      zoomNow.current = z;
      setZoom(z);
      setPan({ x: px - (px - panNow.current.x) * k, y: py - (py - panNow.current.y) * k }, z);
      // Zoomed in: the hand, to move about; back to fitting: the arrow again.
      if (z > 1 && before <= 1) setTool("pan");
      if (z <= 1) setTool("select");
    },
    [setPan],
  );
  /** Close up on what's picked, in the middle of the view (never further out than the whole page). */
  const zoomToPicked = () => {
    const at = docRef.current.layers.filter((l) => picked.includes(l.id));
    const fit = fitBox.current?.getBoundingClientRect();
    if (!at.length || !fit) return;
    const b = boundsOf(at.map(drawnBox));
    // Page units to pixels, at 1.
    const k = Math.min(fit.width / CANVAS_W, fit.height / CANVAS_H);
    const z = Math.min(MAX_ZOOM, Math.max(1, Math.floor(Math.min((fit.width * 0.8) / (b.w * k), (fit.height * 0.7) / (b.h * k)) * 100) / 100));
    zoomNow.current = z;
    setZoom(z);
    setTool("select");
    setPan({ x: (CANVAS_W / 2 - b.x - b.w / 2) * k * z, y: (CANVAS_H / 2 - b.y - b.h / 2) * k * z }, z);
  };
  /** The next step in or out from here. */
  const zoomStep = useCallback((dir: 1 | -1) => {
    const now = zoomNow.current;
    zoomTo(dir > 0 ? (ZOOM_STEPS.find((s) => s > now + 0.001) ?? MAX_ZOOM) : ([...ZOOM_STEPS].reverse().find((s) => s < now - 0.001) ?? MIN_ZOOM));
  }, [zoomTo]);
  // Ctrl or Cmd with the wheel (a trackpad's pinch too) zooms around the mouse, not the browser's page;
  // zoomed in, plain scrolling (two fingers on a trackpad) moves the page about.
  useEffect(() => {
    const el = stage.current?.parentElement;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        zoomTo(zoomNow.current * Math.exp(-e.deltaY * 0.0025), e);
      } else if (zoomNow.current > 1 && !(e.target as HTMLElement).closest("[data-overlay]")) {
        e.preventDefault();
        setPan({ x: panNow.current.x - e.deltaX, y: panNow.current.y - e.deltaY });
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomTo, setPan]);
  // The window resized: the pan kept in bounds.
  useEffect(() => {
    const el = fitBox.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setPan(panNow.current));
    ro.observe(el);
    return () => ro.disconnect();
  }, [setPan]);
  /** Panning by dragging: from where the press was. */
  const panning = useRef<{ x0: number; y0: number; p0: { x: number; y: number } } | null>(null);
  const [grabbing, setGrabbing] = useState(false);
  const panMode = zoom > 1 && (tool === "pan" || spaceHeld);
  function onStagePointerDownCapture(e: React.PointerEvent) {
    // Over the tools or the notes: theirs.
    if ((e.target as HTMLElement).closest("[data-overlay]")) return;
    if (!(panMode || (e.button === 1 && zoom > 1))) return;
    e.preventDefault();
    e.stopPropagation();
    panning.current = { x0: e.clientX, y0: e.clientY, p0: panNow.current };
    setGrabbing(true);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function onStagePointerMove(e: React.PointerEvent) {
    const p = panning.current;
    if (p) setPan({ x: p.p0.x + e.clientX - p.x0, y: p.p0.y + e.clientY - p.y0 });
  }
  function onStagePointerUp() {
    if (!panning.current) return;
    panning.current = null;
    setGrabbing(false);
  }
  const drag = useRef<Drag | null>(null);
  const last = useRef<{ key: string; at: number } | null>(null);
  // The page as it is this moment (state lags a render behind): kept with every change.
  const docRef = useRef(initial);
  const put = useCallback((next: CanvasDoc) => {
    docRef.current = next;
    setDoc(next);
  }, []);
  /** Picks a layer (and the rest of its group), or nothing. */
  const setSelected = useCallback((id: string | null) => setPicked(id ? groupOf(docRef.current, id) : []), []);
  /** Playing the page's clicks in the editor (Preview clicks): the click showing, null when not. */
  const [playing, setPlaying] = useState<number | null>(null);
  const playTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Shows the page as it goes up, then each click in turn, then everything again. */
  const playClicks = useCallback(() => {
    if (playTimer.current) clearTimeout(playTimer.current);
    const last = pageSteps(docRef.current);
    const show = (n: number) => {
      setPlaying(n);
      playTimer.current = setTimeout(() => (n < last ? show(n + 1) : setPlaying(null)), n === 0 ? 700 : 1100);
    };
    show(0);
  }, []);
  useEffect(() => () => {
    if (playTimer.current) clearTimeout(playTimer.current);
  }, []);
  const titleRef = useRef(initialTitle);
  const rename = (t: string) => {
    titleRef.current = t;
    setTitle(t);
  };

  const layer = doc.layers.find((l) => l.id === selected) ?? null;
  // The empty page's buttons go as soon as one is used, and the keyboard with them: the editor
  // takes it back, so Undo, Delete and the arrows work at once (and never reach the console).
  const blank = doc.layers.length === 0;
  const wasBlank = useRef(blank);
  useEffect(() => {
    if (wasBlank.current && !blank && (document.activeElement === document.body || !document.activeElement)) root.current?.focus({ preventScroll: true });
    wasBlank.current = blank;
  }, [blank]);

  /** A change, as one undo step (or folded into the last when it's the same setting, moments later). */
  const commit = useCallback(
    (next: CanvasDoc, key?: string) => {
      const now = Date.now();
      const fold = key && last.current?.key === key && now - last.current.at < COALESCE_MS;
      last.current = key ? { key, at: now } : null;
      const before = docRef.current;
      if (!fold) setPast((p) => [...p.slice(-99), before]);
      setFuture([]);
      put(next);
    },
    [put],
  );

  const change = (id: string, c: Partial<Layer>, key?: string) => commit(updateLayer(docRef.current, id, c), key && `${id}:${key}`);
  /**
   * Starts editing a text layer's words. An imported one, shown exactly as
   * designed (its words picture), becomes text first: in its own font when
   * ReedArk has it; otherwise, once asked, in ReedArk's nearest. Its place,
   * size and colour stay. False when they'd rather keep it as designed.
   */
  async function editWords(l: TextLayer, type = true): Promise<boolean> {
    if (l.picture && !l.picture.same) {
      const font = FONTS.find((f) => f.key === l.font)?.label ?? "ReedArk's nearest font";
      const ok = await confirmDialog({
        title: "Edit this text?",
        body: `It shows exactly as designed in PowerPoint, in a font ReedArk doesn't have. To edit the words, it changes to ${font}, the nearest ReedArk has. Its place, size and colour stay the same.`,
        confirmLabel: "Edit text",
        cancelLabel: "Keep design",
      });
      if (!ok) return false;
    }
    if (l.picture) change(l.id, { picture: undefined });
    if (type) {
      setSelected(l.id);
      setTyping(l.id);
    }
    return true;
  }

  const undo = () => {
    if (!past.length) return;
    const now = docRef.current;
    setPast(past.slice(0, -1));
    setFuture([now, ...future]);
    put(past[past.length - 1]);
    last.current = null;
  };
  const redo = () => {
    if (!future.length) return;
    const now = docRef.current;
    setPast([...past, now]);
    setFuture(future.slice(1));
    put(future[0]);
    last.current = null;
  };

  // Pictures uploaded while this editor is open (see `discard`).
  const uploaded = useRef(new Set<string>());
  const unused = (keep: CanvasDoc, also: string[]) => {
    // What was copied or cut here can still be pasted on another slide: its pictures stay.
    const kept = new Set([...canvasFileIds(keep), ...heldFiles()]);
    return [...new Set([...also, ...uploaded.current])].filter((f) => !kept.has(f));
  };

  const toPage = useCallback(() => {
    const r = page.current!.getBoundingClientRect();
    return { r, scale: r.width / CANVAS_W };
  }, []);

  // Right-click: the canvas's own menu (for the layer there, or the page), not the browser's.
  const [menu, setMenu] = useState<MenuAt | null>(null);
  /** Picked from underneath: a drag moves it, though something else is on top of it. */
  const reached = useRef<string | null>(null);
  const [panel, setPanel] = useState<"settings" | "layers">("settings");
  /** Narrow screens (below 1280 px): the settings panel is a drawer over the canvas, open or not. */
  const [drawer, setDrawer] = useState(false);
  const closeDrawer = useCallback(() => setDrawer(false), []);
  function openMenu(e: React.MouseEvent, id: string | undefined) {
    e.preventDefault();
    const l = doc.layers.find((x) => x.id === id);
    if (l && !picked.includes(l.id)) setSelected(l.id);
    setTyping(null);
    // From the layer list there's no point on the page.
    const onPage = !!page.current?.contains(e.target as Node);
    const { r, scale } = toPage();
    setMenu({ x: e.clientX, y: e.clientY, id: l?.id, ...(onPage && { at: { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale } }) });
  }

  // ── The page: select, move, resize, rotate ──
  /** Picks a layer that something else is on top of. */
  const pickUnder = useCallback((id: string) => {
    setSelected(id);
    reached.current = id;
  }, [setSelected]);

  function onPagePointerDown(e: React.PointerEvent) {
    if (e.button !== 0 || !page.current) return;
    const t = e.target as HTMLElement;
    // Keys go to the editor once the page is touched (pointerdown is held back below, so focus wouldn't move).
    if (!root.current?.contains(document.activeElement)) root.current?.focus({ preventScroll: true });
    if (t.closest("button")) return;
    const handle = t.closest<HTMLElement>("[data-handle]")?.dataset.handle;
    const { r, scale } = toPage();
    if (handle && layer) {
      e.preventDefault();
      if (handle === "rotate") {
        drag.current = { kind: "rotate", id: layer.id, cx: r.left + (layer.x + layer.w / 2) * scale, cy: r.top + (layer.y + layer.h / 2) * scale, before: doc };
      } else {
        drag.current = { kind: "resize", id: layer.id, handle: handle as Handle, x0: e.clientX, y0: e.clientY, start: layer, before: doc };
      }
      return;
    }
    if (t.closest("textarea")) return;
    const id = t.closest<HTMLElement>("[data-layer]")?.dataset.layer;
    const here = layersAt(doc, (e.clientX - r.left) / scale, (e.clientY - r.top) / scale);
    const top = doc.layers.find((l) => l.id === id && !l.locked);
    // Something picked from underneath stays the one a drag moves; a plain click picks what's on top again.
    const below = reached.current && picked.includes(reached.current) ? here.find((l) => l.id === reached.current && !l.locked) : undefined;
    const hit = below ?? top;
    const adding = e.shiftKey || e.metaKey || e.ctrlKey;
    setTyping(null);
    if (!hit) {
      // On the page itself: a box dragged picks what it touches (Shift adds to what's picked).
      e.preventDefault();
      drag.current = { kind: "marquee", x0: e.clientX, y0: e.clientY, px: (e.clientX - r.left) / scale, py: (e.clientY - r.top) / scale, base: adding ? picked : [], before: doc };
      if (!adding) setPicked([]);
      return;
    }
    e.preventDefault();
    const its = groupOf(doc, hit.id);
    if (adding) {
      // Shift-click: in or out of what's picked (a group as one).
      setPicked((p) => (its.every((x) => p.includes(x)) ? p.filter((x) => !its.includes(x)) : [...p, ...its.filter((x) => !p.includes(x))]));
      return;
    }
    // On one of several picked: they all move; otherwise it (and its group) is picked and moves.
    const ids = picked.includes(hit.id) ? picked : its;
    if (!picked.includes(hit.id)) setPicked(its);
    drag.current = {
      kind: "move",
      ids,
      starts: doc.layers.filter((l) => ids.includes(l.id)),
      x0: e.clientX,
      y0: e.clientY,
      before: doc,
      ...(e.altKey && { under: picked }),
      ...(below && top && below.id !== top.id && { click: groupOf(doc, top.id) }),
    };
  }

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = drag.current;
      if (!d || !page.current) return;
      // A click isn't a drag: a hand's jitter of a pixel or two doesn't move the layer.
      if ((d.kind === "move" || d.kind === "marquee") && !d.moved) {
        if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < DRAG_START_PX) return;
        d.moved = true;
      }
      if (d.kind !== "marquee") setDoing(d.kind);
      const { scale, r } = toPage();
      const cur = docRef.current;
      if (d.kind === "marquee") {
        const px = (e.clientX - r.left) / scale;
        const py = (e.clientY - r.top) / scale;
        const box = { x: Math.min(px, d.px), y: Math.min(py, d.py), w: Math.abs(px - d.px), h: Math.abs(py - d.py) };
        setMarquee(box);
        // Whatever it touches, groups whole.
        const touched = cur.layers
          .filter((l) => !l.locked && !l.hidden && l.x < box.x + box.w && l.x + l.w > box.x && l.y < box.y + box.h && l.y + l.h > box.y)
          .flatMap((l) => groupOf(cur, l.id));
        const next = [...new Set([...d.base, ...touched])];
        setPicked((p) => (p.length === next.length && p.every((x, i) => x === next[i]) ? p : next));
        return;
      }
      if (d.kind === "move") {
        // The box round everything moving is what snaps.
        const b = boundsOf(d.starts);
        let x = b.x + (e.clientX - d.x0) / scale;
        let y = b.y + (e.clientY - d.y0) / scale;
        if (!e.altKey) {
          const others = cur.layers.filter((l) => !d.ids.includes(l.id) && !l.hidden);
          const s = snapMove({ x, y, w: b.w, h: b.h }, others);
          // Lined up with nothing: at an even gap from its neighbours, when it's near one.
          x = s.guides.v.length ? s.x : (evenSnap({ x, y: s.y, w: b.w, h: b.h }, others, "x") ?? x);
          y = s.guides.h.length ? s.y : (evenSnap({ x, y, w: b.w, h: b.h }, others, "y") ?? y);
          setGuides(s.guides);
        } else setGuides({ v: [], h: [] });
        const start = new Map(d.starts.map((l) => [l.id, l]));
        put({ ...cur, layers: cur.layers.map((l) => { const s0 = start.get(l.id); return s0 ? ({ ...l, x: Math.round(s0.x + x - b.x), y: Math.round(s0.y + y - b.y) } as Layer) : l; }) });
      } else if (d.kind === "resize") {
        const s = d.start;
        const rad = (s.rotation * Math.PI) / 180;
        // The pointer's travel in the layer's own (unrotated) frame.
        const dx = (e.clientX - d.x0) / scale;
        const dy = (e.clientY - d.y0) / scale;
        const lx = dx * Math.cos(-rad) - dy * Math.sin(-rad);
        const ly = dx * Math.sin(-rad) + dy * Math.cos(-rad);
        let left = 0;
        let top = 0;
        let w = s.w;
        let h = s.h;
        if (d.handle.includes("e")) w = s.w + lx;
        if (d.handle.includes("w")) {
          w = s.w - lx;
          left = lx;
        }
        if (d.handle.includes("s")) h = s.h + ly;
        if (d.handle.includes("n")) {
          h = s.h - ly;
          top = ly;
        }
        const corner = d.handle.length === 2;
        if (corner && (e.shiftKey || s.type === "image" || s.type === "qr")) {
          // The shape kept: the larger change wins.
          const ratio = s.w / s.h;
          if (Math.abs(w / s.w) > Math.abs(h / s.h)) h = w / ratio;
          else w = h * ratio;
          if (d.handle.includes("w")) left = s.w - w;
          if (d.handle.includes("n")) top = s.h - h;
        }
        if (w < MIN) {
          if (d.handle.includes("w")) left -= MIN - w;
          w = MIN;
        }
        if (h < MIN) {
          if (d.handle.includes("n")) top -= MIN - h;
          h = MIN;
        }
        // The opposite side stays put: move the centre by the change, turned back into the page's frame.
        const ox = left + w / 2 - s.w / 2;
        const oy = top + h / 2 - s.h / 2;
        const cx = s.x + s.w / 2 + ox * Math.cos(rad) - oy * Math.sin(rad);
        const cy = s.y + s.h / 2 + ox * Math.sin(rad) + oy * Math.cos(rad);
        put(updateLayer(cur, d.id, { x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w: Math.round(w), h: Math.round(h) }));
      } else {
        let deg = (Math.atan2(e.clientY - d.cy, e.clientX - d.cx) * 180) / Math.PI + 90;
        if (deg > 180) deg -= 360;
        if (e.shiftKey) deg = Math.round(deg / 15) * 15;
        else for (const a of [-180, -90, 0, 90, 180]) if (Math.abs(deg - a) < 4) deg = a;
        put(updateLayer(cur, d.id, { rotation: Math.round(deg) }));
      }
    };
    const up = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      drag.current = null;
      setDoing(null);
      if (d.kind === "move" && !d.moved && page.current) {
        if (d.under) {
          // Alt-click: the one under what's picked there (round to the top again).
          const { scale, r } = toPage();
          const here = layersAt(docRef.current, (e.clientX - r.left) / scale, (e.clientY - r.top) / scale).filter((l) => !l.locked);
          const now = here.findIndex((l) => d.under!.includes(l.id));
          const next = here[(Math.max(0, now) + 1) % here.length];
          if (next) pickUnder(next.id);
        } else if (d.click) setPicked(d.click);
      }
      if (d.kind === "marquee") setMarquee(null);
      // Only when there are guides to clear (a plain click draws nothing again).
      setGuides((g) => (g.v.length || g.h.length ? { v: [], h: [] } : g));
      // One undo step for the whole drag, if anything moved.
      if (docRef.current !== d.before) {
        setPast((p) => [...p.slice(-99), d.before]);
        setFuture([]);
        last.current = null;
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [toPage, put, pickUnder]);

  // ── Adding ──
  const pictureInput = useRef<HTMLInputElement>(null);
  const backgroundInput = useRef<HTMLInputElement>(null);

  /** Puts something new on the page, in a free space (lib/slides/placing.ts), and picks it (the last, of several). */
  function add(...layers: Layer[]) {
    const [first, ...rest] = placeNew(docRef.current, layers);
    commit(rest.reduce(addLayer, addLayer(docRef.current, first)));
    setSelected(layers[layers.length - 1].id);
    setTool("select");
  }

  /** The QR code whose logo is being chosen. */
  const logoFor = useRef<string | null>(null);
  const logoInput = useRef<HTMLInputElement>(null);
  const [askQr, setAskQr] = useState(false);
  const closeQr = useCallback(() => {
    setAskQr(false);
    root.current?.focus({ preventScroll: true });
  }, []);

  async function uploadPicture(file: File | undefined, to: "layer" | "background" | { logo: string | null }) {
    if (!file) return;
    setError(null);
    setBusy("uploading");
    setProgress(0);
    const got = await upload(file, setProgress);
    setBusy(null);
    if ("error" in got) {
      setError(got.error);
      return;
    }
    uploaded.current.add(got.public_id);
    if (to === "background") {
      commit({ ...docRef.current, background: { ...docRef.current.background, image: got.url, public_id: got.public_id } });
      return;
    }
    if (typeof to === "object") {
      // (Nothing to put it in when the code was deleted meanwhile.)
      if (to.logo) commit(updateLayer(docRef.current, to.logo, { logo: { src: got.url, public_id: got.public_id } }));
      return;
    }
    // Its natural shape, read before it goes on the page.
    const size = await new Promise<{ w: number; h: number }>((done) => {
      const img = new Image();
      img.onload = () => done({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => done({ w: 16, h: 9 });
      img.src = got.url;
    });
    // On an empty page a picture fills it (a picture shown on its own); with
    // something already there, it comes in at half the page, to arrange.
    const pic = newImage(got.url, size.w, size.h, got.public_id);
    add(docRef.current.layers.length === 0 ? { ...pic, x: 0, y: 0, w: CANVAS_W, h: CANVAS_H, fit: "cover" } : pic);
  }

  // ── Keys ──
  // ---- Several picked at once ----
  const alignPicked = (how: Align) => commit(alignLayers(docRef.current, picked, how));
  const distributePicked = (axis: "x" | "y") => commit(distributeLayers(docRef.current, picked, axis));
  const groupPicked = (on: boolean) => commit(groupLayers(docRef.current, picked, on));
  const duplicatePicked = () => {
    const d = duplicateLayers(docRef.current, picked);
    if (!d.ids.length) return;
    commit(d.doc);
    setPicked(d.ids);
  };
  const removePicked = () => {
    commit(removeLayers(docRef.current, picked));
    setPicked([]);
    // The bar it was done from is gone: the keyboard stays with the canvas.
    root.current?.focus({ preventScroll: true });
  };
  const selectAll = () => setPicked(docRef.current.layers.filter((l) => !l.locked && !l.hidden).map((l) => l.id));
  /** In or out of what's picked (a group as one): Shift-click in the layer list. */
  const togglePick = (id: string) => {
    const its = groupOf(docRef.current, id);
    setPicked((p) => (its.every((x) => p.includes(x)) ? p.filter((x) => !its.includes(x)) : [...p, ...its.filter((x) => !p.includes(x))]));
  };

  // ---- Copy, cut and paste ----
  /** This page, as where a copy came from (its own slide, or another). */
  const [self] = useState(() => ({}));
  /** Holds what's picked; the words for the computer's clipboard, or null when nothing is picked. */
  function copyPicked(cut: boolean): string | null {
    const clip = copyLayers(docRef.current, picked, self);
    if (!clip) return null;
    if (cut) removePicked();
    return clip.words;
  }
  function pasteHeld() {
    const clip = heldClip();
    if (!clip) return;
    const got = pasteLayers(docRef.current, clip, self);
    if (!got) return setError("This slide is full. Take something off it first.");
    commit(got.doc);
    setPicked(got.ids);
    setTool("select");
    root.current?.focus({ preventScroll: true });
  }
  /** What the computer's clipboard has: what was copied here, else its words, else its picture. */
  function paste(text: string, picture?: File) {
    if (isHeld(text)) return pasteHeld();
    if (text.trim()) add(newText({ text: text.replace(/\r\n?/g, "\n").trim().slice(0, 2000), color: inkOn(docRef.current), fit: true }));
    else if (picture && !busy) void uploadPicture(picture, "layer");
    root.current?.focus({ preventScroll: true });
  }
  /** Paste from the menu, where there's no key press to bring the clipboard: the browser may ask first. */
  async function pasteFromMenu() {
    try {
      for (const item of await navigator.clipboard.read()) {
        const words = item.types.includes("text/plain") ? await (await item.getType("text/plain")).text() : "";
        const type = item.types.find((t) => t.startsWith("image/"));
        if (words.trim() || type) return paste(words, !words.trim() && type ? new File([await item.getType(type)], "Pasted picture", { type }) : undefined);
      }
    } catch {
      // Not allowed (or not in this browser): what was copied here still pastes.
      if (!heldClip()) return setError("The browser didn't allow it. Press Ctrl+V to paste.");
    }
    pasteHeld();
  }
  const clip = useRef({ copyPicked, paste });
  useEffect(() => {
    clip.current = { copyPicked, paste };
  });
  const active = useConsoleActive();
  // The browser's own copy, cut and paste: the canvas's while nothing else has them (words being
  // typed, words selected, a dialog). Paste works on a slide just opened, before it's touched.
  useEffect(() => {
    if (!active) return;
    const theirs = () => {
      const el = document.activeElement;
      return !!el?.closest("input, textarea, select, [contenteditable], [role=dialog], dialog") || !root.current;
    };
    const copy = (e: ClipboardEvent) => {
      if (theirs() || !root.current?.contains(document.activeElement) || !(window.getSelection()?.isCollapsed ?? true)) return;
      const words = clip.current.copyPicked(e.type === "cut");
      if (words === null) return;
      e.preventDefault();
      e.clipboardData?.setData("text/plain", words);
    };
    const pasted = (e: ClipboardEvent) => {
      if (theirs() || !e.clipboardData) return;
      e.preventDefault();
      clip.current.paste(e.clipboardData.getData("text/plain"), [...e.clipboardData.files].find((f) => f.type.startsWith("image/")));
    };
    document.addEventListener("copy", copy);
    document.addEventListener("cut", copy);
    document.addEventListener("paste", pasted);
    return () => {
      document.removeEventListener("copy", copy);
      document.removeEventListener("cut", copy);
      document.removeEventListener("paste", pasted);
    };
  }, [active]);

  function onKeyDown(e: React.KeyboardEvent) {
    // Nothing here reaches the console behind (its keys put things on screen).
    e.stopPropagation();
    const t = e.target as HTMLElement;
    const inField = !!t.closest("input, textarea, select, [contenteditable]");
    const mod = e.ctrlKey || e.metaKey;
    // Space held, zoomed in: pan while it's down.
    if (e.key === " " && !inField && !t.closest("button")) {
      e.preventDefault();
      if (zoomNow.current > 1 && !spaceHeld) setSpaceHeld(true);
      return;
    }
    // H: the hand; V: the arrow (as in design tools).
    if (!inField && !mod && zoomNow.current > 1 && (e.key === "h" || e.key === "v")) {
      setTool(e.key === "h" ? "pan" : "select");
      return;
    }
    // Zoom: Ctrl or Cmd with + and - (closer, further), 0 (fit).
    if (mod && (e.key === "=" || e.key === "+" || e.key === "-" || e.key === "0")) {
      e.preventDefault();
      if (e.key === "0") zoomTo(1);
      else zoomStep(e.key === "-" ? -1 : 1);
      return;
    }
    if (mod && e.key.toLowerCase() === "z" && !inField) {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if (mod && e.key.toLowerCase() === "y" && !inField) {
      e.preventDefault();
      redo();
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      // The list of keys, then the settings drawer (narrow screens), close first.
      if (keys) closeKeys();
      else if (drawer) setDrawer(false);
      else if (typing) setTyping(null);
      else if (picked.length) setPicked([]);
      return;
    }
    if (inField) return;
    if (e.key === "?") {
      e.preventDefault();
      if (keys) closeKeys();
      else setKeys(true);
      return;
    }
    if (keys) return;
    // Shift 1: the whole slide. Shift 2: what's picked.
    if (e.shiftKey && !mod && !e.altKey && (e.code === "Digit1" || e.code === "Digit2")) {
      e.preventDefault();
      if (e.code === "Digit1") zoomTo(1);
      else zoomToPicked();
      return;
    }
    // One letter adds something, as its button does.
    const adds: Record<string, () => void> = {
      t: addText,
      i: () => pictureInput.current?.click(),
      c: addCountdown,
      r: () => add(newShape("rect")),
      o: () => add(newShape("ellipse")),
      g: () => add(newChart({ color: inkOn(docRef.current) })),
      q: () => setAskQr(true),
    };
    const letter = e.key.toLowerCase();
    if (!mod && !e.altKey && !e.shiftKey && !e.repeat && Object.hasOwn(adds, letter)) {
      e.preventDefault();
      adds[letter]();
      return;
    }
    // Ctrl A: everything on the page that can be picked.
    if (mod && e.key.toLowerCase() === "a") {
      e.preventDefault();
      selectAll();
      return;
    }
    // Ctrl G groups what's picked; Ctrl Shift G ungroups it.
    if (mod && e.key.toLowerCase() === "g" && picked.length > 1) {
      e.preventDefault();
      groupPicked(!e.shiftKey);
      return;
    }
    if (picked.length > 1) {
      if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        duplicatePicked();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        removePicked();
      } else {
        const step = e.shiftKey ? 10 : 1;
        const nudge: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
        if (nudge[e.key]) {
          e.preventDefault();
          commit(moveLayers(docRef.current, picked, ...nudge[e.key]), "nudge");
        }
      }
      return;
    }
    if (!layer) return;
    if (mod && e.key.toLowerCase() === "d") {
      e.preventDefault();
      const d = duplicateLayer(doc, layer.id);
      commit(d.doc);
      if (d.id) setSelected(d.id);
      return;
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      commit(removeLayer(doc, layer.id));
      setSelected(null);
      return;
    }
    const step = e.shiftKey ? 10 : 1;
    const nudge: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (nudge[e.key]) {
      e.preventDefault();
      change(layer.id, { x: layer.x + nudge[e.key][0], y: layer.y + nudge[e.key][1] }, "nudge");
    }
  }

  // ── Saving itself ──
  // What's saved (the slide as it is in the database), and saves one at a time, in order.
  const saved = useRef({ doc: initial, title: initialTitle });
  const queue = useRef<Promise<void>>(Promise.resolve());
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  /** Saves what's on the page now, if it changed: after whatever save is already going. */
  const flush = useCallback(() => {
    queue.current = queue.current.then(async () => {
      const doc = docRef.current;
      const name = titleRef.current;
      if (doc === saved.current.doc && name === saved.current.title) return;
      // A new page saves once there's something on it (a blank one is never kept).
      if (saved.current.doc === initial && !initialTitle && !name.trim() && !hasContent(doc)) return;
      setStatus("saving");
      const got = await saveRef.current(doc, name.trim());
      if ("error" in got) {
        setStatus("failed");
        setError(got.error);
        return;
      }
      setError(null);
      saved.current = { doc, title: name.trim() ? name : got.title };
      // A new page's name, given it as it was first saved.
      if (!name.trim() && titleRef.current === name) rename(got.title);
      setStatus("saved");
    });
    return queue.current;
  }, [initial, initialTitle]);
  // A moment after each change.
  useEffect(() => {
    const t = setTimeout(() => void flush(), AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [doc, title, flush]);
  // Closing (another slide picked, the console left): saved now, then the
  // pictures it no longer shows go from storage (never before: Undo can
  // bring one back while it's open).
  const discardRef = useRef(discard);
  useEffect(() => {
    discardRef.current = discard;
  });
  useEffect(
    () => () => {
      void flush().then(() => {
        const gone = unused(saved.current.doc, canvasFileIds(initial));
        if (gone.length) discardRef.current?.(gone);
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as the editor closes
    [],
  );
  // Leaving the page with a change not yet saved: one last try.
  useEffect(() => {
    const leave = () => void flush();
    window.addEventListener("pagehide", leave);
    return () => window.removeEventListener("pagehide", leave);
  }, [flush]);

  /** A countdown: with its words above it on a page with no words yet, else on its own. */
  const addCountdown = () => {
    if (docRef.current.layers.some((l) => l.type === "text" || l.type === "countdown")) return add(newCountdown({ y: 350, h: 380, color: inkOn(docRef.current) }));
    add(...countdownWithWords(inkOn(docRef.current)));
  };

  /** Words to start from: the title-and-text pair on a page with none yet, else a line of text. */
  const addText = () => {
    if (docRef.current.layers.some((l) => l.type === "text")) return add(newText({ color: inkOn(docRef.current) }));
    add(...titleAndText(inkOn(docRef.current)));
  };

  // What the toolbar and panel call, kept current (they read it when used, so they needn't draw again for it).
  const act = useRef<EditorActions | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- every render on purpose: it only stores the latest functions, calls nothing
  useLayoutEffect(() => {
    act.current = {
      addText,
      pickPicture: () => pictureInput.current?.click(),
      pickBackground: () => backgroundInput.current?.click(),
      addCountdown,
      addShape: (kind) => add(newShape(kind)),
      addChart: () => add(newChart({ color: inkOn(docRef.current) })),
      addQr: () => setAskQr(true),
      pickLogo: (id) => {
        logoFor.current = id;
        logoInput.current?.click();
      },
      undo,
      redo,
      setTool,
      zoomStep,
      zoomTo,
      zoomToPicked,
      setSelected,
      togglePick,
      alignPicked,
      distributePicked,
      groupPicked,
      duplicatePicked,
      removePicked,
      setTyping,
      selectAll,
      pickUnder,
      copyPicked,
      pasteFromMenu,
      openMenu,
      change,
      commit,
      editWords,
      playClicks,
      replay: () => setReplay((n) => n + 1),
      doc: () => docRef.current,
    };
  });

  /** Speaker notes typed: kept with the page (a stable function, so the notes box isn't drawn again for nothing). */
  const onNotes = useCallback((notes: string) => {
    const next: CanvasDoc = { ...docRef.current, notes };
    if (!notes) delete next.notes;
    act.current?.commit(next, "notes");
  }, []);
  const closeMenu = useCallback(() => {
    setMenu(null);
    root.current?.focus({ preventScroll: true });
  }, []);
  // While words are being typed, the page draws them in the box being typed in, not under it.
  const shown = typing ? { ...doc, layers: doc.layers.map((l) => (l.id === typing ? { ...l, hidden: true } : l)) } : doc;
  const typing_ = typing ? doc.layers.find((l) => l.id === typing) : undefined;
  const typed = typing_?.type === "text" ? typing_ : undefined;
  /** An imported element's words being edited in place (its own fonts and look). */
  const typedHtml = typing_?.type === "html" ? typing_ : undefined;

  /** What the bar by the selection is for. */
  const barFor = doc.layers.filter((l) => picked.includes(l.id) && !l.hidden);

  return (
    <div
      ref={root}
      role="region"
      aria-label="Design slide"
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onKeyUp={(e) => e.key === " " && setSpaceHeld(false)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setSpaceHeld(false)}
      className="flex min-h-0 flex-1 flex-col outline-none"
    >
      <div className="relative flex min-h-0 flex-1 gap-4">
        {/* The canvas: the tools float at its top, the page in the middle, its notes at the bottom. */}
        <div
          className={`canvas-dots @container relative flex min-w-0 flex-1 flex-col gap-2 overflow-hidden rounded-2xl p-3 ring-1 ring-line ${grabbing ? "cursor-grabbing" : panMode ? "cursor-grab" : ""}`}
          onPointerDownCapture={onStagePointerDownCapture}
          onPointerMove={onStagePointerMove}
          onPointerUp={onStagePointerUp}
          onPointerCancel={onStagePointerUp}
        >
      <EditorTools act={act} uploading={busy === "uploading"} canUndo={past.length > 0} canRedo={future.length > 0} panMode={panMode} closer={zoom > 1} status={status} drawer={drawer} onDrawer={setDrawer} />
        <input ref={pictureInput} type="file" accept="image/*" hidden onChange={(e) => void uploadPicture(e.target.files?.[0], "layer").finally(() => (e.target.value = ""))} />
        <input ref={logoInput} type="file" accept="image/*" hidden onChange={(e) => void uploadPicture(e.target.files?.[0], { logo: logoFor.current }).finally(() => (e.target.value = ""))} />
        <input ref={backgroundInput} type="file" accept="image/*" hidden onChange={(e) => void uploadPicture(e.target.files?.[0], "background").finally(() => (e.target.value = ""))} />
        <div
          ref={stage}
          className="relative min-h-0 flex-1"
          onPointerDown={(e) => (e.target === e.currentTarget || e.target === fitBox.current) && (setSelected(null), setTyping(null))}
        >
          <div ref={fitBox} className="absolute inset-4" />
          {/* As large as the zoom makes it, in the middle of its space and moved by the pan; past the space it reaches under the tools. */}
          <div
            className="absolute touch-none select-none"
            style={{ width: `calc((100% - 2rem) * ${zoom})`, height: `calc((100% - 2rem) * ${zoom})`, left: "50%", top: "50%", transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px))` }}
            onPointerDown={onPagePointerDown}
            onContextMenu={(e) => {
              const id = (e.target as HTMLElement).closest<HTMLElement>("[data-layer]")?.dataset.layer;
              const l = doc.layers.find((x) => x.id === id && !x.locked);
              openMenu(e, l?.id);
            }}
            onDoubleClick={(e) => {
            const id = (e.target as HTMLElement).closest<HTMLElement>("[data-layer]")?.dataset.layer;
            const l = doc.layers.find((x) => x.id === id);
            if (l?.type === "text" && !l.locked) void editWords(l);
            // An imported element's words: edited where they are, in their own fonts.
            else if (l?.type === "html" && l.words && !l.locked) {
              setSelected(l.id);
              setTyping(l.id);
            }
          }}>
            <div
              key={replay}
              className="absolute inset-0"
              style={replay && (doc.transition ?? DEFAULT_TRANSITION).effect !== "none" ? { animation: `canvas-in-${(doc.transition ?? DEFAULT_TRANSITION).effect} ${SPEEDS[(doc.transition ?? DEFAULT_TRANSITION).speed]}ms ease-out both` } : undefined}
            >
            <CanvasView doc={shown} pageRef={page} letterbox={false} pageClassName="rounded-[8px] shadow-card ring-1 ring-line" step={playing ?? undefined} entering={playing}>
              {/* An empty page: what to put on it */}
              {/* A picture on its way: how far its upload has got */}
              {busy === "uploading" && (
                <div className="absolute inset-0 z-10 grid place-items-center rounded-[inherit] bg-black/45 backdrop-blur-[2px]">
                  <div className="w-56 rounded-xl bg-bg p-4 text-center shadow-pop">
                    <p className="text-sm font-bold">Uploading picture… {Math.round(progress * 100)}%</p>
                    <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-surface-2">
                      <div className="h-full rounded-full bg-accent-fill transition-[width] duration-200" style={{ width: `${Math.max(4, Math.round(progress * 100))}%` }} />
                    </div>
                  </div>
                </div>
              )}
              {doc.layers.length === 0 && !doc.background.image && busy !== "uploading" && (
                <div className="@container absolute inset-0 grid place-items-center" data-light={lightPage(doc.background) || undefined}>
                  <div className="flex flex-wrap justify-center gap-1.5 p-1 @md:gap-3 @md:p-4">
                    <EmptyAction label="Add text" onClick={addText}>
                      <Type size={22} />
                    </EmptyAction>
                    <EmptyAction label="Image" onClick={() => pictureInput.current?.click()}>
                      <ImagePlus size={22} />
                    </EmptyAction>
                    {onVideo && (
                      <EmptyAction label="Video" onClick={onVideo}>
                        <Film size={22} />
                      </EmptyAction>
                    )}
                    <EmptyAction label="Countdown" onClick={addCountdown}>
                      <TimerIcon size={22} />
                    </EmptyAction>
                    <EmptyAction label="Chart" onClick={() => add(newChart({ color: inkOn(docRef.current) }))}>
                      <ChartColumnBig size={22} />
                    </EmptyAction>
                  </div>
                </div>
              )}
              {/* Snapping guides */}
              {guides.v.map((x) => (
                <div key={`v${x}`} className="pointer-events-none absolute inset-y-0 w-px bg-[#ff2d87]" style={{ left: `${(x / CANVAS_W) * 100}%` }} />
              ))}
              {guides.h.map((y) => (
                <div key={`h${y}`} className="pointer-events-none absolute inset-x-0 h-px bg-[#ff2d87]" style={{ top: `${(y / CANVAS_H) * 100}%` }} />
              ))}
              {doing && <DragReadout doing={doing} layers={doc.layers.filter((l) => picked.includes(l.id))} others={doc.layers.filter((l) => !picked.includes(l.id) && !l.hidden).map(drawnBox)} />}
              {/* Typing: the words in their own box, in their own look */}
              {typed && (
                <TypingBox
                  layer={typed}
                  // Styled words move with the words as they're typed.
                  onChange={(text) => change(typed.id, { text, marks: rebaseMarks(typed.text, text, typed.marks) }, "text")}
                  onStyle={(start, end, style) => change(typed.id, { marks: markWords(typed.text, typed.marks, start, end, style) })}
                  onDone={() => setTyping(null)}
                />
              )}
              {typedHtml && <HtmlTypingBox layer={typedHtml} onDone={(html) => (html !== typedHtml.html && change(typedHtml.id, { html, picture: undefined }), setTyping(null))} />}
              {/* Several picked: each outlined, and the box round them all. */}
              {picked.length > 1 && !typing && (
                <>
                  {doc.layers
                    .filter((l) => picked.includes(l.id) && !l.hidden)
                    .map((l) => (
                      <div key={l.id} className="pointer-events-none absolute" style={layerStyle({ ...l, opacity: 1 })}>
                        <div className="absolute inset-0 outline-1 outline-[#2f7cf6]" />
                      </div>
                    ))}
                  {(() => {
                    const b = boundsOf(doc.layers.filter((l) => picked.includes(l.id)));
                    return (
                      <div
                        className="pointer-events-none absolute outline-2 outline-[#2f7cf6] outline-dashed"
                        style={{ left: `${(b.x / CANVAS_W) * 100}%`, top: `${(b.y / CANVAS_H) * 100}%`, width: `${(b.w / CANVAS_W) * 100}%`, height: `${(b.h / CANVAS_H) * 100}%` }}
                      />
                    );
                  })()}
                </>
              )}
              {marquee && (
                <div
                  className="pointer-events-none absolute rounded-[2px] bg-[#2f7cf6]/10 ring-1 ring-[#2f7cf6]"
                  style={{ left: `${(marquee.x / CANVAS_W) * 100}%`, top: `${(marquee.y / CANVAS_H) * 100}%`, width: `${(marquee.w / CANVAS_W) * 100}%`, height: `${(marquee.h / CANVAS_H) * 100}%` }}
                />
              )}
              {/* The selection, its handles, and the rotate handle above */}
              {layer && !layer.hidden && !typing && (
                <div className="pointer-events-none absolute" style={layerStyle({ ...layer, opacity: 1 })}>
                  <div className="absolute inset-0 outline-2 outline-[#2f7cf6]" />
                  {!layer.locked && (
                    <>
                      {/* A QR code stays square: sized by its corners. */}
                      {HANDLES.filter((h) => layer.type !== "qr" || h.length === 2).map((h) => (
                        <span
                          key={h}
                          data-handle={h}
                          className="pointer-events-auto absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#2f7cf6] bg-white"
                          style={{
                            left: h.includes("w") ? "0%" : h.includes("e") ? "100%" : "50%",
                            top: h.includes("n") ? "0%" : h.includes("s") ? "100%" : "50%",
                            cursor: `${h}-resize`,
                          }}
                        />
                      ))}
                      <span className="absolute left-1/2 h-6 w-px -translate-x-1/2 bg-[#2f7cf6]" style={{ top: "-24px" }} />
                      <span data-handle="rotate" title="Rotate (Shift: 15° steps)" className="pointer-events-auto absolute left-1/2 h-3.5 w-3.5 -translate-x-1/2 cursor-grab rounded-full border-2 border-[#2f7cf6] bg-white" style={{ top: "-32px" }} />
                    </>
                  )}
                </div>
              )}
            </CanvasView>
            </div>
          </div>
        </div>

        {/* The slide's own actions, centred right under it; the zoom in the corner beside them (under them when there's no room). */}
        <div className="pointer-events-none relative z-10 flex shrink-0 flex-wrap items-center justify-center gap-2 @2xl:grid @2xl:grid-cols-[1fr_auto_1fr] [&>*]:pointer-events-auto">
          <div data-overlay className="cursor-auto empty:hidden @2xl:col-start-2">{footer}</div>
          <div className="@2xl:col-start-3 @2xl:justify-self-end">
            <CornerTools act={act} zoom={zoom} picked={picked.length > 0} onKeys={() => setKeys(true)} />
          </div>
        </div>
      <div data-overlay className="relative z-10 cursor-auto">
      {/* Speaker notes: for whoever presents it, here in the console, never on a screen. */}
      <SpeakerNotes
        slide={slideNumber}
        value={doc.notes ?? ""}
        onChange={onNotes}
      />
      </div>
          {/* By what's selected: its most used settings. Away while it's dragged, typed in, or the page is moved about. */}
          {barFor.length > 0 && !doing && !typing && !marquee && !grabbing && playing === null && <SelectionBar layers={barFor} act={act} page={page} stage={stage} />}
          {keys && <KeysCard onClose={closeKeys} />}
        </div>

        <SidePanel doc={doc} picked={picked} panel={panel} setPanel={setPanel} act={act} drawer={drawer} onClose={closeDrawer} />
      </div>

      {askQr && (
        <QrDialog
          onAdd={(url) => {
            closeQr();
            add(newQr(url));
          }}
          onClose={closeQr}
        />
      )}

      {error && <ErrorToast message={error} onClose={() => setError(null)} />}

      {menu && <EditorMenu key={`${menu.x},${menu.y}`} menu={menu} doc={doc} picked={picked} act={act} onClose={closeMenu} />}
    </div>
  );
}
export type Act = React.RefObject<EditorActions | null>;

function EmptyAction({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      // Dark on a light page, light on a dark one (the page's colour decides: data-light above). Fixed colours: the
      // console's own ink is light (it's dark), and the page here is the slide, not the console.
      className="flex h-14 w-[68px] flex-col items-center justify-center gap-1 rounded-lg bg-white/10 text-[11px] font-bold @md:h-24 @md:w-28 @md:gap-2 @md:rounded-xl @md:text-sm text-white ring-1 ring-white/15 backdrop-blur-sm transition hover:bg-white/20 active:scale-[0.97] in-data-light:bg-black/[0.04] in-data-light:text-neutral-900 in-data-light:ring-black/10 in-data-light:hover:bg-black/[0.08]"
    >
      {children}
      {label}
    </button>
  );
}
const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

