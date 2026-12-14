"use client";

// Today's scriptures: the sermon's passages, in the Bible column above its
// search, as the Song Lyrics playlist sits above the song search
// (songs/setlist.tsx). Verses are added with the + beside each one the
// search finds (console.tsx); here they're listed in order, each to show,
// move or take off, the one on screen lit. While listening, a reference to
// one, or its words read, goes up as clear (lib/scripture/plan.ts).

import { ArrowDown, ArrowUp, BookMarked, X } from "lucide-react";
import { IconButton } from "@/components/ui";
import { InfoTip } from "@/components/motion";
import { type TranslationInfo } from "@/lib/scripture/translations";
import { joinEntry, splitEntry } from "@/lib/scripture/plan";
import { shapeOf, type Translation } from "@/lib/scripture/bible";
import { formatRef, parseSearch, type VerseRef } from "@/lib/scripture/parser";
import { MAX_PLAN } from "./use-scripture-plan";

// The row buttons, as the Song Lyrics playlist's.
const SMALL = "h-7 w-7 hover:bg-ink/10!";

/** The list with one entry moved up or down a place. */
const moved = (list: string[], i: number, dir: -1 | 1): string[] => {
  const j = i + dir;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
};

/** Whether a planned passage holds the verse on screen. */
const covers = (planned: VerseRef, shown: VerseRef) =>
  planned.book === shown.book &&
  planned.chapter === shown.chapter &&
  (planned.verseStart === undefined || (shown.verseStart !== undefined && shown.verseStart >= planned.verseStart && shown.verseStart <= (planned.verseEnd ?? planned.verseStart)));

/** Today's list with a verse added (in the translation given), or the same verse switched to that translation. */
export function withPlanned(refs: string[], ref: VerseRef, translation?: string): string[] {
  const label = formatRef(ref);
  const entry = joinEntry(label, translation);
  const at = refs.findIndex((e) => splitEntry(e).text === label);
  const next = at === -1 ? [...refs, entry] : refs.map((e, i) => (i === at ? entry : e));
  return next.slice(0, MAX_PLAN);
}

/** Whether a verse is already in today's list. */
export const isPlanned = (refs: string[], ref: VerseRef) => refs.some((e) => splitEntry(e).text === formatRef(ref));

export function TodayScriptures({
  refs,
  bible,
  translations,
  error,
  current,
  onSave,
  onShow,
}: {
  refs: string[];
  bible: Translation | null;
  translations: TranslationInfo[];
  error: string;
  /** The verse on screen now: its row is lit, as the song playing is in the playlist. */
  current?: VerseRef | null;
  onSave: (next: string[]) => void;
  onShow: (ref: VerseRef, translation?: string) => void;
}) {
  const shortOf = (id?: string) => (id ? (translations.find((t) => t.id === id)?.short ?? id.toUpperCase()) : "");
  return (
    <div data-tour="today" className="rounded-lg bg-surface-2">
      <div className="flex items-center gap-2 px-3 pt-2.5 pb-1">
        <BookMarked size={15} className="shrink-0 text-muted" />
        <span className="text-sm font-bold">Today&apos;s scriptures</span>
        {refs.length > 0 && <span className="text-xs text-faint tabular-nums">{refs.length}</span>}
        <span className="ml-auto">
          <InfoTip label="What today's scriptures do">
            Add the sermon&apos;s passages before the service with the + beside a verse you find. Each goes up when the preacher reads it, in the translation it was added in.
          </InfoTip>
        </span>
      </div>
      {refs.length === 0 ? (
        <p className="px-3 pt-1 pb-3 text-xs text-muted">Add the sermon&apos;s verses with the + next to each verse you find below.</p>
      ) : (
        // As the Song Lyrics playlist: numbered, in order, each to move or take off, the one on screen lit.
        <ol className="max-h-44 space-y-0.5 overflow-y-auto px-1.5 pb-1.5">
          {refs.map((r, i) => {
            const { text: label, translation: tr } = splitEntry(r);
            const ref = bible ? parseSearch(label, shapeOf(bible)) : null;
            const onScreen = !!ref && !!current && covers(ref, current);
            return (
              <li key={r} className={`group flex items-center gap-1 rounded-md pl-2 ${onScreen ? "bg-accent-fill/15" : "hover:bg-surface-3"}`}>
                <span className="w-4 shrink-0 text-right text-[11px] font-bold text-faint tabular-nums">{i + 1}</span>
                <button
                  type="button"
                  disabled={!ref}
                  onClick={() => ref && onShow(ref, tr)}
                  title={`Show ${label}${tr ? ` in the ${shortOf(tr)}` : ""}`}
                  className="min-w-0 flex-1 truncate py-1.5 pl-1.5 text-left text-sm font-semibold"
                >
                  {label}
                  {tr && <span className="ml-1.5 text-xs font-semibold text-faint">{shortOf(tr)}</span>}
                </button>
                <span className="flex opacity-60 group-hover:opacity-100">
                  <IconButton label="Move up" onClick={() => onSave(moved(refs, i, -1))} disabled={i === 0} className={SMALL}>
                    <ArrowUp size={14} />
                  </IconButton>
                  <IconButton label="Move down" onClick={() => onSave(moved(refs, i, 1))} disabled={i === refs.length - 1} className={SMALL}>
                    <ArrowDown size={14} />
                  </IconButton>
                  <IconButton label={`Remove ${label}`} onClick={() => onSave(refs.filter((x) => x !== r))} className={`${SMALL} hover:text-negative-ink`}>
                    <X size={14} />
                  </IconButton>
                </span>
              </li>
            );
          })}
        </ol>
      )}
      {error && <p className="px-3 pb-2 text-xs font-semibold text-warning">{error}</p>}
    </div>
  );
}
