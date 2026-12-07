"use client";

import {
  AlignCenter,
  AlignHorizontalJustifyCenter,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  CaseUpper,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  Check,
  ChevronDown,
  Group as GroupIcon,
  PanelRight,
  Layers2,
  Ungroup,
  Hand,
  MousePointer2,
  Circle,
  Copy,
  Eye,
  EyeOff,
  Film,
  ImagePlus,
  Italic,
  Lock,
  Maximize2,
  Play,
  Redo2,
  Square,
  TimerIcon,
  ChartColumnBig,
  Plus,
  Trash2,
  Type,
  Undo2,
  Unlock,
  X,
  Shapes,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { memo, useCallback, useDeferredValue, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { fingerprint, storeVideo, useHasVideo } from "@/lib/slides/device-video";
import { CanvasView, HtmlBody, layerStyle, StyledWords } from "@/components/canvas-view";
import { SpeakerNotes } from "./speaker-notes";
import { CHART_KINDS, CHART_PALETTE, MAX_POINTS, type ChartKind, type ChartPoint } from "@/lib/slides/chart";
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
  arrange,
  hasContent,
  titleAndText,
  DEFAULT_TRANSITION,
  SPEEDS,
  TRANSITIONS,
  type TransitionEffect,
  type TransitionSpeed,
  newCountdown,
  countdownWithWords,
  CANVAS_FONTS,
  canvasFileIds,
  CANVAS_H,
  CANVAS_W,
  duplicateLayer,
  newImage,
  newShape,
  newChart,
  type ChartLayer,
  BUILD_EFFECTS,
  BUILD_FROM,
  MAX_STEPS,
  pageSteps,
  paragraphsOf,
  type BuildEffect,
  type BuildFrom,
  newText,
  removeLayer,
  snapMove,
  updateLayer,
  htmlWords,
  markWords,
  rebaseMarks,
  scaleFontSizes,
  styledRuns,
  type MarkStyle,
  type HtmlLayer,
  WEIGHTS,
  type Arrange,
  type CanvasDoc,
  type Fit,
  type CanvasFont,
  type Layer,
  type VideoLayer,
  type TextLayer,
  type Weight,
} from "@/lib/slides/canvas";

// The canvas slide editor: the page in the middle, drawn exactly as the
// screens draw it (components/canvas-view.tsx); the layers on the left, top
// first; the selected layer's settings (or the page's) on the right.
//
// On the page: click to select; drag to move (snapping to the page's edges
// and centre, and to the other layers' edges and centres; Alt to place
// freely); the handles resize (Shift keeps the shape; a picture's corners
// always do) and the one above rotates (Shift in 15° steps); double-click
// words to change them. Keys: arrows nudge (Shift: 10), Delete removes,
// Ctrl/⌘+D duplicates, Ctrl/⌘+Z undoes, Ctrl/⌘+Shift+Z or Ctrl+Y redoes,
// Esc lets go. While the editor has focus its keys are its own: none reach
// the console (where an arrow steps the slides on screen).
//
// It sits in the Slides console's main panel and saves itself: a moment
// after each change, and once more as it closes (another slide picked, the
// console left). A new page is saved the first time it has something on it,
// named "Untitled 01" (and so on) until it's given a name.

type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
const HANDLES: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
const MIN = 20;
/** Changes to the same setting this close together are one undo step (typing a number, dragging a slider). */
const COALESCE_MS = 700;

type Drag =
  | { kind: "move"; ids: string[]; starts: Layer[]; x0: number; y0: number; before: CanvasDoc; /** Past the few pixels a click wobbles. */ moved?: boolean }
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
    const kept = new Set(canvasFileIds(keep));
    return [...new Set([...also, ...uploaded.current])].filter((f) => !kept.has(f));
  };

  // Right-click on a layer: its own menu (arrange, duplicate, delete), not the browser's.
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  const [panel, setPanel] = useState<"settings" | "layers">("settings");
  /** Narrow screens (below 1280 px): the settings panel is a drawer over the canvas, open or not. */
  const [drawer, setDrawer] = useState(false);
  const closeDrawer = useCallback(() => setDrawer(false), []);
  function openMenu(e: React.MouseEvent, id: string | undefined) {
    e.preventDefault();
    const l = doc.layers.find((x) => x.id === id);
    if (!l) return setMenu(null);
    if (!picked.includes(l.id)) setSelected(l.id);
    setTyping(null);
    setMenu({ x: e.clientX, y: e.clientY, id: l.id });
  }

  // ── The page: select, move, resize, rotate ──
  const toPage = useCallback(() => {
    const r = page.current!.getBoundingClientRect();
    return { r, scale: r.width / CANVAS_W };
  }, []);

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
    const hit = doc.layers.find((l) => l.id === id && !l.locked);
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
    drag.current = { kind: "move", ids, starts: doc.layers.filter((l) => ids.includes(l.id)), x0: e.clientX, y0: e.clientY, before: doc };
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
          const s = snapMove({ x, y, w: b.w, h: b.h }, cur.layers.filter((l) => !d.ids.includes(l.id) && !l.hidden));
          x = s.x;
          y = s.y;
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
        if (corner && (e.shiftKey || s.type === "image")) {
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
    const up = () => {
      const d = drag.current;
      if (!d) return;
      drag.current = null;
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
  }, [toPage, put]);

  // ── Adding ──
  const pictureInput = useRef<HTMLInputElement>(null);
  const backgroundInput = useRef<HTMLInputElement>(null);

  function add(l: Layer) {
    commit(addLayer(docRef.current, l));
    setSelected(l.id);
  }

  async function uploadPicture(file: File | undefined, to: "layer" | "background") {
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
  };
  /** In or out of what's picked (a group as one): Shift-click in the layer list. */
  const togglePick = (id: string) => {
    const its = groupOf(docRef.current, id);
    setPicked((p) => (its.every((x) => p.includes(x)) ? p.filter((x) => !its.includes(x)) : [...p, ...its.filter((x) => !p.includes(x))]));
  };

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
      // The settings drawer (narrow screens) closes first.
      if (drawer) setDrawer(false);
      else if (typing) setTyping(null);
      else if (picked.length) setPicked([]);
      return;
    }
    if (inField) return;
    // Ctrl A: everything on the page that can be picked.
    if (mod && e.key.toLowerCase() === "a") {
      e.preventDefault();
      setPicked(doc.layers.filter((l) => !l.locked && !l.hidden).map((l) => l.id));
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
    if (docRef.current.layers.some((l) => l.type === "text" || l.type === "countdown")) return add(newCountdown({ y: 350, h: 380 }));
    const [words, timer] = countdownWithWords();
    commit(addLayer(addLayer(docRef.current, words), timer));
    setSelected(timer.id);
  };

  /** Words to start from: the title-and-text pair on a page with none yet, else a line of text. */
  const addText = () => {
    if (docRef.current.layers.some((l) => l.type === "text")) return add(newText());
    const [heading, words] = titleAndText();
    commit(addLayer(addLayer(docRef.current, heading), words));
    setSelected(words.id);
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
      addChart: () => add(newChart()),
      undo,
      redo,
      setTool,
      zoomStep,
      zoomTo,
      setSelected,
      togglePick,
      alignPicked,
      distributePicked,
      groupPicked,
      duplicatePicked,
      removePicked,
      setTyping,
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
  // While words are being typed, the page draws them in the box being typed in, not under it.
  const shown = typing ? { ...doc, layers: doc.layers.map((l) => (l.id === typing ? { ...l, hidden: true } : l)) } : doc;
  const typing_ = typing ? doc.layers.find((l) => l.id === typing) : undefined;
  const typed = typing_?.type === "text" ? typing_ : undefined;
  /** An imported element's words being edited in place (its own fonts and look). */
  const typedHtml = typing_?.type === "html" ? typing_ : undefined;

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
          className={`canvas-dots relative flex min-w-0 flex-1 flex-col gap-2 overflow-hidden rounded-2xl p-3 ring-1 ring-line ${grabbing ? "cursor-grabbing" : panMode ? "cursor-grab" : ""}`}
          onPointerDownCapture={onStagePointerDownCapture}
          onPointerMove={onStagePointerMove}
          onPointerUp={onStagePointerUp}
          onPointerCancel={onStagePointerUp}
        >
      <EditorTools act={act} uploading={busy === "uploading"} canUndo={past.length > 0} canRedo={future.length > 0} panMode={panMode} zoom={zoom} status={status} drawer={drawer} onDrawer={setDrawer} />
        <input ref={pictureInput} type="file" accept="image/*" hidden onChange={(e) => void uploadPicture(e.target.files?.[0], "layer").finally(() => (e.target.value = ""))} />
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
                <div className="absolute inset-0 grid place-items-center" data-light={isLight(doc.background.color) || undefined}>
                  <div className="flex flex-wrap justify-center gap-3 p-4">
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
                    <EmptyAction label="Chart" onClick={() => add(newChart())}>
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
                      {HANDLES.map((h) => (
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

        {/* The slide's own actions, centred right under it */}
        {footer && (
          <div data-overlay className="pointer-events-none relative z-10 flex shrink-0 cursor-auto justify-center [&>*]:pointer-events-auto">
            {footer}
          </div>
        )}
      <div data-overlay className="relative z-10 cursor-auto">
      {/* Speaker notes: for whoever presents it, here in the console, never on a screen. */}
      <SpeakerNotes
        slide={slideNumber}
        value={doc.notes ?? ""}
        onChange={onNotes}
      />
      </div>
        </div>

        <SidePanel doc={doc} picked={picked} panel={panel} setPanel={setPanel} act={act} drawer={drawer} onClose={closeDrawer} />
      </div>


      {error && <ErrorToast message={error} onClose={() => setError(null)} />}

      {menu && (
        <LayerMenu
          x={menu.x}
          y={menu.y}
          onClose={() => {
            setMenu(null);
            root.current?.focus();
          }}
          onArrange={(how) => commit(arrange(docRef.current, menu.id, how))}
          onDuplicate={() => {
            if (picked.length > 1) return duplicatePicked();
            const d = duplicateLayer(docRef.current, menu.id);
            commit(d.doc);
            if (d.id) setSelected(d.id);
          }}
          onDelete={() => {
            if (picked.length > 1) return removePicked();
            commit(removeLayer(docRef.current, menu.id));
            setSelected(null);
          }}
        />
      )}
    </div>
  );
}

/**
 * What the toolbar and panel do, read when they're used: the parts of the
 * editor drawn apart (memo) take this one, never-changing reference, so they
 * draw again only when what they show changes, not on every change to the page.
 */
interface EditorActions {
  addText: () => void;
  pickPicture: () => void;
  pickBackground: () => void;
  addCountdown: () => void;
  addShape: (kind: "rect" | "ellipse") => void;
  addChart: () => void;
  undo: () => void;
  redo: () => void;
  setTool: (t: "select" | "pan") => void;
  zoomStep: (dir: 1 | -1) => void;
  zoomTo: (z: number) => void;
  setSelected: (id: string | null) => void;
  togglePick: (id: string) => void;
  alignPicked: (how: Align) => void;
  distributePicked: (axis: "x" | "y") => void;
  groupPicked: (on: boolean) => void;
  duplicatePicked: () => void;
  removePicked: () => void;
  setTyping: (id: string | null) => void;
  openMenu: (e: React.MouseEvent, id: string | undefined) => void;
  change: (id: string, c: Partial<Layer>, key?: string) => void;
  commit: (next: CanvasDoc, key?: string) => void;
  editWords: (l: TextLayer, type?: boolean) => Promise<boolean>;
  playClicks: () => void;
  replay: () => void;
  doc: () => CanvasDoc;
}
type Act = React.RefObject<EditorActions | null>;

/** The tools over the canvas. */
const EditorTools = memo(function EditorTools({
  act,
  uploading,
  canUndo,
  canRedo,
  panMode,
  zoom,
  status,
  drawer,
  onDrawer,
}: {
  act: Act;
  uploading: boolean;
  canUndo: boolean;
  canRedo: boolean;
  panMode: boolean;
  zoom: number;
  status: "saved" | "saving" | "failed" | null;
  /** Narrow screens: the settings drawer, open or not, and opening or closing it. */
  drawer: boolean;
  onDrawer: (open: boolean) => void;
}) {
  return (
    <div data-overlay className="relative z-10 mx-auto flex max-w-full shrink-0 cursor-auto flex-wrap items-center justify-center gap-1 rounded-2xl bg-surface px-2 py-1.5 shadow-[var(--shadow-overlay)]">
      <Tool label="Text" onClick={() => act.current?.addText()}>
        <Type size={16} /> <span className="max-xl:hidden">Text</span>
      </Tool>
      <Tool label="Picture" onClick={() => act.current?.pickPicture()} disabled={uploading}>
        <ImagePlus size={16} /> <span className={uploading ? "" : "max-xl:hidden"}>{uploading ? "Uploading…" : "Picture"}</span>
      </Tool>
      <Tool label="Countdown" onClick={() => act.current?.addCountdown()}>
        <TimerIcon size={16} />
      </Tool>
      <Tool label="Rectangle" onClick={() => act.current?.addShape("rect")}>
        <Square size={16} />
      </Tool>
      <Tool label="Circle" onClick={() => act.current?.addShape("ellipse")}>
        <Circle size={16} />
      </Tool>
      <Tool label="Chart" onClick={() => act.current?.addChart()}>
        <ChartColumnBig size={16} />
      </Tool>
      <span className="mx-1 h-6 w-px bg-line" />
      <Tool label="Undo (Ctrl+Z)" onClick={() => act.current?.undo()} disabled={!canUndo}>
        <Undo2 size={16} />
      </Tool>
      <Tool label="Redo (Ctrl+Shift+Z)" onClick={() => act.current?.redo()} disabled={!canRedo}>
        <Redo2 size={16} />
      </Tool>
      <span className="mx-1 h-6 w-px bg-line" />
      {/* The arrow selects and moves things; the hand moves the page about (on as soon as it's zoomed in). */}
      <Tool label="Select (V)" onClick={() => act.current?.setTool("select")} pressed={!panMode} disabled={zoom <= 1}>
        <MousePointer2 size={16} />
      </Tool>
      <Tool label={zoom > 1 ? "Pan: drag to move the page (H, or hold Space)" : "Pan: zoom in first"} onClick={() => act.current?.setTool("pan")} pressed={panMode} disabled={zoom <= 1}>
        <Hand size={16} />
      </Tool>
      <span className="mx-1 h-6 w-px bg-line" />
      <Tool label="Zoom out (Ctrl −)" onClick={() => act.current?.zoomStep(-1)} disabled={zoom <= MIN_ZOOM}>
        <ZoomOut size={16} />
      </Tool>
      <button
        type="button"
        onClick={() => act.current?.zoomTo(1)}
        title="Fit the page (Ctrl 0). Ctrl or Cmd and scroll to zoom where the mouse is."
        className="h-9 min-w-14 rounded-full px-2 text-xs font-semibold tabular-nums transition hover:bg-surface-2"
      >
        {zoom === 1 ? "Fit" : `${Math.round(zoom * 100)}%`}
      </button>
      <Tool label="Zoom in (Ctrl +)" onClick={() => act.current?.zoomStep(1)} disabled={zoom >= MAX_ZOOM}>
        <ZoomIn size={16} />
      </Tool>
      {/* Narrow screens: the settings and layers, in a drawer over the canvas. */}
      <span className="mx-1 h-6 w-px bg-line xl:hidden" />
      <span className="xl:hidden">
        <Tool label={drawer ? "Close settings" : "Settings and layers"} onClick={() => onDrawer(!drawer)} pressed={drawer}>
          <PanelRight size={16} />
        </Tool>
      </span>
      <div className="ml-1 flex min-w-0 items-center gap-2 border-l border-line px-2 text-xs empty:hidden">
        {status === "failed" ? (
          <span className="font-semibold text-negative-ink">Not saved</span>
        ) : status === "saving" ? (
          <span className="text-muted">Saving…</span>
        ) : status === "saved" ? (
          <span className="inline-flex items-center gap-1 text-muted">
            <Check size={13} /> Saved
          </span>
        ) : null}
      </div>
    </div>
  );
});

/** Several layers picked: line them up, space them out, group them, copy or delete them together. */
function SeveralSettings({ doc, picked, act }: { doc: CanvasDoc; picked: string[]; act: Act }) {
  const layers = doc.layers.filter((l) => picked.includes(l.id));
  // All one group: Ungroup; otherwise Group.
  const grouped = !!layers[0]?.group && layers.every((l) => l.group === layers[0].group);
  const aligns: [Align, string, ReactNode][] = [
    ["left", "Align left", <AlignStartVertical key="l" size={16} />],
    ["center", "Align centres", <AlignCenterVertical key="c" size={16} />],
    ["right", "Align right", <AlignEndVertical key="r" size={16} />],
    ["top", "Align top", <AlignStartHorizontal key="t" size={16} />],
    ["middle", "Align middles", <AlignCenterHorizontal key="m" size={16} />],
    ["bottom", "Align bottom", <AlignEndHorizontal key="b" size={16} />],
  ];
  return (
    <div className="divide-y divide-line">
      <div className="flex items-center gap-2 pb-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-surface-2">
          <Layers2 size={15} />
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">
          {picked.length} layers{grouped && <span className="ml-1.5 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-muted">Grouped</span>}
        </span>
        <IconAction label="Duplicate (Ctrl+D)" onClick={() => act.current?.duplicatePicked()}>
          <Copy size={16} />
        </IconAction>
        <IconAction label="Delete (Delete)" onClick={() => act.current?.removePicked()} danger>
          <Trash2 size={16} />
        </IconAction>
      </div>
      <Group title={grouped ? "Align on the page" : "Align"}>
        <div className="grid grid-cols-6 gap-1">
          {aligns.map(([how, label, icon]) => (
            <button key={how} type="button" title={label} aria-label={label} onClick={() => act.current?.alignPicked(how)} className={`${BOX} justify-center px-0 hover:bg-surface-3`}>
              {icon}
            </button>
          ))}
        </div>
      </Group>
      <Group title="Space evenly">
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={picked.length < 3} title={picked.length < 3 ? "Pick three or more" : "Even gaps across"} onClick={() => act.current?.distributePicked("x")} className={`${BOX} justify-center gap-2 text-xs font-semibold hover:bg-surface-3 disabled:opacity-40`}>
            <AlignHorizontalSpaceAround size={15} /> Across
          </button>
          <button type="button" disabled={picked.length < 3} title={picked.length < 3 ? "Pick three or more" : "Even gaps down"} onClick={() => act.current?.distributePicked("y")} className={`${BOX} justify-center gap-2 text-xs font-semibold hover:bg-surface-3 disabled:opacity-40`}>
            <AlignVerticalSpaceAround size={15} /> Down
          </button>
        </div>
      </Group>
      <Group title="Group">
        <button type="button" onClick={() => act.current?.groupPicked(!grouped)} className={`${BOX} w-full justify-center gap-2 text-xs font-semibold hover:bg-surface-3`}>
          {grouped ? <Ungroup size={15} /> : <GroupIcon size={15} />} {grouped ? "Ungroup (Ctrl+Shift+G)" : "Group (Ctrl+G)"}
        </button>
        <p className="mt-2 text-[11px] leading-relaxed text-muted">{grouped ? "A click on any of them picks them all; they move together." : "Grouped layers are picked and moved together."}</p>
      </Group>
      <p className="pt-3.5 text-[11px] leading-relaxed text-muted">Shift-click to add or take one away, or drag a box round them on the page. Arrows nudge them; Esc lets them go.</p>
    </div>
  );
}

/** The settings (the selected layer's, or the page's) or the layers, beside the canvas. */
const SidePanel = memo(function SidePanel({
  doc,
  picked,
  panel,
  setPanel,
  act,
  drawer,
  onClose,
}: {
  doc: CanvasDoc;
  picked: string[];
  panel: "settings" | "layers";
  setPanel: (p: "settings" | "layers") => void;
  act: Act;
  /** Below 1280 px it's a drawer over the canvas: open or not. */
  drawer: boolean;
  onClose: () => void;
}) {
  const selected = picked.length === 1 ? picked[0] : null;
  const layer = doc.layers.find((l) => l.id === selected) ?? null;
  // The settings follow a moment after the page: a click draws the selection at once, its settings next.
  const panelLayer = useDeferredValue(layer);
  const onPlay = useCallback(() => act.current?.playClicks(), [act]);
  return (
    <aside
      // Wide: beside the canvas. Narrow: a drawer over its right side, when opened from the toolbar (Esc closes it).
      className={`w-72 shrink-0 flex-col overflow-hidden card p-3 xl:flex ${drawer ? "drawer-in flex max-xl:absolute max-xl:inset-y-0 max-xl:right-0 max-xl:z-30 max-xl:shadow-[var(--shadow-overlay)]" : "hidden"}`}
      onKeyDown={(e) => {
        if (e.key === "Escape" && drawer) {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="mb-3 flex items-center gap-1.5">
      <div className="flex flex-1 rounded-full bg-surface-2 p-0.5">
        {(["settings", "layers"] as const).map((t) => (
          <button key={t} type="button" onClick={() => setPanel(t)} className={`h-8 flex-1 rounded-full text-xs font-bold ${panel === t ? "bg-bg shadow-card" : "text-muted hover:text-ink"}`}>
            {t === "settings" ? (picked.length > 1 ? `Selected · ${picked.length}` : layer ? "Selected" : "Page") : `Layers${doc.layers.length ? ` · ${doc.layers.length}` : ""}`}
          </button>
        ))}
      </div>
      <button type="button" onClick={onClose} aria-label="Close settings" title="Close (Esc)" className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-ink xl:hidden">
        <X size={15} />
      </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
      {panel === "layers" ? (
        <div className="flex flex-col gap-1">
      {doc.layers.length === 0 && <p className="px-1 text-sm text-faint">Nothing on the page yet.</p>}
      {[...doc.layers].reverse().map((l) => (
        <div
          key={l.id}
          className={`group flex h-9 items-center gap-2 rounded-lg pr-1 pl-2.5 text-sm ${picked.includes(l.id) ? "bg-ink text-bg" : "hover:bg-surface-2"}`}
        >
          <button type="button" title="Shift-click to pick several" onClick={(e) => (e.shiftKey || e.metaKey || e.ctrlKey ? act.current?.togglePick(l.id) : act.current?.setSelected(l.id))} onContextMenu={(e) => act.current?.openMenu(e, l.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
            <LayerIcon layer={l} />
            <span className={`truncate ${l.hidden ? "opacity-50" : ""}`}>{layerName(l)}</span>
            {/* Comes in on a click: which. */}
            {l.build && (
              <span title={`Comes in on click ${l.build.step}`} className="ml-auto grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-accent-fill/15 px-1 text-[10px] font-bold text-accent tabular-nums">
                {l.build.step}
              </span>
            )}
          </button>
          <button type="button" aria-label={l.hidden ? "Show" : "Hide"} title={l.hidden ? "Show" : "Hide"} onClick={() => act.current?.change(l.id, { hidden: !l.hidden })} className="grid h-7 w-7 place-items-center rounded-md opacity-60 hover:opacity-100">
            {l.hidden ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
          <button type="button" aria-label={l.locked ? "Unlock" : "Lock"} title={l.locked ? "Unlock" : "Lock in place"} onClick={() => act.current?.change(l.id, { locked: !l.locked })} className="grid h-7 w-7 place-items-center rounded-md opacity-60 hover:opacity-100">
            {l.locked ? <Lock size={14} /> : <Unlock size={14} />}
          </button>
        </div>
      ))}
        </div>
      ) : picked.length > 1 ? (
        <SeveralSettings doc={doc} picked={picked} act={act} />
      ) : panelLayer ? (
        <LayerSettings
          layer={panelLayer}
          editWords={() => {
            if (panelLayer.type === "text") void act.current?.editWords(panelLayer, false);
            else if (panelLayer.type === "html") {
              act.current?.setSelected(panelLayer.id);
              act.current?.setTyping(panelLayer.id);
            }
          }}
          clicks={pageSteps(doc)}
          onPlay={onPlay}
          change={(c, key) => act.current?.change(panelLayer.id, c, key)}
          arrange={(how: Arrange) => act.current?.commit(arrange(act.current!.doc(), panelLayer.id, how))}
          duplicate={() => {
            const d = duplicateLayer(act.current!.doc(), panelLayer.id);
            act.current?.commit(d.doc);
            if (d.id) act.current?.setSelected(d.id);
          }}
          remove={() => {
            act.current?.commit(removeLayer(act.current!.doc(), panelLayer.id));
            act.current?.setSelected(null);
          }}
        />
      ) : (
        <div className="divide-y divide-line">
          <Group title="Canvas size">
            {/* Every page is 16:9, drawn to fit each screen. */}
            <div className="grid grid-cols-2 gap-2" title="Every page is 1920 × 1080 (16:9), fitted to each screen">
              {[
                ["W", CANVAS_W],
                ["H", CANVAS_H],
              ].map(([k, v]) => (
                <div key={k} className={`${BOX} gap-2 text-[13px]`}>
                  <span className="text-[11px] font-semibold text-faint">{k}</span>
                  <span className="tabular-nums">{v}</span>
                </div>
              ))}
            </div>
          </Group>
          <Group title="Background type">
            <Select
              label="Background type"
              value={doc.background.image ? "picture" : "colour"}
              options={[
                ["colour", "Colour"],
                ["picture", "Picture"],
              ]}
              onChange={(v) => {
                if (v === "picture") act.current?.pickBackground();
                // Off the page; still undoable, and deleted from storage only once it's saved without it.
                else act.current?.commit({ ...doc, background: { color: doc.background.color, dim: doc.background.dim, ...(doc.background.overlay && { overlay: doc.background.overlay }) } });
              }}
            />
            <Field label={doc.background.image ? "Colour around it" : "Colour"} className="mt-3">
              <ColourField value={doc.background.color} onChange={(color) => act.current?.commit({ ...doc, background: { ...doc.background, color } }, "bg-colour")} />
            </Field>
            {doc.background.image && (
              <button type="button" onClick={() => act.current?.pickBackground()} className={`${BOX} mt-2 w-full justify-center text-xs font-semibold hover:bg-surface-3`}>
                Change picture
              </button>
            )}
          </Group>
          {doc.background.image && (
            <>
              <Group title="Image fit">
                <Select label="Image fit" value={doc.background.fit ?? "cover"} options={FIT_OPTIONS} onChange={(fit) => act.current?.commit({ ...doc, background: { ...doc.background, fit } })} />
              </Group>
              <Group title="Effects">
                <Field label="Scale">
                  <RulerSlider value={Math.round((doc.background.scale ?? 1) * 100)} min={10} max={400} step={5} suffix="%" onChange={(v) => act.current?.commit({ ...doc, background: { ...doc.background, scale: v / 100 } }, "bg-scale")} />
                </Field>
                <Field label="Blur" className="mt-3">
                  <RulerSlider value={doc.background.blur ?? 0} min={0} max={60} step={1} suffix="px" onChange={(blur) => act.current?.commit({ ...doc, background: { ...doc.background, blur } }, "bg-blur")} />
                </Field>
              </Group>
              <Group title="Colour overlay">
                <div className={`${BOX} gap-2 pr-0`}>
                  <label className="relative h-5 w-5 shrink-0 cursor-pointer overflow-hidden rounded-[5px] ring-1 ring-white/15" style={{ background: doc.background.overlay ?? "#000000" }}>
                    <input
                      type="color"
                      aria-label="Overlay colour"
                      value={doc.background.overlay ?? "#000000"}
                      onChange={(e) => act.current?.commit({ ...doc, background: { ...doc.background, overlay: e.target.value, dim: doc.background.dim || 0.4 } }, "bg-overlay")}
                      className="absolute inset-0 cursor-pointer opacity-0"
                    />
                  </label>
                  <span className="flex-1 font-mono text-[12px] uppercase">{doc.background.overlay ?? "#000000"}</span>
                  <span className="h-full w-px bg-line" />
                  <div className="w-[68px] shrink-0">
                    <NumberField value={Math.round(doc.background.dim * 100)} min={0} max={100} suffix="%" bare onChange={(v) => act.current?.commit({ ...doc, background: { ...doc.background, dim: v / 100 } }, "bg-dim")} />
                  </div>
                </div>
              </Group>
            </>
          )}
          <Group title="Transition">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Effect">
                <select
                  value={(doc.transition ?? DEFAULT_TRANSITION).effect}
                  onChange={(e) => act.current?.commit({ ...doc, transition: { ...(doc.transition ?? DEFAULT_TRANSITION), effect: e.target.value as TransitionEffect } })}
                  className={INPUT}
                >
                  {TRANSITIONS.map((t) => (
                    <option key={t} value={t}>
                      {{ none: "None", fade: "Fade", push: "Push", zoom: "Zoom", wipe: "Wipe" }[t]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Speed">
                <select
                  value={(doc.transition ?? DEFAULT_TRANSITION).speed}
                  disabled={(doc.transition ?? DEFAULT_TRANSITION).effect === "none"}
                  onChange={(e) => act.current?.commit({ ...doc, transition: { ...(doc.transition ?? DEFAULT_TRANSITION), speed: e.target.value as TransitionSpeed } })}
                  className={`${INPUT} disabled:opacity-50`}
                >
                  <option value="fast">Fast</option>
                  <option value="medium">Medium</option>
                  <option value="slow">Slow</option>
                </select>
              </Field>
            </div>
            <button
              type="button"
              onClick={() => act.current?.replay()}
              disabled={(doc.transition ?? DEFAULT_TRANSITION).effect === "none"}
              className="mt-2 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-surface-2 text-xs font-semibold hover:bg-surface-3 disabled:opacity-50"
            >
              <Play size={12} className="fill-current" /> Preview
            </button>
          </Group>
          <p className="pt-3.5 text-[11px] leading-relaxed text-muted">Select something on the page to change it. Drag to move, use the handles to resize and rotate, double-click words to change them, right-click for more. It saves as you go.</p>
        </div>
      )}
      </div>
    </aside>
  );
});

/** A layer's right-click menu, where the click was (kept inside the window). */
function LayerMenu({ x, y, onClose, onArrange, onDuplicate, onDelete }: { x: number; y: number; onClose: () => void; onArrange: (how: Arrange) => void; onDuplicate: () => void; onDelete: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ x, y });
  useLayoutEffect(() => {
    const r = ref.current?.getBoundingClientRect();
    if (r) setAt({ x: Math.min(x, window.innerWidth - r.width - 8), y: Math.min(y, window.innerHeight - r.height - 8) });
  }, [x, y]);
  useEffect(() => {
    const away = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("wheel", onClose, { passive: true });
    window.addEventListener("resize", onClose);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("wheel", onClose);
      window.removeEventListener("resize", onClose);
      window.removeEventListener("keydown", key, true);
    };
  }, [onClose]);
  const item = "flex h-9 w-full items-center gap-3 rounded-lg px-3 text-left text-sm hover:bg-ink/10";
  const run = (f: () => void) => () => {
    f();
    onClose();
  };
  return (
    <div ref={ref} role="menu" aria-label="Layer" onContextMenu={(e) => e.preventDefault()} className="fixed z-[70] w-56 rounded-xl bg-menu p-1.5 text-ink shadow-pop ring-1 ring-line" style={{ left: at.x, top: at.y }}>
      <button type="button" role="menuitem" className={item} onClick={run(() => onArrange("front"))}>
        <ArrowUpToLine size={15} className="text-muted" /> Bring to front
      </button>
      <button type="button" role="menuitem" className={item} onClick={run(() => onArrange("forward"))}>
        <ArrowUp size={15} className="text-muted" /> Bring forward
      </button>
      <button type="button" role="menuitem" className={item} onClick={run(() => onArrange("backward"))}>
        <ArrowDown size={15} className="text-muted" /> Send backward
      </button>
      <button type="button" role="menuitem" className={item} onClick={run(() => onArrange("back"))}>
        <ArrowDownToLine size={15} className="text-muted" /> Send to back
      </button>
      <div className="my-1 h-px bg-line" />
      <button type="button" role="menuitem" className={item} onClick={run(onDuplicate)}>
        <Copy size={15} className="text-muted" /> Duplicate <span className="ml-auto text-xs text-faint">Ctrl+D</span>
      </button>
      <button type="button" role="menuitem" className={`${item} text-negative-ink`} onClick={run(onDelete)}>
        <Trash2 size={15} /> Delete <span className="ml-auto text-xs text-faint">Del</span>
      </button>
    </div>
  );
}

/**
 * An imported element's words, edited where they are: its drawing made
 * editable in place (its own fonts, sizes and colours), with a bar to style
 * the selected words. Saved as it's left; cleaned again wherever it's shown.
 */
function HtmlTypingBox({ layer: l, onDone }: { layer: HtmlLayer; onDone: (html: string) => void }) {
  const inner = useRef<HTMLDivElement | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const finish = () => onDone(inner.current?.innerHTML ?? l.html);
  // Editable once it's drawn: the words focused, all selected.
  const attach = useCallback((el: HTMLDivElement | null) => {
    inner.current = el;
    if (!el) return;
    el.contentEditable = "true";
    el.spellcheck = true;
    el.style.outline = "none";
    requestAnimationFrame(() => {
      el.focus();
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    });
  }, []);
  const run = (command: string, value?: string) => {
    document.execCommand("styleWithCSS", false, "true");
    document.execCommand(command, false, value);
  };
  const keep = (e: React.SyntheticEvent) => e.preventDefault();
  return (
    <div
      className="absolute outline-2 outline-[#2f7cf6]"
      style={layerStyle({ ...l, opacity: 1 })}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && finish()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") (e.currentTarget.querySelector("[contenteditable]") as HTMLElement | null)?.blur();
      }}
    >
      <div ref={bar} role="toolbar" aria-label="Style the selected words" onPointerDown={(e) => e.stopPropagation()} className="absolute bottom-full left-0 z-20 mb-2 flex items-center gap-0.5 rounded-full bg-menu p-1 text-ink shadow-pop ring-1 ring-line">
        {(
          [
            ["bold", "Bold", <span key="b" className="font-extrabold">B</span>],
            ["italic", "Italic", <Italic key="i" size={14} />],
            ["underline", "Underline", <span key="u" className="underline">U</span>],
          ] as const
        ).map(([cmd, label, icon]) => (
          <button key={cmd} type="button" title={label} aria-label={label} onMouseDown={keep} onClick={() => run(cmd)} className="grid h-7 w-7 place-items-center rounded-full text-[13px] hover:bg-surface-2">
            {icon}
          </button>
        ))}
        <span className="mx-0.5 h-5 w-px bg-line" />
        {WORD_COLOURS.map((c) => (
          <button key={c} type="button" title="Colour the selected words" aria-label={`Colour ${c}`} onMouseDown={keep} onClick={() => run("foreColor", c)} className="grid h-7 w-7 place-items-center rounded-full hover:bg-surface-2">
            <span className="h-4 w-4 rounded-full ring-1 ring-black/15" style={{ background: c }} />
          </button>
        ))}
        <span className="mx-0.5 h-5 w-px bg-line" />
        <button type="button" title="Clear the style of the selected words" onMouseDown={keep} onClick={() => run("removeFormat")} className="h-7 rounded-full px-2 text-xs font-semibold hover:bg-surface-2">
          Clear
        </button>
      </div>
      <HtmlBody layer={l} editable={attach} />
    </div>
  );
}

/** Colours offered for styled words (any other from the picker). */
const WORD_COLOURS = ["#ffffff", "#111111", "#1ed760", "#e8b94a", "#dc1616", "#3b82f6"];

/**
 * Words being typed: a box over the layer, in the layer's own look. The
 * words typed are see-through over a copy drawn with their styles (bold, a
 * colour…), and a bar above styles the words selected.
 */
function TypingBox({
  layer: l,
  onChange,
  onStyle,
  onDone,
}: {
  layer: TextLayer;
  onChange: (text: string) => void;
  onStyle: (start: number, end: number, style: Partial<MarkStyle> | "clear") => void;
  onDone: () => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  /** The words selected, kept for the colour picker (which takes the focus). */
  const [sel, setSel] = useState<[number, number]>([0, 0]);
  const readSelection = () => {
    const el = ref.current;
    if (el) setSel([el.selectionStart, el.selectionEnd]);
  };
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.select();
    setSel([el.selectionStart, el.selectionEnd]);
  }, []);
  const font = FONTS.find((f) => f.key === l.font) ?? FONTS[0];
  const [start, end] = sel;
  const chosen = end > start;
  /** On, off: a style on every selected word turns off; otherwise on (against the layer's own look). */
  const toggle = (key: "bold" | "italic" | "underline") => {
    if (!chosen) return;
    const base = key === "bold" ? l.weight >= 600 : key === "italic" ? l.italic : false;
    const styles = styledRuns(l.text, l.marks, start, end);
    const on = styles.every((r) => r.style[key] ?? base);
    onStyle(start, end, { [key]: on ? (base ? false : undefined) : base ? undefined : true });
  };
  const restore = () =>
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(start, end);
    });
  const keep = (e: React.SyntheticEvent) => e.preventDefault();
  const look = {
    textAlign: l.align,
    fontFamily: font.family,
    fontWeight: l.weight,
    fontStyle: l.italic ? "italic" : undefined,
    textTransform: l.uppercase ? "uppercase" : undefined,
    fontSize: `${((l.size / CANVAS_W) * 100).toFixed(4)}cqw`,
    lineHeight: l.lineHeight,
    letterSpacing: l.letterSpacing ? `${l.letterSpacing}em` : undefined,
  } as const;
  return (
    <div className="absolute flex flex-col" style={{ ...layerStyle(l), justifyContent: l.valign === "top" ? "flex-start" : l.valign === "bottom" ? "flex-end" : "center" }}>
      {/* Styling the selected words. Pressing it keeps the selection (and the typing). */}
      <div
        ref={bar}
        role="toolbar"
        aria-label="Style the selected words"
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute bottom-full left-0 z-20 mb-2 flex items-center gap-0.5 rounded-full bg-menu p-1 text-ink shadow-pop ring-1 ring-line"
      >
        {(
          [
            ["bold", "Bold", <span key="b" className="font-extrabold">B</span>],
            ["italic", "Italic", <Italic key="i" size={14} />],
            ["underline", "Underline", <span key="u" className="underline">U</span>],
          ] as const
        ).map(([key, label, icon]) => (
          <button key={key} type="button" title={chosen ? label : `${label}: select words first`} aria-label={label} disabled={!chosen} onMouseDown={keep} onClick={() => toggle(key)} className="grid h-7 w-7 place-items-center rounded-full text-[13px] hover:bg-surface-2 disabled:opacity-40">
            {icon}
          </button>
        ))}
        <span className="mx-0.5 h-5 w-px bg-line" />
        {WORD_COLOURS.map((c) => (
          <button key={c} type="button" title={chosen ? "Colour the selected words" : "Select words first"} aria-label={`Colour ${c}`} disabled={!chosen} onMouseDown={keep} onClick={() => onStyle(start, end, { color: c })} className="grid h-7 w-7 place-items-center rounded-full hover:bg-surface-2 disabled:opacity-40">
            <span className="h-4 w-4 rounded-full ring-1 ring-black/15" style={{ background: c }} />
          </button>
        ))}
        <label title="Another colour" className={`grid h-7 w-7 place-items-center rounded-full hover:bg-surface-2 ${chosen ? "cursor-pointer" : "pointer-events-none opacity-40"}`}>
          <span className="h-4 w-4 rounded-full" style={{ background: "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)" }} />
          <input
            type="color"
            className="sr-only"
            aria-label="Another colour"
            onChange={(e) => {
              onStyle(start, end, { color: e.target.value });
              restore();
            }}
          />
        </label>
        <span className="mx-0.5 h-5 w-px bg-line" />
        <button type="button" title="Clear the style of the selected words" disabled={!chosen} onMouseDown={keep} onClick={() => onStyle(start, end, "clear")} className="h-7 rounded-full px-2 text-xs font-semibold hover:bg-surface-2 disabled:opacity-40">
          Clear
        </button>
      </div>
      <div className="relative">
        {/* The words with their styles, under the see-through ones being typed. */}
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden whitespace-pre-wrap [overflow-wrap:break-word]" style={{ ...look, color: l.color }}>
          <StyledWords layer={l} />
          {"\u200b"}
        </div>
      <textarea
        ref={ref}
        value={l.text}
        onChange={(e) => onChange(e.target.value.slice(0, 2000))}
        onSelect={readSelection}
        onKeyUp={readSelection}
        onMouseUp={readSelection}
        // Choosing a colour takes the focus to its picker: the typing carries on.
        onBlur={(e) => !bar.current?.contains(e.relatedTarget as Node | null) && onDone()}
        rows={Math.max(1, l.text.split("\n").length)}
        className="relative block w-full resize-none overflow-hidden bg-transparent outline-2 outline-[#2f7cf6] selection:bg-[#2f7cf6]/35"
        style={{ ...look, color: "transparent", caretColor: l.color }}
      />
      </div>
    </div>
  );
}

/** Drawn again only when its layer or the page's clicks change (its actions read the page as it is when used). */
const LayerSettings = memo(LayerSettingsPanel, (a, b) => a.layer === b.layer && a.clicks === b.clicks);

function LayerSettingsPanel({
  layer: l,
  change,
  arrange,
  duplicate,
  remove,
  clicks,
  onPlay,
  editWords,
}: {
  layer: Layer;
  /** An imported text shown as designed: makes it text to edit (asking first when its font changes). */
  editWords: () => void;
  /** How many clicks the page's builds take now. */
  clicks: number;
  /** Plays the page's clicks in the editor. */
  onPlay: () => void;
  change: (c: Partial<Layer>, key?: string) => void;
  arrange: (how: Arrange) => void;
  duplicate: () => void;
  remove: () => void;
}) {
  const set = (c: Record<string, unknown>, key?: string) => change(c as Partial<Layer>, key);
  return (
    <div className="divide-y divide-line">
      {/* What it is, and its own quick actions */}
      <div className="flex items-center gap-2 pb-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-surface-2">
          <LayerIcon layer={l} />
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{layerName(l)}</span>
        <IconAction label="Duplicate (Ctrl+D)" onClick={duplicate}>
          <Copy size={15} />
        </IconAction>
        <IconAction label="Delete (Delete)" onClick={remove} danger>
          <Trash2 size={15} />
        </IconAction>
      </div>

      {/* An imported text shown exactly as designed: its words and look come with editing it. */}
      {/* An imported element's words: edited where they are (double-click), in their own fonts. */}
      {l.type === "html" && l.words && (
        <Group title="Content">
          <p className="max-h-32 overflow-y-auto rounded-md bg-surface-2 px-2.5 py-2 text-[13px] leading-snug whitespace-pre-wrap">{htmlWords(l.html)}</p>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            {l.picture ? "Shown exactly as designed: its font isn't one every screen has, so it's a picture of the words. Changing the words or their size draws them in the nearest font." : "As designed, in its own fonts. Double-click the words on the page to change them."}
          </p>
          <button type="button" onClick={editWords} className="mt-2 inline-flex h-8 w-full items-center justify-center rounded-md bg-surface-2 text-xs font-semibold hover:bg-surface-3">
            Edit the words
          </button>
          {/* Every size in it smaller or larger together; the box stays (the words wrap in it). */}
          <div className="mt-2 flex items-center gap-1.5">
            <span className="flex-1 text-xs text-muted">Text size</span>
            {([["Smaller", 1 / 1.1, "A−"], ["Larger", 1.1, "A+"]] as const).map(([label, k, mark]) => (
              <button
                key={label}
                type="button"
                title={`${label} text`}
                aria-label={`${label} text`}
                onClick={() => change({ html: scaleFontSizes(l.html, k), picture: undefined }, "size")}
                className="inline-flex h-8 min-w-10 items-center justify-center rounded-md bg-surface-2 px-2 text-xs font-semibold hover:bg-surface-3"
              >
                {mark}
              </button>
            ))}
          </div>
        </Group>
      )}
      {l.type === "text" && l.picture && (
        <Group title="Content">
          <p className="rounded-md bg-surface-2 px-2.5 py-2 text-[13px] leading-snug whitespace-pre-wrap">{l.text}</p>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            Shown exactly as designed in PowerPoint.{" "}
            {l.picture.same ? "Its font is one ReedArk has: editing keeps it." : "Editing it changes its font to the nearest ReedArk has (you'll be asked first)."}
          </p>
          <button type="button" onClick={editWords} className="mt-2 inline-flex h-8 w-full items-center justify-center rounded-md bg-surface-2 text-xs font-semibold hover:bg-surface-3">
            Edit the words
          </button>
        </Group>
      )}
      {l.type === "text" && !l.picture && (
        <Group title="Content">
          <textarea
            value={l.text}
            onChange={(e) => {
              const text = e.target.value.slice(0, 2000);
              set({ text, ...(l.type === "text" && { marks: rebaseMarks(l.text, text, l.marks) }) }, "text");
            }}
            rows={2}
            aria-label="Words"
            className="block w-full resize-y rounded-md bg-surface-2 px-2.5 py-2 text-[13px] leading-snug outline-none focus-visible:ring-2 focus-visible:ring-ink/70 focus-visible:ring-inset"
          />
        </Group>
      )}

      {l.type === "countdown" && (
        <Group title="Countdown">
          <Segmented
            value={l.mode}
            options={[
              ["at", "To a time"],
              ["in", "For minutes"],
            ]}
            onChange={(mode) => set({ mode })}
          />
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            {l.mode === "at" ? (
              <Field label="Counts to">
                <input
                  type="time"
                  value={l.time}
                  onChange={(e) => /^\d{2}:\d{2}$/.test(e.target.value) && set({ time: e.target.value }, "time")}
                  className={INPUT}
                />
              </Field>
            ) : (
              <Field label="Minutes">
                <NumberField value={l.minutes} min={1} max={600} onChange={(minutes) => set({ minutes: Math.round(minutes) }, "minutes")} />
              </Field>
            )}
            <Field label="At zero">
              <input value={l.after} placeholder="0:00" onChange={(e) => set({ after: e.target.value.slice(0, 120) }, "after")} className={INPUT} />
            </Field>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            {l.mode === "at" ? `Counts to ${l.time} as it goes up (tomorrow's, once today's is long past).` : `Counts ${l.minutes} minute${l.minutes === 1 ? "" : "s"} from when it goes up.`}
          </p>
        </Group>
      )}

      {(l.type === "countdown" || (l.type === "text" && !l.picture)) && (
        <Group title="Typography">
          <select value={l.font} onChange={(e) => set({ font: e.target.value as CanvasFont })} aria-label="Font" className={INPUT}>
            {CANVAS_FONTS.map((k) => (
              <option key={k} value={k}>
                {FONTS.find((f) => f.key === k)?.label ?? k}
              </option>
            ))}
          </select>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Field label="Size">
              <NumberField value={l.size} min={8} max={600} suffix="px" onChange={(size) => set({ size }, "size")} />
            </Field>
            <Field label="Weight">
              <select value={l.weight} onChange={(e) => set({ weight: Number(e.target.value) as Weight })} className={INPUT}>
                {WEIGHTS.map((w) => (
                  <option key={w} value={w}>
                    {{ 400: "Regular", 500: "Medium", 600: "Semibold", 700: "Bold", 800: "Extra bold" }[w]}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Colour" className="mt-2">
            <ColourField value={l.color} onChange={(color) => set({ color }, "color")} />
          </Field>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Field label="Align">
              <Segmented
                value={l.align}
                options={[
                  ["left", <AlignLeft key="l" size={14} aria-label="Left" />],
                  ["center", <AlignCenter key="c" size={14} aria-label="Centre" />],
                  ["right", <AlignRight key="r" size={14} aria-label="Right" />],
                ]}
                onChange={(align) => set({ align })}
              />
            </Field>
            <Field label="Place">
              <Segmented
                value={l.valign}
                options={[
                  ["top", <AlignVerticalJustifyStart key="t" size={14} aria-label="Top" />],
                  ["middle", <AlignVerticalJustifyCenter key="m" size={14} aria-label="Middle" />],
                  ["bottom", <AlignVerticalJustifyEnd key="b" size={14} aria-label="Bottom" />],
                ]}
                onChange={(valign) => set({ valign })}
              />
            </Field>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Field label="Line height">
              <NumberField value={l.lineHeight} min={0.8} max={2.4} step={0.05} decimals={2} onChange={(lineHeight) => set({ lineHeight }, "lineHeight")} />
            </Field>
            <Field label="Letter spacing">
              <NumberField value={l.letterSpacing} min={-0.05} max={0.6} step={0.01} decimals={2} onChange={(letterSpacing) => set({ letterSpacing }, "letterSpacing")} />
            </Field>
          </div>
          <Field label="Style" className="mt-2">
            <div className="flex gap-1.5">
              <IconToggle label="Italic" on={l.italic} onClick={() => set({ italic: !l.italic })}>
                <Italic size={15} />
              </IconToggle>
              <IconToggle label="Capitals" on={l.uppercase} onClick={() => set({ uppercase: !l.uppercase })}>
                <CaseUpper size={16} />
              </IconToggle>
              <IconToggle label="Shadow" on={l.shadow} onClick={() => set({ shadow: !l.shadow })}>
                <span className="text-[13px] font-bold [text-shadow:0_1px_3px_rgba(0,0,0,0.45)]">S</span>
              </IconToggle>
            </div>
          </Field>
        </Group>
      )}

      {l.type === "image" && (
        <Group title="Picture">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Image fit">
              <Select label="Image fit" value={l.fit} options={FIT_OPTIONS} onChange={(fit) => set({ fit })} />
            </Field>
            <Field label="Corners">
              <NumberField value={l.radius} min={0} max={1000} suffix="px" onChange={(radius) => set({ radius }, "radius")} />
            </Field>
          </div>
        </Group>
      )}

      {l.type === "chart" && <ChartSettings layer={l} set={set} />}

      {l.type === "video" && (
        <Group title="Video">
          <Field label="Starts">
            <Select
              label="Starts"
              value={String(l.play)}
              options={Array.from({ length: Math.max(10, l.play + 1) }, (_, i): [string, ReactNode] => [String(i), i === 0 ? "With the slide" : `On click ${i}`])}
              onChange={(v) => set({ play: Number(v) })}
            />
          </Field>
          <label className="mt-2.5 flex items-center gap-2 text-[13px]">
            <input type="checkbox" checked={l.loops} onChange={(e) => set({ loops: e.target.checked })} className="h-4 w-4 accent-[var(--accent-fill)]" />
            Play again at the end
          </label>
          <label className="mt-2 flex items-center gap-2 text-[13px]">
            <input type="checkbox" checked={l.muted} onChange={(e) => set({ muted: e.target.checked })} className="h-4 w-4 accent-[var(--accent-fill)]" />
            Sound off
          </label>
          <VideoHere layer={l} />
        </Group>
      )}

      {l.type === "shape" && (
        <Group title={l.shape === "ellipse" ? "Circle" : "Rectangle"}>
          <Field label="Fill">
            <ColourField value={l.fill} allowNone onChange={(fill) => set({ fill }, "fill")} />
          </Field>
          <Field label="Border" className="mt-2">
            <ColourField value={l.stroke} allowNone onChange={(stroke) => set({ stroke, strokeWidth: stroke !== "transparent" && l.strokeWidth === 0 ? 8 : l.strokeWidth }, "stroke")} />
          </Field>
          {(l.stroke !== "transparent" || l.shape === "rect") && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              {l.stroke !== "transparent" && (
                <Field label="Border width">
                  <NumberField value={l.strokeWidth} min={0} max={200} suffix="px" onChange={(strokeWidth) => set({ strokeWidth }, "strokeWidth")} />
                </Field>
              )}
              {l.shape === "rect" && (
                <Field label="Corners">
                  <NumberField value={l.radius} min={0} max={1000} suffix="px" onChange={(radius) => set({ radius }, "radius")} />
                </Field>
              )}
            </div>
          )}
        </Group>
      )}

      <Group title="Layout">
        <div className="grid grid-cols-2 gap-2">
          <NumberField label="X" value={l.x} min={-CANVAS_W} max={CANVAS_W * 2} onChange={(x) => set({ x }, "x")} />
          <NumberField label="Y" value={l.y} min={-CANVAS_H} max={CANVAS_H * 2} onChange={(y) => set({ y }, "y")} />
          <NumberField label="W" value={l.w} min={MIN} max={CANVAS_W * 3} onChange={(w) => set({ w }, "w")} />
          <NumberField label="H" value={l.h} min={MIN} max={CANVAS_H * 3} onChange={(h) => set({ h }, "h")} />
          <NumberField label="↻" value={l.rotation} min={-360} max={360} suffix="°" onChange={(rotation) => set({ rotation }, "rotation")} />
          <div className="flex gap-1">
            <IconAction label="Centre across the page" onClick={() => set({ x: Math.round((CANVAS_W - l.w) / 2) })} boxed>
              <AlignHorizontalJustifyCenter size={15} />
            </IconAction>
            <IconAction label="Centre down the page" onClick={() => set({ y: Math.round((CANVAS_H - l.h) / 2) })} boxed>
              <AlignVerticalJustifyCenter size={15} />
            </IconAction>
            <IconAction label="Fill the page" onClick={() => set({ x: 0, y: 0, w: CANVAS_W, h: CANVAS_H, rotation: 0 })} boxed>
              <Maximize2 size={14} />
            </IconAction>
          </div>
        </div>
        <Field label="Opacity" className="mt-2.5" aside={`${Math.round(l.opacity * 100)}%`}>
          <Slider value={l.opacity} min={0} max={1} step={0.05} onChange={(opacity) => set({ opacity }, "opacity")} />
        </Field>
      </Group>

      <Group title="Animation">
        {/* How it comes in after the page is up: on a click (Next, in the console), as PowerPoint's builds. */}
        <div className="grid grid-cols-2 gap-2">
          <Field label="Comes in">
            <select
              value={l.build?.effect ?? "none"}
              onChange={(e) => {
                const effect = e.target.value as BuildEffect | "none";
                if (effect === "none") return set({ build: undefined });
                set({ build: { ...(l.build ?? { step: Math.min(MAX_STEPS, clicks + 1) }), effect, ...(effect === "fly" && { from: l.build?.from ?? "bottom" }) } });
              }}
              className={INPUT}
            >
              <option value="none">With the page</option>
              {BUILD_EFFECTS.map((x) => (
                <option key={x} value={x}>
                  {BUILD_NAMES[x]}
                </option>
              ))}
            </select>
          </Field>
          {l.build && (
            <Field label="On click">
              <select value={l.build.step} onChange={(e) => set({ build: { ...l.build!, step: Number(e.target.value) } })} className={INPUT}>
                {Array.from({ length: Math.min(MAX_STEPS, Math.max(clicks, l.build.step) + 1) }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {l.build?.effect === "fly" && (
            <Field label="From">
              <select value={l.build.from ?? "bottom"} onChange={(e) => set({ build: { ...l.build!, from: e.target.value as BuildFrom } })} className={INPUT}>
                {BUILD_FROM.map((x) => (
                  <option key={x} value={x}>
                    {{ bottom: "Bottom", top: "Top", left: "Left", right: "Right" }[x]}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
        {l.build && l.type === "text" && paragraphsOf(l.text).length > 1 && (
          <label className="mt-2.5 flex items-center gap-2 text-[13px]">
            <input type="checkbox" checked={!!l.build.paragraphs} onChange={(e) => set({ build: { ...l.build!, paragraphs: e.target.checked || undefined } })} className="h-4 w-4 accent-[var(--accent-fill)]" />
            One line per click
          </label>
        )}
        {clicks > 0 && (
          <button type="button" onClick={onPlay} className="mt-2.5 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-surface-2 text-xs font-semibold hover:bg-surface-3">
            <Play size={12} className="fill-current" /> Preview clicks
          </button>
        )}
      </Group>

      <Group title="Arrange">
        <div className="grid grid-cols-4 gap-1.5">
          <IconAction label="Bring to front" onClick={() => arrange("front")} boxed>
            <ArrowUpToLine size={15} />
          </IconAction>
          <IconAction label="Bring forward" onClick={() => arrange("forward")} boxed>
            <ArrowUp size={15} />
          </IconAction>
          <IconAction label="Send backward" onClick={() => arrange("backward")} boxed>
            <ArrowDown size={15} />
          </IconAction>
          <IconAction label="Send to back" onClick={() => arrange("back")} boxed>
            <ArrowDownToLine size={15} />
          </IconAction>
        </div>
      </Group>
    </div>
  );
}

/** Every small input and select in the panel. */
export const INPUT = "h-9 w-full min-w-0 rounded-lg bg-surface-2 px-2.5 text-[13px] ring-1 ring-line ring-inset outline-none focus-visible:ring-2 focus-visible:ring-ink/70";
/** A box in the panel's style, for a row of its own (a value, a button). */
const BOX = "flex h-9 min-w-0 items-center rounded-lg bg-surface-2 px-3 ring-1 ring-line ring-inset transition-colors";

/** The ways a picture can sit in its box, as the panel names them. */
const FIT_OPTIONS: [Fit, string][] = [
  ["cover", "Cover"],
  ["contain", "Contain"],
  ["stretch", "Stretch"],
  ["tile", "Tile"],
  ["actual", "Actual size"],
];

/** A section of the panel: its title, then its controls (sections are ruled apart). */
export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="py-4">
      <p className="mb-2.5 text-[13px] font-semibold tracking-[-0.005em] text-ink">{title}</p>
      {children}
    </section>
  );
}

/**
 * A dropdown in the panel's style: the choice, and under it the list
 * (arrows to move, Enter to choose, Esc or a click away to close).
 */
export function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, ReactNode][]; onChange: (v: T) => void }) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const shown = options.find(([v]) => v === value)?.[1] ?? value;
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const choose = (v: T) => {
    setOpen(false);
    button.current?.focus();
    if (v !== value) onChange(v);
  };
  return (
    <div ref={box} className="relative">
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          setAt(Math.max(0, options.findIndex(([v]) => v === value)));
          setOpen((o) => !o);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            e.stopPropagation();
            if (!open) {
              setAt(Math.max(0, options.findIndex(([v]) => v === value)));
              setOpen(true);
            } else setAt((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length);
          } else if (open && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            e.stopPropagation();
            choose(options[at][0]);
          } else if (open && e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
          }
        }}
        className={`${BOX} w-full justify-between gap-2 text-left text-[13px] font-medium hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-ink/70 focus-visible:outline-none`}
      >
        <span className="truncate">{shown}</span>
        <ChevronDown size={15} className={`shrink-0 text-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <ul role="listbox" aria-label={label} className="menu-in absolute inset-x-0 top-[calc(100%+6px)] z-30 overflow-hidden rounded-xl bg-menu p-1 shadow-[0_0_0_1px_var(--line),0_8px_28px_rgba(0,0,0,0.28)]">
          {options.map(([v, name], i) => (
            <li key={v} role="option" aria-selected={v === value}>
              <button
                type="button"
                tabIndex={-1}
                onPointerEnter={() => setAt(i)}
                onClick={() => choose(v)}
                className={`flex h-8 w-full items-center justify-between gap-2 rounded-lg px-2.5 text-left text-[13px] ${i === at ? "bg-surface-2" : ""}`}
              >
                <span className="truncate">{name}</span>
                {v === value && <Check size={14} className="shrink-0 text-muted" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * A slider drawn as a ruler: ticks along it, the part up to the value
 * filled, the value on the right. Drag anywhere on it, or use the arrows.
 */
export function RulerSlider({ value, min, max, step, suffix = "", onChange }: { value: number; min: number; max: number; step: number; suffix?: string; onChange: (v: number) => void }) {
  const share = Math.min(1, Math.max(0, (value - min) / (max - min)));
  return (
    <label className={`${BOX} relative overflow-hidden px-0 field-glow`}>
      {/* The filled part, its edge a bright line. */}
      <span className="pointer-events-none absolute inset-y-0 left-0 bg-surface-3" style={{ width: `${share * 100}%` }} />
      <span className="pointer-events-none absolute inset-y-[9px] w-0.5 -translate-x-1/2 rounded-full bg-ink/80" style={{ left: `max(3px, min(calc(100% - 3px), ${share * 100}%))` }} />
      <span className="pointer-events-none absolute inset-x-3 inset-y-[13px] [background:repeating-linear-gradient(90deg,var(--line-strong)_0_1px,transparent_1px_calc((100%-1px)/12))] [mask:linear-gradient(90deg,#000_0_calc(100%-56px),transparent_calc(100%-44px))]" />
      <span className="pointer-events-none relative ml-auto pr-3 text-[13px] font-medium tabular-nums">
        {value}
        {suffix}
      </span>
      <input
        type="range"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(Number(e.target.value))}
        className="absolute inset-0 h-full w-full cursor-ew-resize appearance-none opacity-0"
      />
    </label>
  );
}

/** A control with its name above it (and, on the right, its value). */
export function Field({ label, aside, className = "", children }: { label: string; aside?: string; className?: string; children: ReactNode }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <p className="mb-1 flex items-center justify-between text-[11px] text-muted">
        <span>{label}</span>
        {aside && <span className="tabular-nums">{aside}</span>}
      </p>
      {children}
    </div>
  );
}

/** A square icon button: a header action, or (boxed) one in a row of tools. */
function IconAction({ label, onClick, danger = false, boxed = false, children }: { label: string; onClick: () => void; danger?: boolean; boxed?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={`grid h-8 place-items-center rounded-md transition ${boxed ? "flex-1 bg-surface-2 hover:bg-surface-3" : "w-8 text-muted hover:bg-surface-2 hover:text-ink"} ${danger ? "hover:text-negative-ink" : ""}`}
    >
      {children}
    </button>
  );
}

/** An on/off style, as a small square: filled when on. */
function IconToggle({ label, on, onClick, children }: { label: string; on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" title={label} aria-label={label} aria-pressed={on} onClick={onClick} className={`grid h-8 w-10 place-items-center rounded-md transition ${on ? "bg-ink text-bg" : "bg-surface-2 hover:bg-surface-3"}`}>
      {children}
    </button>
  );
}

// ── Small parts ──

/**
 * Whether this computer has the video to play (it's never uploaded:
 * lib/slides/device-video.ts), and, if not, choosing its file here: the
 * same file (by its fingerprint) is kept to play from this computer too.
 */
function VideoHere({ layer: l }: { layer: VideoLayer }) {
  const here = useHasVideo(l.key);
  const [problem, setProblem] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const choose = async (file: File | undefined) => {
    if (!file) return;
    setProblem("");
    if ((await fingerprint(file)) !== l.key) return setProblem(`That's a different file. Choose ${l.name || "the presentation's video"}${l.size ? ` (${Math.round(l.size / 1e6)} MB)` : ""}.`);
    if (!(await storeVideo(file))) setProblem("This computer has no room to keep it.");
  };
  if (here === null) return null;
  return here ? (
    <p className="mt-2 text-xs text-muted">Plays from this computer (never uploaded). Other computers show its first frame until the video is chosen there.</p>
  ) : (
    <div className="mt-2.5 rounded-md bg-surface-2 p-2.5 text-xs">
      <p className="text-muted">Not on this computer: its screens show the first frame. Choose the video file{l.name ? ` (${l.name})` : ""}, or import the presentation here.</p>
      <input ref={input} type="file" accept="video/*" className="hidden" onChange={(e) => void choose(e.target.files?.[0])} />
      <button type="button" onClick={() => input.current?.click()} className="mt-2 inline-flex h-8 w-full items-center justify-center rounded-md bg-surface-3 font-semibold hover:bg-ink/15">
        Choose the video file
      </button>
      {problem && <p className="mt-1.5 text-negative-ink">{problem}</p>}
    </div>
  );
}

const BUILD_NAMES: Record<BuildEffect, string> = { appear: "Appear", fade: "Fade in", fly: "Fly in", zoom: "Zoom in", wipe: "Wipe" };

function layerName(l: Layer): string {
  if (l.type === "text") return l.text.trim().split("\n")[0] || "Text";
  if (l.type === "countdown") return l.mode === "at" ? `Countdown to ${l.time}` : `Countdown, ${l.minutes} min`;
  if (l.type === "image") return "Picture";
  if (l.type === "html") return (l.words && htmlWords(l.html).split("\n")[0]) || "Shape";
  if (l.type === "chart") return l.title.trim() || "Chart";
  if (l.type === "video") return "Video";
  return l.shape === "ellipse" ? "Circle" : "Rectangle";
}

function LayerIcon({ layer: l }: { layer: Layer }) {
  const Icon =
    l.type === "text" || (l.type === "html" && l.words) ? Type : l.type === "countdown" ? TimerIcon : l.type === "image" ? ImagePlus : l.type === "html" ? Shapes : l.type === "chart" ? ChartColumnBig : l.type === "video" ? Film : l.shape === "ellipse" ? Circle : Square;
  return <Icon size={14} className="shrink-0 opacity-70" />;
}

/** Whether a colour is light (dark words and buttons go on it). */
function isLight(hex: string): boolean {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return false;
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 150;
}

function EmptyAction({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      // Dark on a light page, light on a dark one (the page's colour decides: data-light above). Fixed colours: the
      // console's own ink is light (it's dark), and the page here is the slide, not the console.
      className="flex h-24 w-28 flex-col items-center justify-center gap-2 rounded-xl bg-white/10 text-sm font-bold text-white ring-1 ring-white/15 backdrop-blur-sm transition hover:bg-white/20 active:scale-[0.97] in-data-light:bg-black/[0.04] in-data-light:text-neutral-900 in-data-light:ring-black/10 in-data-light:hover:bg-black/[0.08]"
    >
      {children}
      {label}
    </button>
  );
}

/** Zoom, against the page fitted to its space (1). */
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4;
const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

function Tool({ label, onClick, disabled, pressed, children }: { label: string; onClick: () => void; disabled?: boolean; /** An on/off tool: on. */ pressed?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition disabled:opacity-40 ${pressed && !disabled ? "bg-ink text-bg" : "hover:bg-surface-2"}`}
    >
      {children}
    </button>
  );
}



function NumberField({
  label,
  value,
  min,
  max,
  step = 1,
  decimals = 0,
  suffix,
  bare = false,
  onChange,
}: {
  label?: string;
  /** No box of its own (inside another). */
  bare?: boolean;
  value: number;
  min: number;
  max: number;
  /** What ↑ and ↓ add or take away. */
  step?: number;
  decimals?: number;
  /** After the number: px, %, °. */
  suffix?: string;
  onChange: (v: number) => void;
}) {
  const fmt = (v: number) => (decimals ? String(Number(v.toFixed(decimals))) : String(Math.round(v)));
  const [text, setText] = useState(fmt(value));
  const [focused, setFocused] = useState(false);
  const shown = focused ? text : fmt(value);
  const clamp = (n: number) => Math.min(max, Math.max(min, Number(n.toFixed(Math.max(decimals, 0)))));
  return (
    <label className={bare ? "flex h-9 min-w-0 items-center gap-1 px-2.5 text-[13px] font-medium" : `${BOX} gap-1.5 px-2.5 text-[13px] field-glow`}>
      {label && <span className="w-3 shrink-0 text-[11px] font-semibold text-muted">{label}</span>}
      <input
        inputMode="decimal"
        value={shown}
        onFocus={() => {
          setText(fmt(value));
          setFocused(true);
        }}
        onBlur={() => setFocused(false)}
        onKeyDown={(e) => {
          if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
          e.preventDefault();
          const next = clamp(value + (e.key === "ArrowUp" ? 1 : -1) * step * (e.shiftKey ? 10 : 1));
          setText(fmt(next));
          onChange(next);
        }}
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value.trim() !== "" && Number.isFinite(n)) onChange(clamp(n));
        }}
        className="w-full min-w-0 bg-transparent tabular-nums outline-none"
      />
      {suffix && <span className="shrink-0 text-[11px] text-faint">{suffix}</span>}
    </label>
  );
}

const CHART_NAMES: Record<ChartKind, string> = { column: "Columns", bar: "Bars", line: "Line", pie: "Pie", doughnut: "Doughnut", progress: "Progress to a goal" };

/**
 * A chart's settings: what kind, its figures as a small table (a label and a
 * number a row, each in its own colour), how the numbers are written and the
 * words' look. Progress to a goal has just two rows: so far, and the goal.
 */
function ChartSettings({ layer: l, set }: { layer: ChartLayer; set: (c: Record<string, unknown>, key?: string) => void }) {
  const progress = l.kind === "progress";
  const rows = progress ? [l.points[0] ?? { label: "Raised", value: 0 }, l.points[1] ?? { label: "Goal", value: 100 }] : l.points;
  const setPoint = (i: number, change: Partial<ChartPoint>, key: string) => set({ points: rows.map((p, j) => (j === i ? { ...p, ...change } : p)) }, `${key}${i}`);
  const setColour = (i: number, c: string) => set({ palette: Array.from({ length: Math.max(l.palette.length, i + 1) }, (_, j) => (j === i ? c : (l.palette[j] ?? CHART_PALETTE[j % CHART_PALETTE.length]))) }, `colour${i}`);
  return (
    <>
      <Group title="Chart">
        <select
          value={l.kind}
          onChange={(e) => {
            const kind = e.target.value as ChartKind;
            // To progress: the first figure is so far, and a goal is added if there's only one.
            const points = kind === "progress" && l.points.length < 2 ? [...l.points, { label: "Goal", value: Math.max(1, (l.points[0]?.value ?? 0) * 2) }] : l.points;
            set({ kind, points });
          }}
          aria-label="Kind of chart"
          className={INPUT}
        >
          {CHART_KINDS.map((k) => (
            <option key={k} value={k}>
              {CHART_NAMES[k]}
            </option>
          ))}
        </select>
        <Field label="Title" className="mt-2">
          <input value={l.title} placeholder="No title" onChange={(e) => set({ title: e.target.value.slice(0, 120) }, "title")} className={INPUT} />
        </Field>
      </Group>

      <Group title="Figures">
        <div className="flex flex-col gap-1.5">
          {rows.map((p, i) => (
            <div key={i} className="flex items-center gap-1.5">
              {!(progress && i === 1) && (
                <label className="relative h-7 w-7 shrink-0 cursor-pointer overflow-hidden rounded-md ring-1 ring-line" style={{ background: l.palette[i % Math.max(1, l.palette.length)] ?? CHART_PALETTE[i % CHART_PALETTE.length] }}>
                  <input type="color" value={l.palette[i % Math.max(1, l.palette.length)] ?? CHART_PALETTE[i % CHART_PALETTE.length]} onChange={(e) => setColour(i, e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label={`Colour of ${p.label || `row ${i + 1}`}`} />
                </label>
              )}
              {progress && i === 1 && <span className="w-7 shrink-0" />}
              <input value={p.label} placeholder={progress ? (i ? "Goal" : "Raised") : `Label ${i + 1}`} onChange={(e) => setPoint(i, { label: e.target.value.slice(0, 60) }, "label")} aria-label={`Label ${i + 1}`} className={`${INPUT} flex-[3]`} />
              <div className="min-w-0 flex-[2]">
                <NumberField value={p.value} min={-1e12} max={1e12} decimals={2} onChange={(value) => setPoint(i, { value }, "value")} />
              </div>
              {!progress && (
                <button
                  type="button"
                  disabled={rows.length <= 1}
                  onClick={() => set({ points: rows.filter((_, j) => j !== i), palette: l.palette.filter((_, j) => j !== i) })}
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted hover:bg-surface-2 disabled:opacity-30"
                  aria-label={`Remove ${p.label || `row ${i + 1}`}`}
                  title="Remove"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          ))}
        </div>
        {!progress && rows.length < MAX_POINTS && (
          <button type="button" onClick={() => set({ points: [...rows, { label: "", value: 0 }] })} className="mt-2 flex h-8 w-full items-center justify-center gap-1.5 rounded-md text-xs font-semibold text-muted ring-1 ring-line ring-inset hover:text-ink">
            <Plus size={14} /> Add a row
          </button>
        )}
      </Group>

      <Group title="Numbers">
        <div className="grid grid-cols-2 gap-2">
          <Field label="Before">
            <input value={l.prefix} placeholder="₦, $, £" onChange={(e) => set({ prefix: e.target.value.slice(0, 8) }, "prefix")} className={INPUT} />
          </Field>
          <Field label="After">
            <input value={l.suffix} placeholder="%, people" onChange={(e) => set({ suffix: e.target.value.slice(0, 16) }, "suffix")} className={INPUT} />
          </Field>
        </div>
        <label className="mt-2.5 flex items-center gap-2 text-[13px]">
          <input type="checkbox" checked={l.showValues} onChange={(e) => set({ showValues: e.target.checked })} className="h-4 w-4 accent-[var(--accent-fill)]" />
          Show the numbers on the chart
        </label>
      </Group>

      <Group title="Words">
        <select value={l.font} onChange={(e) => set({ font: e.target.value as CanvasFont })} aria-label="Font" className={INPUT}>
          {CANVAS_FONTS.map((k) => (
            <option key={k} value={k}>
              {FONTS.find((f) => f.key === k)?.label ?? k}
            </option>
          ))}
        </select>
        <Field label="Colour" className="mt-2">
          <ColourField value={l.color} onChange={(color) => set({ color }, "color")} />
        </Field>
      </Group>
    </>
  );
}

export function Slider({ value, min, max, step, onChange }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return <input type="range" value={value} min={min} max={max} step={step} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[#111]" />;
}

export function ColourField({ value, onChange, allowNone = false }: { value: string; onChange: (v: string) => void; allowNone?: boolean }) {
  const none = value === "transparent";
  return (
    <div className="flex items-center gap-2">
      <label className="relative h-8 w-8 shrink-0 cursor-pointer overflow-hidden rounded-md ring-1 ring-line" style={{ background: none ? "repeating-conic-gradient(#ddd 0 25%, #fff 0 50%) 0 0 / 10px 10px" : value }}>
        <input type="color" value={none ? "#ffffff" : value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Colour" />
      </label>
      <span className="font-mono text-[12px] text-muted uppercase">{none ? "None" : value}</span>
      {allowNone && !none && (
        <button type="button" onClick={() => onChange("transparent")} className="ml-auto grid h-7 w-7 place-items-center rounded-md text-muted hover:bg-surface-2" aria-label="None" title="None">
          <X size={14} />
        </button>
      )}
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: [T, ReactNode][]; onChange: (v: T) => void }) {
  return (
    <div className="flex h-8 rounded-md bg-surface-2 p-0.5">
      {options.map(([v, label]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)} className={`flex min-w-0 flex-1 items-center justify-center rounded-[5px] text-xs font-semibold transition ${value === v ? "bg-bg text-ink shadow-card" : "text-muted hover:text-ink"}`}>
          {label}
        </button>
      ))}
    </div>
  );
}


