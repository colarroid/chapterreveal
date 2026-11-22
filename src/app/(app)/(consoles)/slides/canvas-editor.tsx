"use client";

import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Check,
  ChevronDown,
  Circle,
  Copy,
  Eye,
  EyeOff,
  Film,
  ImagePlus,
  Lock,
  Redo2,
  Square,
  TimerIcon,
  Trash2,
  Type,
  Undo2,
  Unlock,
  X,
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { CanvasView, layerStyle } from "@/components/canvas-view";
import { FONTS } from "@/lib/display/theme";
import {
  addLayer,
  arrange,
  hasContent,
  titleAndText,
  DEFAULT_TRANSITION,
  MAX_NOTES,
  SPEEDS,
  TRANSITIONS,
  type TransitionEffect,
  newCountdown,
  countdownWithWords,
  CANVAS_FONTS,
  canvasFileIds,
  CANVAS_H,
  CANVAS_W,
  duplicateLayer,
  newImage,
  newShape,
  newText,
  removeLayer,
  snapMove,
  updateLayer,
  WEIGHTS,
  type Arrange,
  type CanvasDoc,
  type CanvasFont,
  type Layer,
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
  | { kind: "move"; id: string; x0: number; y0: number; start: Layer; before: CanvasDoc }
  | { kind: "resize"; id: string; handle: Handle; x0: number; y0: number; start: Layer; before: CanvasDoc }
  | { kind: "rotate"; id: string; cx: number; cy: number; before: CanvasDoc };

export type Uploaded = { url: string; public_id: string };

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
}) {
  // The page as it was when the editor opened: later saves change the slide, not this.
  const [initial] = useState(opened);
  const [initialTitle] = useState(openedTitle);
  const [doc, setDoc] = useState(initial);
  const [title, setTitle] = useState(initialTitle);
  const [past, setPast] = useState<CanvasDoc[]>([]);
  const [future, setFuture] = useState<CanvasDoc[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [typing, setTyping] = useState<string | null>(null);
  const [guides, setGuides] = useState<{ v: number[]; h: number[] }>({ v: [], h: [] });
  const [busy, setBusy] = useState<"uploading" | null>(null);
  /** How far a picture's upload has got, 0 to 1, shown on the page. */
  const [progress, setProgress] = useState(0);
  const [notesOpen, setNotesOpen] = useState(true);
  /** Bumped to play the page's transition in the editor. */
  const [replay, setReplay] = useState(0);
  const [status, setStatus] = useState<"saved" | "saving" | "failed" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const page = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const last = useRef<{ key: string; at: number } | null>(null);
  // The page as it is this moment (state lags a render behind): kept with every change.
  const docRef = useRef(initial);
  const put = useCallback((next: CanvasDoc) => {
    docRef.current = next;
    setDoc(next);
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
  function openMenu(e: React.MouseEvent, id: string | undefined) {
    e.preventDefault();
    const l = doc.layers.find((x) => x.id === id);
    if (!l) return setMenu(null);
    setSelected(l.id);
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
    setTyping(null);
    if (!hit) {
      setSelected(null);
      return;
    }
    e.preventDefault();
    setSelected(hit.id);
    drag.current = { kind: "move", id: hit.id, x0: e.clientX, y0: e.clientY, start: hit, before: doc };
  }

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = drag.current;
      if (!d || !page.current) return;
      const { scale } = toPage();
      const cur = docRef.current;
      if (d.kind === "move") {
        let x = d.start.x + (e.clientX - d.x0) / scale;
        let y = d.start.y + (e.clientY - d.y0) / scale;
        if (!e.altKey) {
          const s = snapMove({ x, y, w: d.start.w, h: d.start.h }, cur.layers.filter((l) => l.id !== d.id && !l.hidden));
          x = s.x;
          y = s.y;
          setGuides(s.guides);
        } else setGuides({ v: [], h: [] });
        put(updateLayer(cur, d.id, { x: Math.round(x), y: Math.round(y) }));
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
      setGuides({ v: [], h: [] });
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
  function onKeyDown(e: React.KeyboardEvent) {
    // Nothing here reaches the console behind (its keys put things on screen).
    e.stopPropagation();
    const t = e.target as HTMLElement;
    const inField = !!t.closest("input, textarea, select, [contenteditable]");
    const mod = e.ctrlKey || e.metaKey;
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
      if (typing) setTyping(null);
      else if (selected) setSelected(null);
      return;
    }
    if (inField || !layer) return;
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

  // While words are being typed, the page draws them in the box being typed in, not under it.
  const shown = typing ? { ...doc, layers: doc.layers.map((l) => (l.id === typing ? { ...l, hidden: true } : l)) } : doc;
  const typed = typing ? (doc.layers.find((l) => l.id === typing) as TextLayer | undefined) : undefined;

  return (
    <div ref={root} role="region" aria-label="Design slide" tabIndex={-1} onKeyDown={onKeyDown} className="flex min-h-0 flex-1 flex-col gap-3 outline-none">
      {/* The toolbar */}
      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        <input
          value={title}
          onChange={(e) => rename(e.target.value.slice(0, 120))}
          placeholder="Untitled"
          aria-label="Slide name"
          className="h-9 w-56 rounded-full bg-surface-2 px-4 text-sm font-semibold outline-none placeholder:text-faint focus-visible:ring-2 focus-visible:ring-ink/70"
        />
        <span className="mx-1 h-6 w-px bg-line" />
        <Tool label="Text" onClick={addText}>
          <Type size={16} /> Text
        </Tool>
        <Tool label="Picture" onClick={() => pictureInput.current?.click()} disabled={busy === "uploading"}>
          <ImagePlus size={16} /> {busy === "uploading" ? "Uploading…" : "Picture"}
        </Tool>
        <Tool label="Countdown" onClick={addCountdown}>
          <TimerIcon size={16} />
        </Tool>
        <Tool label="Rectangle" onClick={() => add(newShape("rect"))}>
          <Square size={16} />
        </Tool>
        <Tool label="Circle" onClick={() => add(newShape("ellipse"))}>
          <Circle size={16} />
        </Tool>
        <span className="mx-1 h-6 w-px bg-line" />
        <Tool label="Undo (Ctrl+Z)" onClick={undo} disabled={!past.length}>
          <Undo2 size={16} />
        </Tool>
        <Tool label="Redo (Ctrl+Shift+Z)" onClick={redo} disabled={!future.length}>
          <Redo2 size={16} />
        </Tool>
        <div className="ml-auto flex min-w-0 items-center gap-2 pl-2 text-xs">
          {error ? (
            <span className="truncate font-semibold text-negative" title={error}>
              {error}
            </span>
          ) : status === "saving" ? (
            <span className="text-muted">Saving…</span>
          ) : status === "saved" ? (
            <span className="inline-flex items-center gap-1 text-muted">
              <Check size={13} /> Saved
            </span>
          ) : null}
        </div>
        <input ref={pictureInput} type="file" accept="image/*" hidden onChange={(e) => void uploadPicture(e.target.files?.[0], "layer").finally(() => (e.target.value = ""))} />
        <input ref={backgroundInput} type="file" accept="image/*" hidden onChange={(e) => void uploadPicture(e.target.files?.[0], "background").finally(() => (e.target.value = ""))} />
      </div>

      <div className="flex min-h-0 flex-1 gap-3">
        {/* The page */}
        <div className="relative min-w-0 flex-1 rounded-lg bg-surface-2 p-5" onPointerDown={(e) => e.target === e.currentTarget && (setSelected(null), setTyping(null))}>
          <div
            className="relative h-full w-full touch-none select-none"
            onPointerDown={onPagePointerDown}
            onContextMenu={(e) => {
              const id = (e.target as HTMLElement).closest<HTMLElement>("[data-layer]")?.dataset.layer;
              const l = doc.layers.find((x) => x.id === id && !x.locked);
              openMenu(e, l?.id);
            }}
            onDoubleClick={(e) => {
            const id = (e.target as HTMLElement).closest<HTMLElement>("[data-layer]")?.dataset.layer;
            const l = doc.layers.find((x) => x.id === id);
            if (l?.type === "text" && !l.locked) {
              setSelected(l.id);
              setTyping(l.id);
            }
          }}>
            <div
              key={replay}
              className="absolute inset-0"
              style={replay && (doc.transition ?? DEFAULT_TRANSITION).effect !== "none" ? { animation: `canvas-in-${(doc.transition ?? DEFAULT_TRANSITION).effect} ${SPEEDS[(doc.transition ?? DEFAULT_TRANSITION).speed]}ms ease-out both` } : undefined}
            >
            <CanvasView doc={shown} pageRef={page} letterbox={false} pageClassName="rounded-[8px] shadow-card ring-1 ring-line">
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
              {typed && <TypingBox layer={typed} onChange={(text) => change(typed.id, { text }, "text")} onDone={() => setTyping(null)} />}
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

        {/* Settings (the selected layer's, or the page's), or the layers */}
        <aside className="flex w-64 shrink-0 flex-col overflow-hidden">
          <div className="mb-3 flex rounded-full bg-surface-2 p-0.5">
            {(["settings", "layers"] as const).map((t) => (
              <button key={t} type="button" onClick={() => setPanel(t)} className={`h-8 flex-1 rounded-full text-xs font-bold ${panel === t ? "bg-bg shadow-card" : "text-muted hover:text-ink"}`}>
                {t === "settings" ? (layer ? "Selected" : "Page") : `Layers${doc.layers.length ? ` · ${doc.layers.length}` : ""}`}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          {panel === "layers" ? (
            <div className="flex flex-col gap-1">
          {doc.layers.length === 0 && <p className="px-1 text-sm text-faint">Nothing on the page yet.</p>}
          {[...doc.layers].reverse().map((l) => (
            <div
              key={l.id}
              className={`group flex h-9 items-center gap-2 rounded-lg pr-1 pl-2.5 text-sm ${l.id === selected ? "bg-ink text-bg" : "hover:bg-surface-2"}`}
            >
              <button type="button" onClick={() => setSelected(l.id)} onContextMenu={(e) => openMenu(e, l.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                <LayerIcon layer={l} />
                <span className={`truncate ${l.hidden ? "opacity-50" : ""}`}>{layerName(l)}</span>
              </button>
              <button type="button" aria-label={l.hidden ? "Show" : "Hide"} title={l.hidden ? "Show" : "Hide"} onClick={() => change(l.id, { hidden: !l.hidden })} className="grid h-7 w-7 place-items-center rounded-md opacity-60 hover:opacity-100">
                {l.hidden ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
              <button type="button" aria-label={l.locked ? "Unlock" : "Lock"} title={l.locked ? "Unlock" : "Lock in place"} onClick={() => change(l.id, { locked: !l.locked })} className="grid h-7 w-7 place-items-center rounded-md opacity-60 hover:opacity-100">
                {l.locked ? <Lock size={14} /> : <Unlock size={14} />}
              </button>
            </div>
          ))}
            </div>
          ) : layer ? (
            <LayerSettings
              layer={layer}
              change={(c, key) => change(layer.id, c, key)}
              arrange={(how: Arrange) => commit(arrange(doc, layer.id, how))}
              duplicate={() => {
                const d = duplicateLayer(doc, layer.id);
                commit(d.doc);
                if (d.id) setSelected(d.id);
              }}
              remove={() => {
                commit(removeLayer(doc, layer.id));
                setSelected(null);
              }}
            />
          ) : (
            <Section title="Page">
              <Row label="Colour">
                <ColourField value={doc.background.color} onChange={(color) => commit({ ...doc, background: { ...doc.background, color } }, "bg-colour")} />
              </Row>
              <Row label="Picture">
                <div className="flex gap-2">
                  <button type="button" onClick={() => backgroundInput.current?.click()} className="h-8 rounded-full bg-surface-2 px-3 text-xs font-bold hover:bg-surface-3">
                    {doc.background.image ? "Change" : "Add"}
                  </button>
                  {doc.background.image && (
                    <button type="button" onClick={() => commit({ ...doc, background: { color: doc.background.color, dim: doc.background.dim } })} className="h-8 rounded-full px-3 text-xs font-bold text-muted hover:bg-surface-2">
                      Remove
                    </button>
                  )}
                </div>
              </Row>
              {doc.background.image && (
                <Row label="Darken">
                  <Slider value={doc.background.dim} min={0} max={0.9} step={0.05} onChange={(dim) => commit({ ...doc, background: { ...doc.background, dim } }, "bg-dim")} />
                </Row>
              )}
              <p className="mt-5 mb-1 text-xs font-bold tracking-wide text-muted uppercase">Transition</p>
              <Row label="Effect">
                <select
                  value={(doc.transition ?? DEFAULT_TRANSITION).effect}
                  onChange={(e) => commit({ ...doc, transition: { ...(doc.transition ?? DEFAULT_TRANSITION), effect: e.target.value as TransitionEffect } })}
                  className="h-8 w-full rounded-lg bg-surface-2 px-2 text-sm"
                >
                  {TRANSITIONS.map((t) => (
                    <option key={t} value={t}>
                      {{ none: "None", fade: "Fade", push: "Push", zoom: "Zoom", wipe: "Wipe" }[t]}
                    </option>
                  ))}
                </select>
              </Row>
              {(doc.transition ?? DEFAULT_TRANSITION).effect !== "none" && (
                <Row label="Speed">
                  <Segmented
                    value={(doc.transition ?? DEFAULT_TRANSITION).speed}
                    options={[
                      ["fast", "Fast"],
                      ["medium", "Medium"],
                      ["slow", "Slow"],
                    ]}
                    onChange={(speed) => commit({ ...doc, transition: { ...(doc.transition ?? DEFAULT_TRANSITION), speed } })}
                  />
                </Row>
              )}
              <button type="button" onClick={() => setReplay((n) => n + 1)} className="mt-2 h-8 rounded-full bg-surface-2 px-3 text-xs font-bold hover:bg-surface-3">
                ▶ Preview transition
              </button>
              <p className="mt-3 text-xs leading-relaxed text-muted">Select a layer to change it. Drag to move, the handles to resize and rotate, double-click words to change them, and right-click for more. It saves as you go.</p>
            </Section>
          )}
          </div>
        </aside>
      </div>

      {/* Speaker notes: for whoever presents it, here in the console, never on a screen. */}
      <section aria-label="Speaker notes" className="shrink-0 rounded-lg bg-surface-2 px-3 py-2">
        <button type="button" onClick={() => setNotesOpen((v) => !v)} aria-expanded={notesOpen} className="flex w-full items-center gap-2 text-left text-sm">
          <span className="font-bold">Speaker notes</span>
          <span className="text-xs text-muted">{doc.notes?.trim() ? "" : "only you see these"}</span>
          <ChevronDown size={15} className={`ml-auto text-muted transition ${notesOpen ? "rotate-180" : ""}`} />
        </button>
        {notesOpen && (
          <textarea
            value={doc.notes ?? ""}
            onChange={(e) => {
              const notes = e.target.value.slice(0, MAX_NOTES);
              const next: CanvasDoc = { ...docRef.current, notes };
              if (!notes) delete next.notes;
              commit(next, "notes");
            }}
            rows={3}
            placeholder="Add speaker notes…"
            aria-label="Speaker notes"
            className="mt-2 block w-full resize-y rounded-lg bg-bg px-3 py-2 text-sm outline-none placeholder:text-faint focus-visible:ring-2 focus-visible:ring-ink/70"
          />
        )}
      </section>

      {footer}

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
            const d = duplicateLayer(docRef.current, menu.id);
            commit(d.doc);
            if (d.id) setSelected(d.id);
          }}
          onDelete={() => {
            commit(removeLayer(docRef.current, menu.id));
            setSelected(null);
          }}
        />
      )}
    </div>
  );
}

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
      <button type="button" role="menuitem" className={`${item} text-negative`} onClick={run(onDelete)}>
        <Trash2 size={15} /> Delete <span className="ml-auto text-xs text-faint">Del</span>
      </button>
    </div>
  );
}

/** Words being typed: a box over the layer, in the layer's own look. */
function TypingBox({ layer: l, onChange, onDone }: { layer: TextLayer; onChange: (text: string) => void; onDone: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.select();
  }, []);
  const font = FONTS.find((f) => f.key === l.font) ?? FONTS[0];
  return (
    <div className="absolute flex flex-col" style={{ ...layerStyle(l), justifyContent: l.valign === "top" ? "flex-start" : l.valign === "bottom" ? "flex-end" : "center" }}>
      <textarea
        ref={ref}
        value={l.text}
        onChange={(e) => onChange(e.target.value.slice(0, 2000))}
        onBlur={onDone}
        rows={Math.max(1, l.text.split("\n").length)}
        className="block w-full resize-none overflow-hidden bg-transparent outline-2 outline-[#2f7cf6]"
        style={{
          textAlign: l.align,
          color: l.color,
          fontFamily: font.family,
          fontWeight: l.weight,
          fontStyle: l.italic ? "italic" : undefined,
          textTransform: l.uppercase ? "uppercase" : undefined,
          fontSize: `${((l.size / CANVAS_W) * 100).toFixed(4)}cqw`,
          lineHeight: l.lineHeight,
          letterSpacing: l.letterSpacing ? `${l.letterSpacing}em` : undefined,
          caretColor: l.color,
        }}
      />
    </div>
  );
}

function LayerSettings({
  layer: l,
  change,
  arrange,
  duplicate,
  remove,
}: {
  layer: Layer;
  change: (c: Partial<Layer>, key?: string) => void;
  arrange: (how: Arrange) => void;
  duplicate: () => void;
  remove: () => void;
}) {
  return (
    <>
      {l.type === "countdown" && (
        <Section title="Countdown">
          <Segmented
            value={l.mode}
            options={[
              ["at", "To a time"],
              ["in", "For minutes"],
            ]}
            onChange={(mode) => change({ mode } as Partial<Layer>)}
          />
          {l.mode === "at" ? (
            <Row label="Counts to">
              <input
                type="time"
                value={l.time}
                onChange={(e) => /^\d{2}:\d{2}$/.test(e.target.value) && change({ time: e.target.value } as Partial<Layer>, "time")}
                className="h-8 w-full rounded-lg bg-surface-2 px-2 text-sm tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ink/70"
              />
            </Row>
          ) : (
            <Row label="Minutes">
              <NumberField value={l.minutes} min={1} max={600} onChange={(minutes) => change({ minutes: Math.round(minutes) } as Partial<Layer>, "minutes")} />
            </Row>
          )}
          <Row label="At zero">
            <input
              value={l.after}
              placeholder="0:00"
              onChange={(e) => change({ after: e.target.value.slice(0, 120) } as Partial<Layer>, "after")}
              className="h-8 w-full rounded-lg bg-surface-2 px-2.5 text-sm outline-none placeholder:text-faint focus-visible:ring-2 focus-visible:ring-ink/70"
            />
          </Row>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            {l.mode === "at" ? `Counts down to ${l.time} as it goes up (to tomorrow's once today's is long past).` : `Counts down ${l.minutes} minute${l.minutes === 1 ? "" : "s"} from when it goes up.`}
          </p>
        </Section>
      )}
      {(l.type === "text" || l.type === "countdown") && (
        <Section title={l.type === "countdown" ? "Look" : "Text"}>
          {l.type === "text" && (
            <textarea
              value={l.text}
              onChange={(e) => change({ text: e.target.value.slice(0, 2000) } as Partial<Layer>, "text")}
              rows={3}
              aria-label="Words"
              className="mb-3 block w-full resize-y rounded-lg bg-surface-2 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ink/70"
            />
          )}
          <Row label="Font">
            <select value={l.font} onChange={(e) => change({ font: e.target.value as CanvasFont } as Partial<Layer>)} className="h-8 w-full rounded-lg bg-surface-2 px-2 text-sm">
              {CANVAS_FONTS.map((k) => (
                <option key={k} value={k}>
                  {FONTS.find((f) => f.key === k)?.label ?? k}
                </option>
              ))}
            </select>
          </Row>
          <Row label="Size">
            <NumberField value={l.size} min={8} max={600} onChange={(size) => change({ size } as Partial<Layer>, "size")} />
          </Row>
          <Row label="Weight">
            <select value={l.weight} onChange={(e) => change({ weight: Number(e.target.value) as Weight } as Partial<Layer>)} className="h-8 w-full rounded-lg bg-surface-2 px-2 text-sm">
              {WEIGHTS.map((w) => (
                <option key={w} value={w}>
                  {{ 400: "Regular", 500: "Medium", 600: "Semibold", 700: "Bold", 800: "Extra bold" }[w]}
                </option>
              ))}
            </select>
          </Row>
          <Row label="Colour">
            <ColourField value={l.color} onChange={(color) => change({ color } as Partial<Layer>, "color")} />
          </Row>
          <Row label="Align">
            <Segmented
              value={l.align}
              options={[
                ["left", <AlignLeft key="l" size={15} />],
                ["center", <AlignCenter key="c" size={15} />],
                ["right", <AlignRight key="r" size={15} />],
              ]}
              onChange={(align) => change({ align } as Partial<Layer>)}
            />
          </Row>
          <Row label="Place">
            <Segmented
              value={l.valign}
              options={[
                ["top", "Top"],
                ["middle", "Middle"],
                ["bottom", "Bottom"],
              ]}
              onChange={(valign) => change({ valign } as Partial<Layer>)}
            />
          </Row>
          <Row label="Line height">
            <Slider value={l.lineHeight} min={0.8} max={2.4} step={0.05} onChange={(lineHeight) => change({ lineHeight } as Partial<Layer>, "lineHeight")} />
          </Row>
          <Row label="Spacing">
            <Slider value={l.letterSpacing} min={-0.05} max={0.6} step={0.01} onChange={(letterSpacing) => change({ letterSpacing } as Partial<Layer>, "letterSpacing")} />
          </Row>
          <div className="mt-2 flex flex-wrap gap-2">
            <Toggle on={l.italic} onClick={() => change({ italic: !l.italic } as Partial<Layer>)}>
              Italic
            </Toggle>
            <Toggle on={l.uppercase} onClick={() => change({ uppercase: !l.uppercase } as Partial<Layer>)}>
              Capitals
            </Toggle>
            <Toggle on={l.shadow} onClick={() => change({ shadow: !l.shadow } as Partial<Layer>)}>
              Shadow
            </Toggle>
          </div>
        </Section>
      )}
      {l.type === "image" && (
        <Section title="Picture">
          <Row label="Fit">
            <Segmented
              value={l.fit}
              options={[
                ["cover", "Fill"],
                ["contain", "Fit"],
              ]}
              onChange={(fit) => change({ fit } as Partial<Layer>)}
            />
          </Row>
          <Row label="Corners">
            <NumberField value={l.radius} min={0} max={1000} onChange={(radius) => change({ radius } as Partial<Layer>, "radius")} />
          </Row>
        </Section>
      )}
      {l.type === "shape" && (
        <Section title={l.shape === "ellipse" ? "Circle" : "Rectangle"}>
          <Row label="Fill">
            <ColourField value={l.fill} allowNone onChange={(fill) => change({ fill } as Partial<Layer>, "fill")} />
          </Row>
          <Row label="Border">
            <ColourField value={l.stroke} allowNone onChange={(stroke) => change({ stroke, strokeWidth: stroke !== "transparent" && l.strokeWidth === 0 ? 8 : l.strokeWidth } as Partial<Layer>, "stroke")} />
          </Row>
          {l.stroke !== "transparent" && (
            <Row label="Border width">
              <NumberField value={l.strokeWidth} min={0} max={200} onChange={(strokeWidth) => change({ strokeWidth } as Partial<Layer>, "strokeWidth")} />
            </Row>
          )}
          {l.shape === "rect" && (
            <Row label="Corners">
              <NumberField value={l.radius} min={0} max={1000} onChange={(radius) => change({ radius } as Partial<Layer>, "radius")} />
            </Row>
          )}
        </Section>
      )}

      <Section title="Position">
        <div className="grid grid-cols-2 gap-2">
          <NumberField label="X" value={l.x} min={-CANVAS_W} max={CANVAS_W * 2} onChange={(x) => change({ x }, "x")} />
          <NumberField label="Y" value={l.y} min={-CANVAS_H} max={CANVAS_H * 2} onChange={(y) => change({ y }, "y")} />
          <NumberField label="W" value={l.w} min={MIN} max={CANVAS_W * 3} onChange={(w) => change({ w }, "w")} />
          <NumberField label="H" value={l.h} min={MIN} max={CANVAS_H * 3} onChange={(h) => change({ h }, "h")} />
          <NumberField label="°" value={l.rotation} min={-360} max={360} onChange={(rotation) => change({ rotation }, "rotation")} />
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <MiniButton label="Centre across" onClick={() => change({ x: Math.round((CANVAS_W - l.w) / 2) })}>
            ↔ Centre
          </MiniButton>
          <MiniButton label="Centre down" onClick={() => change({ y: Math.round((CANVAS_H - l.h) / 2) })}>
            ↕ Centre
          </MiniButton>
          <MiniButton label="Fill the page" onClick={() => change({ x: 0, y: 0, w: CANVAS_W, h: CANVAS_H, rotation: 0 })}>
            Fill page
          </MiniButton>
        </div>
        <Row label="Opacity">
          <Slider value={l.opacity} min={0} max={1} step={0.05} onChange={(opacity) => change({ opacity }, "opacity")} />
        </Row>
      </Section>

      <Section title="Arrange">
        <div className="grid grid-cols-4 gap-2">
          <MiniButton label="Bring to front" onClick={() => arrange("front")}>
            <ArrowUpToLine size={15} />
          </MiniButton>
          <MiniButton label="Bring forward" onClick={() => arrange("forward")}>
            <ArrowUp size={15} />
          </MiniButton>
          <MiniButton label="Send backward" onClick={() => arrange("backward")}>
            <ArrowDown size={15} />
          </MiniButton>
          <MiniButton label="Send to back" onClick={() => arrange("back")}>
            <ArrowDownToLine size={15} />
          </MiniButton>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <MiniButton label="Duplicate (Ctrl+D)" onClick={duplicate}>
            <Copy size={14} /> Duplicate
          </MiniButton>
          <MiniButton label="Delete (Delete)" onClick={remove} danger>
            <Trash2 size={14} /> Delete
          </MiniButton>
        </div>
      </Section>
    </>
  );
}

// ── Small parts ──

function layerName(l: Layer): string {
  if (l.type === "text") return l.text.trim().split("\n")[0] || "Text";
  if (l.type === "countdown") return l.mode === "at" ? `Countdown to ${l.time}` : `Countdown, ${l.minutes} min`;
  if (l.type === "image") return "Picture";
  return l.shape === "ellipse" ? "Circle" : "Rectangle";
}

function LayerIcon({ layer: l }: { layer: Layer }) {
  const Icon = l.type === "text" ? Type : l.type === "countdown" ? TimerIcon : l.type === "image" ? ImagePlus : l.shape === "ellipse" ? Circle : Square;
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
      // Dark on a light page, light on a dark one (the page's colour decides: data-light above).
      className="flex h-24 w-28 flex-col items-center justify-center gap-2 rounded-xl bg-white/10 text-sm font-bold text-white ring-1 ring-white/15 backdrop-blur-sm transition hover:bg-white/20 active:scale-[0.97] in-data-light:bg-black/[0.04] in-data-light:text-ink in-data-light:ring-black/10 in-data-light:hover:bg-black/[0.08]"
    >
      {children}
      {label}
    </button>
  );
}

function Tool({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" title={label} aria-label={label} onClick={onClick} disabled={disabled} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition hover:bg-surface-2 disabled:opacity-40">
      {children}
    </button>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-5">
      <p className="mb-2 text-xs font-bold tracking-wide text-muted uppercase">{title}</p>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mt-2 grid grid-cols-[88px_1fr] items-center gap-2">
      <span className="text-sm text-muted">{label}</span>
      {children}
    </div>
  );
}

function NumberField({ label, value, min, max, onChange }: { label?: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const [text, setText] = useState(String(Math.round(value)));
  const [focused, setFocused] = useState(false);
  const shown = focused ? text : String(Math.round(value));
  return (
    <label className="flex h-8 items-center gap-1.5 rounded-lg bg-surface-2 px-2.5 text-sm focus-within:ring-2 focus-within:ring-ink/70">
      {label && <span className="w-3 shrink-0 text-xs font-bold text-muted">{label}</span>}
      <input
        inputMode="numeric"
        value={shown}
        onFocus={() => {
          setText(String(Math.round(value)));
          setFocused(true);
        }}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value.trim() !== "" && Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
        }}
        className="w-full min-w-0 bg-transparent tabular-nums outline-none"
      />
    </label>
  );
}

function Slider({ value, min, max, step, onChange }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return <input type="range" value={value} min={min} max={max} step={step} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[#111]" />;
}

function ColourField({ value, onChange, allowNone = false }: { value: string; onChange: (v: string) => void; allowNone?: boolean }) {
  const none = value === "transparent";
  return (
    <div className="flex items-center gap-2">
      <label className="relative h-8 w-10 shrink-0 cursor-pointer overflow-hidden rounded-lg ring-1 ring-line" style={{ background: none ? "repeating-conic-gradient(#ddd 0 25%, #fff 0 50%) 0 0 / 10px 10px" : value }}>
        <input type="color" value={none ? "#ffffff" : value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Colour" />
      </label>
      <span className="font-mono text-xs text-muted uppercase">{none ? "None" : value}</span>
      {allowNone && !none && (
        <button type="button" onClick={() => onChange("transparent")} className="ml-auto grid h-7 w-7 place-items-center rounded-md text-muted hover:bg-surface-2" aria-label="None" title="None">
          <X size={14} />
        </button>
      )}
    </div>
  );
}

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: [T, ReactNode][]; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-lg bg-surface-2 p-0.5">
      {options.map(([v, label]) => (
        <button key={v} type="button" onClick={() => onChange(v)} className={`flex h-7 flex-1 items-center justify-center rounded-md text-xs font-semibold ${value === v ? "bg-bg shadow-card" : "text-muted hover:text-ink"}`}>
          {label}
        </button>
      ))}
    </div>
  );
}

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`h-8 rounded-full px-3 text-xs font-bold transition ${on ? "bg-ink text-bg" : "bg-surface-2 hover:bg-surface-3"}`}>
      {children}
    </button>
  );
}

function MiniButton({ label, onClick, danger = false, children }: { label: string; onClick: () => void; danger?: boolean; children: ReactNode }) {
  return (
    <button type="button" title={label} aria-label={label} onClick={onClick} className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-surface-2 px-2 text-xs font-semibold transition hover:bg-surface-3 ${danger ? "text-negative" : ""}`}>
      {children}
    </button>
  );
}
