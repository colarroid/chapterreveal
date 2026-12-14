"use client";

// The open chapter's verses, beside the console: click or type a number to show one.

import { ChevronLeft, ChevronRight } from "lucide-react";
import { memo, useEffect, useRef } from "react";
import { IconButton } from "@/components/ui";
import { mergedAt, type Slide, type Translation } from "@/lib/scripture/bible";
import { formatRef } from "@/lib/scripture/parser";

// The chapter being browsed, verse by verse. Click a verse (or type its number
// anywhere) to select it. Only verses on the current slide are highlighted.
export const ChapterList = memo(function ChapterList({
  bible,
  book,
  chapter,
  selected,
  onPick,
  onMove,
  typed,
  note,
}: {
  bible: Translation;
  book: number;
  chapter: number;
  selected: Slide | null;
  onPick: (book: number, chapter: number, verse: number) => void;
  onMove: (dir: 1 | -1) => void;
  /** Digits typed so far for a verse jump. */
  typed: string;
  /** Where the last jump landed, shown briefly. */
  note: { text: string; ok: boolean } | null;
}) {
  const verses = bible.books[book]?.[chapter - 1] ?? [];
  const on = new Set(selected?.lines.map((l) => l.verse) ?? []);
  const first = selected?.lines[0]?.verse;
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (first) list.current?.querySelector<HTMLElement>(`[data-verse="${first}"]`)?.scrollIntoView({ block: "nearest" });
  }, [first, book, chapter]);

  return (
    <div className="flex min-h-[200px] flex-1 flex-col overflow-hidden rounded-lg bg-surface-2 sm:min-h-0">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-line pr-1.5 pl-4">
        <span className="font-bold whitespace-nowrap">{formatRef({ book, chapter })}</span>
        {/* What's typed shows here as it's typed, then where it landed. */}
        {typed ? (
          <span className="inline-flex h-6 items-center rounded-full bg-accent-fill px-2.5 text-xs font-bold text-on-accent tabular-nums">
            Verse {typed}
            <span className="ml-0.5 inline-block h-3 w-[2px] animate-pulse bg-on-accent" />
          </span>
        ) : note ? (
          <span
            className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-bold ${note.ok ? "bg-accent-fill/15 text-accent" : "bg-negative/15 text-negative-ink"}`}
          >
            {note.ok ? "→ " : ""}
            {note.text}
          </span>
        ) : (
          <span className="hidden truncate text-xs text-faint 2xl:inline">Type a verse number to jump</span>
        )}
        <IconButton label="Previous chapter" onClick={() => onMove(-1)} className="ml-auto h-8 w-8">
          <ChevronLeft size={17} />
        </IconButton>
        <IconButton label="Next chapter" onClick={() => onMove(1)} className="h-8 w-8">
          <ChevronRight size={17} />
        </IconButton>
      </div>
      <ol ref={list} className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {verses.map((raw, i) => {
          const v = i + 1;
          // A block printed as one ("1-5", The Message): one row, numbered 1–5.
          const block = mergedAt(bible, book, chapter, v);
          if (block && v !== block.from) return null;
          const text = block ? block.text : raw;
          const active = on.has(v);
          return (
            <li key={v}>
              <button
                type="button"
                data-verse={v}
                onClick={() => onPick(book, chapter, v)}
                className={`flex w-full gap-3 rounded-md px-2.5 py-1.5 text-left text-sm leading-snug transition ${
                  active ? "bg-accent-fill/15 text-ink shadow-[inset_0_0_0_1px_var(--accent-fill)]" : "text-muted hover:bg-ink/5 hover:text-ink"
                }`}
              >
                <span className={`${block ? "w-auto min-w-6" : "w-6"} shrink-0 text-right text-xs font-bold tabular-nums ${active ? "text-accent" : "text-faint"}`}>{block ? `${v}–${block.to}` : v}</span>
                {/* Three lines at most, so the chapter reads as a list to pick from; the whole verse on hover, and on the screen when picked. */}
                {text ? (
                  <span className="line-clamp-3 font-serif" title={text}>
                    {text}
                  </span>
                ) : (
                  <span className="text-faint italic">Not included in this translation</span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
});
