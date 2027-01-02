"use client";

// The slide editor's side panel: the page's settings and each layer's (text, picture, chart…).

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
Group as GroupIcon, Layers2,
Ungroup, Copy,
Eye,
EyeOff, Italic,
Lock,
Maximize2,
Play, Plus,
Trash2, Unlock,
X
} from "lucide-react";
import { memo, useCallback, useDeferredValue, useEffect, useRef, useState, type ReactNode } from "react";
import { CHART_KINDS, CHART_PALETTE, MAX_POINTS, type ChartKind, type ChartPoint } from "@/lib/slides/chart";
import { FONTS } from "@/lib/display/theme";
import {
type Align,
arrange, DEFAULT_TRANSITION, TRANSITIONS,
type TransitionEffect,
type TransitionSpeed, CANVAS_FONTS, CANVAS_H,
CANVAS_W,
duplicateLayer, type ChartLayer,
BUILD_EFFECTS,
BUILD_FROM,
MAX_STEPS,
pageSteps,
paragraphsOf,
type BuildEffect,
type BuildFrom, removeLayer, htmlWords, rebaseMarks,
scaleFontSizes, WEIGHTS,
type Arrange,
type CanvasDoc, type CanvasFont,
type Layer, type Weight
} from "@/lib/slides/canvas";
import type { Act } from "./canvas-editor";
import { QrSettings } from "./editor-qr";
import { IconAction, Group, BOX, LayerIcon, layerName, LayerSettings, Field, ColourField, FIT_OPTIONS, INPUT, Segmented, IconToggle, VideoHere, MIN, Slider, BUILD_NAMES, CHART_NAMES } from "./editor-fields";

/** Several layers picked: line them up, space them out, group them, copy or delete them together. */
export function SeveralSettings({ doc, picked, act }: { doc: CanvasDoc; picked: string[]; act: Act }) {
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
export const SidePanel = memo(function SidePanel({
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
          pickLogo={(id) => act.current?.pickLogo(id)}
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
              <ColourField value={doc.background.color} onChange={(color) => act.current?.commit({ ...doc, background: { ...doc.background, color, gradient: undefined } }, "bg-colour")} />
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
                  <label className="relative h-5 w-5 shrink-0 cursor-pointer overflow-hidden rounded-5 ring-1 ring-white/15" style={{ background: doc.background.overlay ?? "#000000" }}>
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

export function LayerSettingsPanel({
  layer: l,
  change,
  arrange,
  duplicate,
  remove,
  clicks,
  onPlay,
  editWords,
  pickLogo,
}: {
  layer: Layer;
  /** Chooses the picture in the middle of a QR code. */
  pickLogo: (id: string) => void;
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
          {/* Words too long for the box get smaller until they fit (components/canvas-view.tsx FitWords). */}
          <label className="mt-2.5 flex items-center gap-2 text-[13px]" title="Longer words get smaller so they stay inside the box; shorter ones go back to the size set">
            <input type="checkbox" checked={!!l.fit} onChange={(e) => set({ fit: e.target.checked || undefined })} className="h-4 w-4 accent-[var(--accent-fill)]" />
            Shrink text to fit the box
          </label>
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

      {l.type === "qr" && <QrSettings key={l.id} layer={l} set={set} pickLogo={() => pickLogo(l.id)} />}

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
          <NumberField label="W" value={l.w} min={MIN} max={CANVAS_W * 3} onChange={(w) => set(l.type === "qr" ? { w, h: w } : { w }, "w")} />
          <NumberField label="H" value={l.h} min={MIN} max={CANVAS_H * 3} onChange={(h) => set(l.type === "qr" ? { w: h, h } : { h }, "h")} />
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

export function NumberField({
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

/**
 * A chart's settings: what kind, its figures as a small table (a label and a
 * number a row, each in its own colour), how the numbers are written and the
 * words' look. Progress to a goal has just two rows: so far, and the goal.
 */
export function ChartSettings({ layer: l, set }: { layer: ChartLayer; set: (c: Record<string, unknown>, key?: string) => void }) {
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
