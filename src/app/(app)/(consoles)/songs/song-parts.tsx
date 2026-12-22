"use client";

// Pieces of the Song Lyrics console: a library row, the order bar, the grid of a song's slides.

import { ListOrdered, Pencil, Plus, Trash2, Undo2 } from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";
import { Button, IconButton } from "@/components/ui";
import { type Order, type OrderSource } from "@/lib/songs/order";
import { type FullSong } from "@/lib/songs/store";
import type { LibrarySong } from "./worship";

export const LibraryRow = memo(function LibraryRow({
  song,
  active,
  inSetlist,
  onAdd,
  onOpen,
  onEdit,
  onRemove,
  onReset,
}: {
  song: LibrarySong;
  active: boolean;
  inSetlist: boolean;
  /** Present while a setlist is chosen. */
  onAdd?: (id: string) => void;
  /** Kept the same between draws, like the rest (or every row is drawn again each time the console is). */
  onOpen: (id: string) => void;
  /** Present once the songs' words have loaded. */
  onEdit?: (id: string) => void;
  onRemove?: (id: string) => void;
  /** Back to the library's version (songs the church has edited). */
  onReset?: (id: string) => void;
}) {
  return (
    <li className={`group flex items-center rounded-md transition ${active ? "bg-surface-3" : "hover:bg-surface-2"}`}>
      <button type="button" onClick={() => onOpen(song.id)} className="block min-w-0 flex-1 px-3 py-2 text-left">
        <span className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium">{song.title}</span>
          {song.edited && <span className="shrink-0 font-mono text-[10px] tracking-[0.06em] text-faint uppercase">Edited</span>}
        </span>
        <span className="block truncate text-[12px] text-muted">{song.firstLine || song.author || " "}</span>
      </button>
      {/* On hover (or keyboard focus): edit and delete. */}
      {onEdit && (
        <span className="flex shrink-0 items-center opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
          <IconButton label="Edit lyrics" onClick={() => onEdit(song.id)} className="h-8 w-8 hover:bg-ink/10!">
            <Pencil size={14} />
          </IconButton>
          {onReset && song.edited && (
            <IconButton label="Back to the library's version" onClick={() => onReset(song.id)} className="h-8 w-8 hover:bg-ink/10!">
              <Undo2 size={14} />
            </IconButton>
          )}
          {onRemove && (
            <IconButton label="Delete (a song from the ReedArk library only leaves your library)" onClick={() => onRemove(song.id)} className="h-8 w-8 hover:bg-ink/10! hover:text-negative-ink">
              <Trash2 size={14} />
            </IconButton>
          )}
        </span>
      )}
      {onAdd &&
        (inSetlist ? (
          <span className="console-label mr-2 shrink-0 text-faint">In playlist</span>
        ) : (
          <IconButton label="Add to playlist" onClick={() => onAdd(song.id)} className="mr-1 h-8 w-8 opacity-60 group-hover:opacity-100">
            <Plus size={16} />
          </IconButton>
        ))}
    </li>
  );
});

/**
 * Above a song's slides: Arrange, and a note when the church has arranged it.
 * (Its lyrics are edited from each card's pencil, or the song list's.)
 */
export function OrderBar({
  source,
  arranging,
  canArrange,
  onArrange,
}: {
  source: OrderSource;
  arranging: boolean;
  canArrange: boolean;
  onArrange: () => void;
}) {
  const note = source === "arranged" ? "As you arranged it" : "";
  // Nothing to say or do: no empty row above the slides.
  if (arranging || (!note && !canArrange)) return null;
  return (
    <div className="mx-3 mb-2 flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1.5">
      <span className="min-w-0 flex-1 truncate text-xs text-muted">{note}</span>
      {canArrange && (
        <button
          type="button"
          onClick={onArrange}
          title="Arrange the parts"
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-surface-2 px-3 console-action text-muted transition hover:bg-surface-3 hover:text-ink active:scale-[0.97]"
        >
          <ListOrdered size={13} /> Arrange
        </button>
      )}
    </div>
  );
}

