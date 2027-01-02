"use client";

// The fields and small controls the slide editor's panels (and Announcements) are built from.

import {
Circle, Film,
ImagePlus, QrCode, Square,
TimerIcon,
ChartColumnBig, Type, X,
Shapes
} from "lucide-react";
import { memo, useRef, useState, type ReactNode } from "react";
import { fingerprint, storeVideo, useHasVideo } from "@/lib/slides/device-video";
import { type ChartKind } from "@/lib/slides/chart";
import {
type BuildEffect, htmlWords, type Fit, type Layer,
type VideoLayer
} from "@/lib/slides/canvas";
import { LayerSettingsPanel } from "./editor-panels";

export const MIN = 20;

/** Drawn again only when its layer or the page's clicks change (its actions read the page as it is when used). */
export const LayerSettings = memo(LayerSettingsPanel, (a, b) => a.layer === b.layer && a.clicks === b.clicks);

/** Every small input and select in the panel. */
export const INPUT = "h-9 w-full min-w-0 rounded-lg bg-surface-2 px-2.5 text-[13px] ring-1 ring-line ring-inset outline-none focus-visible:ring-2 focus-visible:ring-ink/70";
/** A box in the panel's style, for a row of its own (a value, a button). */
export const BOX = "flex h-9 min-w-0 items-center rounded-lg bg-surface-2 px-3 ring-1 ring-line ring-inset transition-colors";

/** The ways a picture can sit in its box, as the panel names them. */
export const FIT_OPTIONS: [Fit, string][] = [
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
export function IconAction({ label, onClick, danger = false, boxed = false, children }: { label: string; onClick: () => void; danger?: boolean; boxed?: boolean; children: ReactNode }) {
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
export function IconToggle({ label, on, onClick, children }: { label: string; on: boolean; onClick: () => void; children: ReactNode }) {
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
export function VideoHere({ layer: l }: { layer: VideoLayer }) {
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

export const BUILD_NAMES: Record<BuildEffect, string> = { appear: "Appear", fade: "Fade in", fly: "Fly in", zoom: "Zoom in", wipe: "Wipe" };

export function layerName(l: Layer): string {
  if (l.type === "text") return l.text.trim().split("\n")[0] || "Text";
  if (l.type === "countdown") return l.mode === "at" ? `Countdown to ${l.time}` : `Countdown, ${l.minutes} min`;
  if (l.type === "image") return "Picture";
  if (l.type === "html") return (l.words && htmlWords(l.html).split("\n")[0]) || "Shape";
  if (l.type === "chart") return l.title.trim() || "Chart";
  if (l.type === "video") return "Video";
  if (l.type === "qr") return `QR code · ${l.url.replace(/^https?:\/\/(www\.)?/i, "")}`;
  return l.shape === "ellipse" ? "Circle" : "Rectangle";
}

export function LayerIcon({ layer: l }: { layer: Layer }) {
  const Icon =
    l.type === "text" || (l.type === "html" && l.words) ? Type : l.type === "countdown" ? TimerIcon : l.type === "image" ? ImagePlus : l.type === "html" ? Shapes : l.type === "chart" ? ChartColumnBig : l.type === "video" ? Film : l.type === "qr" ? QrCode : l.shape === "ellipse" ? Circle : Square;
  return <Icon size={14} className="shrink-0 opacity-70" />;
}

export const CHART_NAMES: Record<ChartKind, string> = { column: "Columns", bar: "Bars", line: "Line", pie: "Pie", doughnut: "Doughnut", progress: "Progress to a goal" };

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
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)} className={`flex min-w-0 flex-1 items-center justify-center rounded-5 text-xs font-semibold transition ${value === v ? "bg-bg text-ink shadow-card" : "text-muted hover:text-ink"}`}>
          {label}
        </button>
      ))}
    </div>
  );
}
