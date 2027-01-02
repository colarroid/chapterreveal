"use client";

// What floats over the slide editor's canvas besides the toolbar: the bar by
// what's selected, the zoom in the corner, the list of keys, and the sizes
// and gaps shown while something is dragged.

import { AlignCenter, AlignLeft, AlignRight, Copy, Group as GroupIcon, Italic, Keyboard, Maximize, Maximize2, Minus, Pencil, Plus, ScanSearch, Trash2, Ungroup, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { FONTS } from "@/lib/display/theme";
import { boundsOf, CANVAS_FONTS, CANVAS_H, CANVAS_W, type CanvasFont, type Layer } from "@/lib/slides/canvas";
import { drawnBox, gapsOf, type Box } from "@/lib/slides/placing";
import type { Act } from "./canvas-editor";
import { MAX_ZOOM, MIN_ZOOM } from "./editor-tools";

const FLOAT = "flex items-center gap-0.5 rounded-xl bg-surface p-1 text-ink shadow-[var(--shadow-overlay)]";

function Small({ label, onClick, on, danger = false, disabled = false, children }: { label: string; onClick: () => void; on?: boolean; danger?: boolean; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={on}
      disabled={disabled}
      // The keyboard stays with the canvas: arrows and Delete still act on what's selected.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`inline-flex h-8 min-w-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-1.5 text-[13px] font-semibold transition disabled:opacity-40 ${on ? "bg-surface-3" : "hover:bg-surface-2"} ${danger ? "hover:text-negative-ink" : ""}`}
    >
      {children}
    </button>
  );
}
const Rule = () => <span aria-hidden className="mx-0.5 h-5 w-px shrink-0 bg-line @max-lg:hidden" />;

function Swatch({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const none = value === "transparent";
  return (
    <label title={label} className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-surface-2 focus-within:ring-2 focus-within:ring-ink/70">
      <span className="h-[18px] w-[18px] rounded-md ring-1 ring-ink/25" style={{ background: none ? "repeating-conic-gradient(#999 0 25%, #fff 0 50%) 0 0 / 8px 8px" : value }} />
      <input type="color" aria-label={label} value={none ? "#ffffff" : value} onChange={(e) => onChange(e.target.value)} className="sr-only" />
    </label>
  );
}

const ALIGNS = ["left", "center", "right"] as const;
const ALIGN_ICONS = { left: AlignLeft, center: AlignCenter, right: AlignRight };

/** How far the bar sits from what's selected (the turning handle is above it), and from the canvas's edges. */
const ABOVE = 46;
const BELOW = 14;
const EDGE = 8;

/**
 * By what's selected: the settings used most, and copy and delete. Above it,
 * or below when there's no room, always inside the canvas's own space.
 */
export function SelectionBar({ layers, act, page, stage }: { layers: Layer[]; act: Act; page: RefObject<HTMLDivElement | null>; stage: RefObject<HTMLDivElement | null> }) {
  const bar = useRef<HTMLDivElement>(null);
  const spot = useRef(() => {});
  // Placed straight onto the element after each draw (moved, zoomed, panned), and as the window changes.
  useLayoutEffect(() => {
    spot.current = () => {
      const el = bar.current;
      const p = page.current?.getBoundingClientRect();
      const s = stage.current?.getBoundingClientRect();
      const home = el?.offsetParent?.getBoundingClientRect();
      if (!el || !p || !s || !home) return;
      const k = p.width / CANVAS_W;
      const b = boundsOf(layers.map(drawnBox));
      const top = p.top + b.y * k;
      const bottom = top + b.h * k;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      let y = top - ABOVE - h;
      if (y < s.top) y = bottom + BELOW;
      // No room either side: along the edge of the canvas where it covers less of it.
      if (y + h > s.bottom) y = top - s.top > s.bottom - bottom ? s.top : s.bottom - h;
      const x = Math.max(s.left + EDGE, Math.min(s.right - EDGE - w, p.left + (b.x + b.w / 2) * k - w / 2));
      el.style.left = `${Math.round(x - home.left)}px`;
      el.style.top = `${Math.round(y - home.top)}px`;
    };
    spot.current();
  });
  useEffect(() => {
    if (!page.current) return;
    const watch = new ResizeObserver(() => spot.current());
    watch.observe(page.current);
    return () => watch.disconnect();
  }, [page]);

  const l = layers.length === 1 ? layers[0] : null;
  const set = (c: Record<string, unknown>, key?: string) => l && act.current?.change(l.id, c as Partial<Layer>, key);
  const grouped = !l && !!layers[0]?.group && layers.every((x) => x.group === layers[0].group);
  // An imported text shown exactly as designed takes no look of its own until it's edited.
  const words = l && (l.type === "countdown" || (l.type === "text" && !l.picture)) ? l : null;
  const imported = l && ((l.type === "text" && l.picture) || (l.type === "html" && l.words)) ? l : null;
  const NextAlign = words ? ALIGN_ICONS[words.align] : null;
  const size = (by: number) => words && set({ size: Math.max(8, Math.min(600, words.size + by)) }, "size");
  return (
    <div ref={bar} data-overlay role="toolbar" aria-label="What's selected" className={`${FLOAT} absolute z-10 w-max max-w-[calc(100%-1rem)] cursor-auto flex-wrap justify-center @max-lg:gap-0`}>
      {words && NextAlign && (
        <>
          <select aria-label="Font" title="Font" value={words.font} onChange={(e) => set({ font: e.target.value as CanvasFont })} className="hidden h-8 w-[146px] min-w-0 @lg:block rounded-lg bg-transparent px-1.5 text-[13px] font-semibold outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ink/70">
            {CANVAS_FONTS.map((k) => (
              <option key={k} value={k}>
                {FONTS.find((f) => f.key === k)?.label ?? k}
              </option>
            ))}
          </select>
          <Rule />
          <Small label="Smaller" onClick={() => size(-4)}>
            <Minus size={14} />
          </Small>
          <span className="min-w-8 text-center text-[13px] font-semibold tabular-nums" title="Text size">
            {Math.round(words.size)}
          </span>
          <Small label="Larger" onClick={() => size(4)}>
            <Plus size={14} />
          </Small>
          <Rule />
          <Swatch label="Text colour" value={words.color} onChange={(color) => set({ color }, "color")} />
          <Small label="Bold" on={words.weight >= 600} onClick={() => set({ weight: words.weight >= 600 ? 400 : 700 })}>
            <span className="font-extrabold">B</span>
          </Small>
          <span className="contents @max-lg:hidden">
            <Small label="Italic" on={words.italic} onClick={() => set({ italic: !words.italic })}>
              <Italic size={14} />
            </Small>
          </span>
          <Small label={`Aligned ${words.align === "center" ? "to the centre" : words.align}: click to change`} onClick={() => set({ align: ALIGNS[(ALIGNS.indexOf(words.align) + 1) % 3] })}>
            <NextAlign size={15} />
          </Small>
          <Rule />
        </>
      )}
      {imported && (
        <>
          <Small label="Edit the words" onClick={() => (imported.type === "text" ? void act.current?.editWords(imported) : act.current?.setTyping(imported.id))}>
            <Pencil size={14} /> Edit words
          </Small>
          <Rule />
        </>
      )}
      {l?.type === "shape" && (
        <>
          <Swatch label="Fill colour" value={l.fill} onChange={(fill) => set({ fill }, "fill")} />
          <Rule />
        </>
      )}
      {l?.type === "chart" && (
        <>
          <Swatch label="Colour of its words" value={l.color} onChange={(color) => set({ color }, "color")} />
          <Rule />
        </>
      )}
      {l?.type === "qr" && (
        <>
          <Swatch label="Colour of the code" value={l.color} onChange={(color) => set({ color }, "color")} />
          <Rule />
        </>
      )}
      {(l?.type === "image" || l?.type === "video") && (
        <>
          <Small label="Fill the page" onClick={() => set({ x: 0, y: 0, w: CANVAS_W, h: CANVAS_H, rotation: 0 })}>
            <Maximize2 size={14} /> Fill page
          </Small>
          <Rule />
        </>
      )}
      {!l && (
        <>
          <Small label={grouped ? "Ungroup (Ctrl+Shift+G)" : "Group (Ctrl+G)"} onClick={() => act.current?.groupPicked(!grouped)}>
            {grouped ? <Ungroup size={15} /> : <GroupIcon size={15} />} {grouped ? "Ungroup" : "Group"}
          </Small>
          <Rule />
        </>
      )}
      <Small label="Duplicate (Ctrl+D)" onClick={() => act.current?.duplicatePicked()}>
        <Copy size={15} />
      </Small>
      <Small label="Delete (Del)" danger onClick={() => act.current?.removePicked()}>
        <Trash2 size={15} />
      </Small>
    </div>
  );
}

/** The zoom, in the canvas's bottom corner, and the keys. */
export function CornerTools({ act, zoom, picked, onKeys }: { act: Act; zoom: number; /** Whether something is, to zoom to. */ picked: boolean; onKeys: () => void }) {
  return (
    <div data-overlay role="toolbar" aria-label="Zoom" className={`${FLOAT} cursor-auto`}>
      <Small label="Zoom out (Ctrl −)" onClick={() => act.current?.zoomStep(-1)} disabled={zoom <= MIN_ZOOM}>
        <Minus size={14} />
      </Small>
      <span className="min-w-11 text-center text-xs font-semibold tabular-nums" title="Ctrl or Cmd and scroll zooms where the mouse is">
        {Math.round(zoom * 100)}%
      </span>
      <Small label="Zoom in (Ctrl +)" onClick={() => act.current?.zoomStep(1)} disabled={zoom >= MAX_ZOOM}>
        <Plus size={14} />
      </Small>
      <Rule />
      <Small label="Fit the whole slide (Shift 1)" onClick={() => act.current?.zoomTo(1)} disabled={zoom === 1}>
        <Maximize size={15} />
      </Small>
      <Small label="Zoom to what's selected (Shift 2)" onClick={() => act.current?.zoomToPicked()} disabled={!picked}>
        <ScanSearch size={15} />
      </Small>
      <Rule />
      <Small label="Keyboard shortcuts (?)" onClick={onKeys}>
        <Keyboard size={15} />
      </Small>
    </div>
  );
}

const KEYS: [string, [string, string][]][] = [
  [
    "Add",
    [
      ["Text", "T"],
      ["Picture", "I"],
      ["Countdown", "C"],
      ["Rectangle", "R"],
      ["Circle", "O"],
      ["Chart", "G"],
      ["QR code", "Q"],
    ],
  ],
  [
    "Edit",
    [
      ["Copy, cut, paste", "Ctrl C  X  V"],
      ["Duplicate", "Ctrl D"],
      ["Undo", "Ctrl Z"],
      ["Redo", "Ctrl Shift Z"],
      ["Delete", "Del"],
      ["Change words", "Double-click"],
    ],
  ],
  [
    "Select",
    [
      ["Pick several", "Shift click"],
      ["Pick what's underneath", "Alt click"],
      ["Select all", "Ctrl A"],
      ["Group", "Ctrl G"],
      ["Ungroup", "Ctrl Shift G"],
      ["Let go", "Esc"],
    ],
  ],
  [
    "Move and resize",
    [
      ["Nudge", "Arrows"],
      ["Nudge further", "Shift arrows"],
      ["Move without snapping", "Alt drag"],
      ["Keep the shape", "Shift resize"],
      ["Turn in steps", "Shift turn"],
    ],
  ],
  [
    "View",
    [
      ["Zoom", "Ctrl scroll"],
      ["Fit the slide", "Shift 1"],
      ["Zoom to what's selected", "Shift 2"],
      ["Move about", "Space drag"],
      ["This list", "?"],
    ],
  ],
];

/** Every key the canvas knows, over it (Esc, ? or a click away closes it). */
export function KeysCard({ onClose }: { onClose: () => void }) {
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => card.current?.focus(), []);
  return (
    <div data-overlay className="absolute inset-0 z-20 grid cursor-auto place-items-center bg-black/40 p-3" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={card} role="dialog" aria-label="Keyboard shortcuts" tabIndex={-1} className="outline-none max-h-full w-full max-w-[620px] overflow-y-auto rounded-2xl bg-surface p-5 text-ink shadow-[var(--shadow-overlay)]">
        <div className="mb-4 flex items-center justify-between">
          <p className="text-sm font-bold">Keyboard shortcuts</p>
          <button type="button" onClick={onClose} aria-label="Close" title="Close (Esc)" className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink">
            <X size={15} />
          </button>
        </div>
        <div className="gap-x-8 sm:columns-2">
          {KEYS.map(([title, keys]) => (
            <section key={title} className="mb-4 break-inside-avoid">
              <p className="mb-1.5 text-xs font-semibold text-muted">{title}</p>
              <dl>
                {keys.map(([what, key]) => (
                  <div key={what} className="flex h-7 items-center justify-between gap-3 text-[13px]">
                    <dt className="min-w-0 truncate">{what}</dt>
                    <dd>
                      <kbd className="rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] whitespace-pre ring-1 ring-line">{key}</kbd>
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        <p className="text-xs text-muted">On a Mac, use Cmd where it says Ctrl.</p>
      </div>
    </div>
  );
}

/** While something is dragged: its size, or its turn, under it; moved, the gaps round it (even ones filled in). */
export function DragReadout({ doing, layers, others }: { doing: "move" | "resize" | "rotate"; layers: Layer[]; others: Box[] }) {
  if (!layers.length) return null;
  const b = boundsOf(layers.map(drawnBox));
  const across = (v: number) => `${(v / CANVAS_W) * 100}%`;
  const down = (v: number) => `${(v / CANVAS_H) * 100}%`;
  if (doing !== "move")
    return (
      <div className="pointer-events-none absolute z-10 mt-2.5 -translate-x-1/2 rounded-md bg-[#2f7cf6] px-2 py-1 text-[11px] leading-none font-semibold whitespace-nowrap text-white tabular-nums" style={{ left: across(b.x + b.w / 2), top: down(b.y + b.h) }}>
        {doing === "rotate" ? `${Math.round(layers[0].rotation)}°` : `${Math.round(layers[0].w)} × ${Math.round(layers[0].h)}`}
      </div>
    );
  return (
    <>
      {gapsOf(b, others).map((g) => {
        const x = g.axis === "x";
        return (
          <div
            key={`${g.axis}${g.from}`}
            className={`pointer-events-none absolute z-10 ${x ? "h-px -translate-y-1/2" : "w-px -translate-x-1/2"} ${g.even ? "bg-[#ff2d87]" : "bg-[#ff2d87]/45"}`}
            style={x ? { left: across(g.from), width: across(g.to - g.from), top: down(g.at) } : { top: down(g.from), height: down(g.to - g.from), left: across(g.at) }}
          >
            {g.to - g.from >= 30 && (
              <span className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-[5px] px-1.5 py-[3px] text-[10px] leading-none font-semibold tabular-nums ${g.even ? "bg-[#ff2d87] text-white" : "bg-black/70 text-white"}`}>{Math.round(g.to - g.from)}</span>
            )}
          </div>
        );
      })}
    </>
  );
}