export const SlideGrid = memo(function SlideGrid({
  song,
  order,
  edited,
  active,
  onAir,
  due,
  onPick,
  onEdit,
  onEditSong,
}: {
  song: FullSong;
  /** The position of the next card when the one up has been up its usual time (lib/songs/dwell.ts). */
  due?: number;
  /** The slides in the order they're sung (repeats included). */
  order: Order;
  /** Slides changed for this service: index → words. */
  edited?: Record<number, string>;
  /** The position in `order` that's selected. */
  active: number;
  onAir: boolean;
  onPick: (songId: string, slide: number, pos: number) => void;
  /** New words for a slide, or null to put the original back. */
  onEdit: (songId: string, i: number, text: string | null) => void;
  /** Open the whole song in the editor (the right-hand panel). */
  /** Absent during worship: the lyrics editor waits until End. */
  /** The song's lyrics in the editor on the right, at slide `index`. */
  onEditSong?: (index: number) => void;
}) {
  const list = useRef<HTMLOListElement>(null);
  const [editing, setEditing] = useState<{ i: number; pos: number; text: string } | null>(null);
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-slide="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, song.id]);

  const finish = () => {
    if (!editing) return;
    const text = editing.text.replace(/\n{3,}/g, "\n\n").trim();
    if (text) onEdit(song.id, editing.i, text);
    setEditing(null);
  };

  return (
    <ol ref={list} className="grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-2 overflow-y-auto px-3 pb-3">
      {order.map((i, pos) => {
        const s = song.slides[i];
        if (!s) return null;
        const changed = edited?.[i] !== undefined;
        // A part sung again (a chorus coming back).
        const again = order.indexOf(i) < pos;
        const tone =
          pos === active
            ? onAir
              ? "bg-negative/10 shadow-[inset_0_0_0_1px_var(--color-negative)]"
              : "bg-accent-fill/15 shadow-[inset_0_0_0_1px_var(--accent-fill)]"
            : "bg-surface-2 hover:bg-surface-3";
        if (editing?.i === i && editing.pos === pos) {
          return (
            <li key={pos} className="flex flex-col gap-2 rounded-lg bg-surface-2 p-2 shadow-[inset_0_0_0_1px_var(--accent-fill)]">
              <span className="px-1 text-[11px] font-bold text-faint">{i + 1} · editing for today</span>
              <textarea
                autoFocus
                value={editing.text}
                onChange={(e) => setEditing({ i, pos, text: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    setEditing(null);
                  } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    finish();
                  }
                }}
                rows={Math.max(2, editing.text.split("\n").length)}
                className="inset-field w-full resize-y rounded-md bg-bg px-2.5 py-2 text-sm leading-snug"
              />
              <span className="flex gap-1.5">
                <Button size="sm" onClick={finish}>
                  Done
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
              </span>
            </li>
          );
        }
        return (
          <li key={pos} className="group relative">
            <button
              type="button"
              data-slide={pos}
              onClick={() => onPick(song.id, i, pos)}
              // Double-click: change this slide's words for today only.
              onDoubleClick={() => setEditing({ i, pos, text: s.text })}
              title="Double-click to edit for today"
              className={`flex h-full w-full flex-col rounded-lg p-3 text-left transition ${tone}`}
            >
              <span className="mb-1 flex items-center gap-2 pr-14 text-[11px] font-bold text-faint">
                {pos + 1}
                {s.label && <span className={s.label === "Chorus" ? "text-accent" : ""}>{s.label}</span>}
                {again && <span>again</span>}
                {changed && <span className="text-warning">Edited</span>}
                {pos === due && pos !== active && (
                  <span className="font-mono text-[10px] font-medium tracking-[0.08em] whitespace-nowrap text-faint uppercase" title="The card up now has been up as long as it usually is">
                    Next
                  </span>
                )}
              </span>
              <span className="text-sm leading-snug whitespace-pre-line">{s.text}</span>
            </button>
            {/* Edit this slide's lines in the song's lyrics (always there); and today's change undone (the library keeps its words). */}
            <span className="absolute top-1.5 right-1.5 flex gap-0.5">
              {changed && (
                <IconButton label="Put the original words back" onClick={() => onEdit(song.id, i, null)} className="h-7 w-7 opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100 hover:bg-ink/10!">
                  <Undo2 size={14} />
                </IconButton>
              )}
              {onEditSong && (
                <IconButton label="Edit these lines, on the right" onClick={() => onEditSong(i)} className="h-7 w-7 text-faint hover:bg-ink/10! hover:text-ink">
                  <Pencil size={13} />
                </IconButton>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
});
