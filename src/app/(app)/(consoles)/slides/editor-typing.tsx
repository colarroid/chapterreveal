"use client";

// Typing on the slide editor's canvas: the text box, and the box for imported formatted text.

import {
Italic
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { HtmlBody, layerStyle, StyledWords } from "@/components/canvas-view";
import { FONTS } from "@/lib/display/theme";
import {
CANVAS_W, styledRuns,
type MarkStyle,
type HtmlLayer, type TextLayer
} from "@/lib/slides/canvas";

/**
 * An imported element's words, edited where they are: its drawing made
 * editable in place (its own fonts, sizes and colours), with a bar to style
 * the selected words. Saved as it's left; cleaned again wherever it's shown.
 */
export function HtmlTypingBox({ layer: l, onDone }: { layer: HtmlLayer; onDone: (html: string) => void }) {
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

/**
 * Words being typed: a box over the layer, in the layer's own look. The
 * words typed are see-through over a copy drawn with their styles (bold, a
 * colour…), and a bar above styles the words selected.
 */
export function TypingBox({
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
  // As tall as the words once they wrap (a long line is several on the slide),
  // not one row for each line typed: after every change, and as the canvas resizes.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    };
    const watch = new ResizeObserver(fit);
    watch.observe(el.parentElement ?? el);
    return () => watch.disconnect();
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
        rows={1}
        className="relative block w-full resize-none overflow-hidden bg-transparent outline-2 outline-[#2f7cf6] selection:bg-[#2f7cf6]/35"
        style={{ ...look, color: "transparent", caretColor: l.color }}
      />
      </div>
    </div>
  );
}

/** Colours offered for styled words (any other from the picker). */
export const WORD_COLOURS = ["#ffffff", "#111111", "#1ed760", "#e8b94a", "#dc1616", "#3b82f6"];
