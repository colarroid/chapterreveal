"use client";

// The slide editor's toolbar (add text, a picture, shapes…), and the zoom limits.

import {
Check, PanelRight, Hand,
MousePointer2,
Circle,
ImagePlus, QrCode, Redo2,
Square,
TimerIcon,
ChartColumnBig,
Type,
Undo2
} from "lucide-react";
import { memo } from "react";
import {
type Align,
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
  /** Asks for the link (qr-dialog.tsx), then puts its code on the page. */
  addQr: () => void;
  /** Chooses the picture in the middle of a QR code. */
  pickLogo: (id: string) => void;
  undo: () => void;
  redo: () => void;
  setTool: (t: "select" | "pan") => void;
  zoomStep: (dir: 1 | -1) => void;
  zoomTo: (z: number) => void;
  zoomToPicked: () => void;
  setSelected: (id: string | null) => void;
  togglePick: (id: string) => void;
  alignPicked: (how: Align) => void;
  distributePicked: (axis: "x" | "y") => void;
  groupPicked: (on: boolean) => void;
  duplicatePicked: () => void;
  removePicked: () => void;
  setTyping: (id: string | null) => void;
  selectAll: () => void;
  pickUnder: (id: string) => void;
  copyPicked: (cut: boolean) => string | null;
  pasteFromMenu: () => Promise<void>;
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
  closer,
  status,
  drawer,
  onDrawer,
}: {
  act: Act;
  uploading: boolean;
  canUndo: boolean;
  canRedo: boolean;
  panMode: boolean;
  /** Zoomed in past the whole page: there's something to pan. */
  closer: boolean;
  status: "saved" | "saving" | "failed" | null;
  /** Narrow screens: the settings drawer, open or not, and opening or closing it. */
  drawer: boolean;
  onDrawer: (open: boolean) => void;
}) {
  return (
    <div data-overlay className="relative z-10 mx-auto flex max-w-full shrink-0 cursor-auto flex-wrap items-center justify-center gap-1 rounded-2xl bg-surface px-2 max-lg:gap-0 py-1.5 shadow-[var(--shadow-overlay)]">
      <Tool label="Text" letter="T" onClick={() => act.current?.addText()}>
        <Type size={16} /> <span className="max-xl:hidden">Text</span>
      </Tool>
      <Tool label="Picture" letter="I" onClick={() => act.current?.pickPicture()} disabled={uploading}>
        <ImagePlus size={16} /> <span className={uploading ? "" : "max-xl:hidden"}>{uploading ? "Uploading…" : "Picture"}</span>
      </Tool>
      <Tool label="Countdown" letter="C" onClick={() => act.current?.addCountdown()}>
        <TimerIcon size={16} />
      </Tool>
      <Tool label="Rectangle" letter="R" onClick={() => act.current?.addShape("rect")}>
        <Square size={16} />
      </Tool>
      <Tool label="Circle" letter="O" onClick={() => act.current?.addShape("ellipse")}>
        <Circle size={16} />
      </Tool>
      <Tool label="Chart" letter="G" onClick={() => act.current?.addChart()}>
        <ChartColumnBig size={16} />
      </Tool>
      <Tool label="QR code" letter="Q" onClick={() => act.current?.addQr()}>
        <QrCode size={16} />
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
      <Tool label="Select (V)" onClick={() => act.current?.setTool("select")} pressed={!panMode} disabled={!closer}>
        <MousePointer2 size={16} />
      </Tool>
      <Tool label={closer ? "Pan: drag to move the page (H, or hold Space)" : "Pan: zoom in first"} onClick={() => act.current?.setTool("pan")} pressed={panMode} disabled={!closer}>
        <Hand size={16} />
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

/** Zoom, against the page fitted to its space (1). */
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 4;

export function Tool({ label, letter, onClick, disabled, pressed, children }: { label: string; /** The key that does the same. */ letter?: string; onClick: () => void; disabled?: boolean; /** An on/off tool: on. */ pressed?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      title={letter ? `${label} (${letter})` : label}
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition disabled:opacity-40 ${pressed && !disabled ? "bg-ink text-bg" : "hover:bg-surface-2"}`}
    >
      {children}
      {letter && (
        <kbd aria-hidden className="rounded-[4px] px-1 py-0.5 font-mono text-[9px] leading-none font-semibold text-faint ring-1 ring-line hidden @3xl:block">
          {letter}
        </kbd>
      )}
    </button>
  );
}
