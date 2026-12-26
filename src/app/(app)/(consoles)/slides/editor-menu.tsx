"use client";

// The slide editor's right-click menu: for the layer there, or for the page.

import { ArrowDown, ArrowDownToLine, ArrowUp, ArrowUpToLine, BoxSelect, ClipboardPaste, Copy, CopyPlus, Eye, EyeOff, Lock, Scissors, Trash2, Unlock } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { arrange, updateLayer, type Arrange, type CanvasDoc, type Layer } from "@/lib/slides/canvas";
import { layersAt } from "@/lib/slides/placing";
import type { Act } from "./canvas-editor";
import { LayerIcon, layerName } from "./editor-fields";

export interface MenuAt {
  /** Where the click was, in the window. */
  x: number;
  y: number;
  /** The layer clicked; none: the page itself. */
  id?: string;
  /** The point on the page, in its units (none from the layer list). */
  at?: { x: number; y: number };
}

export function EditorMenu({ menu, doc, picked, act, onClose }: { menu: MenuAt; doc: CanvasDoc; picked: string[]; act: Act; onClose: () => void }) {
  const l = doc.layers.find((x) => x.id === menu.id);
  const here = menu.at ? layersAt(doc, menu.at.x, menu.at.y) : [];
  const paste: MenuItem = { label: "Paste", icon: <ClipboardPaste size={15} />, keys: "Ctrl+V", run: () => void act.current?.pasteFromMenu() };
  /** A change to several at once, as one undo step. */
  const all = (ids: string[], c: Partial<Layer>) => act.current?.commit(ids.reduce((d, id) => updateLayer(d, id, c), act.current.doc()));
  if (!l) {
    const locked = here.filter((x) => x.locked);
    const hidden = doc.layers.filter((x) => x.hidden);
    return (
      <CanvasMenu
        x={menu.x}
        y={menu.y}
        onClose={onClose}
        items={[
          paste,
          { label: "Select all", icon: <BoxSelect size={15} />, keys: "Ctrl+A", disabled: !doc.layers.some((x) => !x.locked && !x.hidden), run: () => act.current?.selectAll() },
          ...(locked.length || hidden.length ? ["rule" as const] : []),
          ...locked.slice(0, 3).map((x) => ({
            label: `Unlock ${layerName(x)}`,
            icon: <Unlock size={15} />,
            run: () => {
              all([x.id], { locked: undefined });
              act.current?.setSelected(x.id);
            },
          })),
          ...(hidden.length ? [{ label: `Show what's hidden (${hidden.length})`, icon: <Eye size={15} />, run: () => all(hidden.map((x) => x.id), { hidden: undefined }) }] : []),
        ]}
      />
    );
  }
  const toClipboard = (cut: boolean) => {
    // What's copied is held here; the computer's clipboard gets its words, for the next paste to know it by.
    const words = act.current?.copyPicked(cut);
    if (words) void navigator.clipboard?.writeText(words).catch(() => {});
  };
  const others = here.filter((x) => !x.locked && !picked.includes(x.id)).slice(0, 5);
  const stack = (how: Arrange) => () => act.current?.commit(arrange(act.current.doc(), l.id, how));
  /** Locked or hidden, it can't stay picked. */
  const away = (c: Partial<Layer>) => () => {
    all(picked, c);
    act.current?.setSelected(null);
  };
  return (
    <CanvasMenu
      x={menu.x}
      y={menu.y}
      onClose={onClose}
      items={[
        { label: "Cut", icon: <Scissors size={15} />, keys: "Ctrl+X", run: () => toClipboard(true) },
        { label: "Copy", icon: <Copy size={15} />, keys: "Ctrl+C", run: () => toClipboard(false) },
        paste,
        { label: "Duplicate", icon: <CopyPlus size={15} />, keys: "Ctrl+D", run: () => act.current?.duplicatePicked() },
        ...(others.length ? ["rule" as const, { heading: "Also here (Alt+click)" }] : []),
        ...others.map((x) => ({ label: layerName(x), icon: <LayerIcon layer={x} />, run: () => act.current?.pickUnder(x.id) })),
        "rule",
        {
          row: [
            { label: "Bring to front", icon: <ArrowUpToLine size={15} />, run: stack("front") },
            { label: "Bring forward", icon: <ArrowUp size={15} />, run: stack("forward") },
            { label: "Send backward", icon: <ArrowDown size={15} />, run: stack("backward") },
            { label: "Send to back", icon: <ArrowDownToLine size={15} />, run: stack("back") },
          ],
        },
        "rule",
        l.locked ? { label: "Unlock", icon: <Unlock size={15} />, run: () => all(picked, { locked: undefined }) } : { label: "Lock in place", icon: <Lock size={15} />, run: away({ locked: true }) },
        l.hidden ? { label: "Show", icon: <Eye size={15} />, run: () => all(picked, { hidden: undefined }) } : { label: "Hide", icon: <EyeOff size={15} />, run: away({ hidden: true }) },
        { label: "Delete", icon: <Trash2 size={15} />, keys: "Del", danger: true, run: () => act.current?.removePicked() },
      ]}
    />
  );
}

