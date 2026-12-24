"use client";

// The slide editor's toolbar (add text, a picture, shapes…), its right-click menu, and zoom limits.

import {
ArrowDown,
ArrowDownToLine,
ArrowUp,
ArrowUpToLine, Check, PanelRight, Hand,
MousePointer2,
Circle,
Copy, ImagePlus, Redo2,
Square,
TimerIcon,
ChartColumnBig, Trash2,
Type,
Undo2, ZoomIn,
ZoomOut
} from "lucide-react";
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
type Align, type Arrange,
type CanvasDoc, type Layer, type TextLayer
} from "@/lib/slides/canvas";
import type { Act } from "./canvas-editor";
import { type ReactNode } from "react";

/**
 * What the toolbar and panel do, read when they're used: the parts of the
 * editor drawn apart (memo) take this one, never-changing reference, so they
 * draw again only when what they show changes, not on every change to the page.
 */
export interface EditorActions {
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

/** The tools over the canvas. */
export const EditorTools = memo(function EditorTools({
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
    <div data-overlay className="relative z-10 mx-auto flex max-w-full shrink-0 cursor-auto flex-wrap items-center justify-center gap-1 rounded-2xl bg-surface px-2 max-lg:gap-0 py-1.5 shadow-[var(--shadow-overlay)]">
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
      <span className="mx-1 h-6 w-px bg-line max-lg:hidden" />
      <Tool label="Undo (Ctrl+Z)" onClick={() => act.current?.undo()} disabled={!canUndo}>
        <Undo2 size={16} />
      </Tool>
      <Tool label="Redo (Ctrl+Shift+Z)" onClick={() => act.current?.redo()} disabled={!canRedo}>
        <Redo2 size={16} />
      </Tool>
      <span className="mx-1 h-6 w-px bg-line max-lg:hidden" />
      {/* The arrow selects and moves things; the hand moves the page about (on as soon as it's zoomed in). */}
      <Tool label="Select (V)" onClick={() => act.current?.setTool("select")} pressed={!panMode} disabled={zoom <= 1}>
        <MousePointer2 size={16} />
      </Tool>
      <Tool label={zoom > 1 ? "Pan: drag to move the page (H, or hold Space)" : "Pan: zoom in first"} onClick={() => act.current?.setTool("pan")} pressed={panMode} disabled={zoom <= 1}>
        <Hand size={16} />
      </Tool>
      <span className="mx-1 h-6 w-px bg-line max-lg:hidden" />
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
      <span className="mx-1 h-6 w-px bg-line max-lg:hidden xl:hidden" />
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

/** A layer's right-click menu, where the click was (kept inside the window). */
export function LayerMenu({ x, y, onClose, onArrange, onDuplicate, onDelete }: { x: number; y: number; onClose: () => void; onArrange: (how: Arrange) => void; onDuplicate: () => void; onDelete: () => void }) {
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

/** Zoom, against the page fitted to its space (1). */
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 4;

export function Tool({ label, onClick, disabled, pressed, children }: { label: string; onClick: () => void; disabled?: boolean; /** An on/off tool: on. */ pressed?: boolean; children: ReactNode }) {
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
