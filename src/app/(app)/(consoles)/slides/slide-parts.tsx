"use client";

// Small pieces of the Slides console: a presentation's name and title, its cover, the Move/Copy menu.

import { CopyPlus, Film, FolderInput, Plus, X, Zap } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { SlideView } from "@/components/slide-view";
import { Button, IconButton, Notice } from "@/components/ui";
import { thumbUrl, videoPosterUrl } from "@/lib/media-urls";
import { type DisplaySettings } from "@/lib/display/theme";
import { CanvasView } from "@/components/canvas-view";
import { SlideDeck, isQuick, SavedSlide, isTimer, toSlide } from "./saved-slides";
import { useDrawSoon } from "./draw-soon";
import { ToolbarButton } from "./toolbar-button";

/** A presentation's name, new or changed. Enter saves, Esc cancels. */
export function DeckName({ initial = "", focus = true, saveLabel, onSave, onCancel }: { initial?: string; /** Off where it sits beside other work (an untitled presentation's name box). */ focus?: boolean; saveLabel?: string; onSave: (name: string) => Promise<string | void>; onCancel?: () => void }) {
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

/** "Save to" / "Move to": an icon in the toolbar that opens the places a slide can go. */
/** Another presentation to move (or, `copy`, copy) a slide to. */
export function MoveMenu({ label, options, onPick, copy = false }: { label: string; options: SlideDeck[]; onPick: (id: string) => void; copy?: boolean }) {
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
 * A slide drawn small, filling its box: a presentation's cover, a page in the
 * list. Still (a countdown shows a time without ticking) and only redrawn
 * when its slide changes: a presentation's whole list doesn't redraw every
 * second, or with every save, in a console that may be out of sight while
 * a service runs.
 */
export const Cover = memo(function Cover({ slide, theme }: { slide?: SavedSlide; theme: DisplaySettings["slides"] }) {
  // A designed page waits its turn (draw-soon.ts): a list of them all at once froze the console.
  const { ref, draw } = useDrawSoon<HTMLSpanElement>(slide?.kind === "canvas");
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
  if (shown?.kind === "canvas" && shown.canvas)
    return draw ? <CanvasView doc={shown.canvas} still /> : <span ref={ref} className="absolute inset-0" style={{ background: shown.canvas.background.color }} />;
  // Words, countdowns and clocks, in the church's slides look.
  return (
    <span className="pointer-events-none absolute inset-0">
      <SlideView slide={shown} theme={theme} muted still />
    </span>
  );
});

/** A presentation's name, changed where it shows (Enter or leaving the box saves it). */
export function DeckTitle({ name, onSave }: { name: string; onSave: (name: string) => Promise<string | void> }) {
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
        className="field-sizing-content h-9 max-w-40 min-w-32 rounded-full bg-transparent px-3 text-base font-bold text-ellipsis outline-none md:max-w-56 lg:max-w-80 xl:max-w-[28rem] placeholder:font-semibold placeholder:text-faint hover:bg-surface-2 focus:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ink/70"
      />
      {problem && <span className="text-xs text-negative-ink">{problem}</span>}
    </span>
  );
}