/** One line of the canvas's right-click menu: something to do, a row of small ones, a heading, or a rule. */
export type MenuItem =
  | { label: string; icon: ReactNode; keys?: string; danger?: boolean; disabled?: boolean; run: () => void }
  | { row: { label: string; icon: ReactNode; run: () => void }[] }
  | { heading: string }
  | "rule";

/** The canvas's right-click menu, where the click was (kept inside the window). */
export function CanvasMenu({ x, y, items, onClose }: { x: number; y: number; items: MenuItem[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ x, y });
  useLayoutEffect(() => {
    const r = ref.current?.getBoundingClientRect();
    if (r) setAt({ x: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)), y: Math.max(8, Math.min(y, window.innerHeight - r.height - 8)) });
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
    window.addEventListener("wheel", away, { passive: true });
    window.addEventListener("resize", onClose);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("wheel", away);
      window.removeEventListener("resize", onClose);
      window.removeEventListener("keydown", key, true);
    };
  }, [onClose]);
  const run = (f: () => void) => () => {
    onClose();
    f();
  };
  return (
    <div ref={ref} role="menu" aria-label="Canvas" onContextMenu={(e) => e.preventDefault()} className="fixed z-[70] max-h-[calc(100dvh-1rem)] w-56 overflow-y-auto rounded-xl bg-menu p-1.5 text-ink shadow-pop ring-1 ring-line" style={{ left: at.x, top: at.y }}>
      {items.map((it, i) =>
        it === "rule" ? (
          <div key={i} className="my-1 h-px bg-line" />
        ) : "heading" in it ? (
          <p key={i} className="px-3 pt-1.5 pb-1 text-xs font-semibold text-muted">
            {it.heading}
          </p>
        ) : "row" in it ? (
          <div key={i} className="flex gap-1 px-1">
            {it.row.map((b) => (
              <button key={b.label} type="button" role="menuitem" title={b.label} aria-label={b.label} onClick={run(b.run)} className="grid h-9 flex-1 place-items-center rounded-lg text-muted hover:bg-ink/10 hover:text-ink">
                {b.icon}
              </button>
            ))}
          </div>
        ) : (
          <button key={i} type="button" role="menuitem" disabled={it.disabled} onClick={run(it.run)} className={`flex h-9 w-full items-center gap-3 rounded-lg px-3 text-left text-sm hover:bg-ink/10 disabled:pointer-events-none disabled:opacity-40 ${it.danger ? "text-negative-ink" : ""}`}>
            <span className={`shrink-0 ${it.danger ? "" : "text-muted"}`}>{it.icon}</span> <span className="min-w-0 truncate">{it.label}</span>
            {it.keys && <span className="ml-auto text-xs whitespace-nowrap text-faint">{it.keys}</span>}
          </button>
        ),
      )}
    </div>
  );
}
