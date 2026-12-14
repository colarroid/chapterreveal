"use client";

// Today's scriptures: the sermon's passages, in the Bible column above its
// search, as the Song Lyrics playlist sits above the song search
// (songs/setlist.tsx), with the same header. Verses are added with the +
// beside each one the search finds (console.tsx), and listed under it as
// they always were. While listening, a reference to one, or its words
// read, goes up as clear (lib/scripture/plan.ts).

import { BookOpen, Plus, X } from "lucide-react";
import { IconButton } from "@/components/ui";
import { InfoTip } from "@/components/motion";
import { type TranslationInfo } from "@/lib/scripture/translations";
import { joinEntry, splitEntry } from "@/lib/scripture/plan";
import { shapeOf, type Translation } from "@/lib/scripture/bible";
import { formatRef, parseSearch, type VerseRef } from "@/lib/scripture/parser";
import { MAX_PLAN } from "./use-scripture-plan";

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
  onSave,
  onShow,
  onAdd,
}: {
  refs: string[];
  bible: Translation | null;
  translations: TranslationInfo[];
  error: string;
  onSave: (next: string[]) => void;
  onShow: (ref: VerseRef, translation?: string) => void;
  /** The + in its header: to the search, where each verse found has its own + to add it. */
  onAdd: () => void;
}) {
  const shortOf = (id?: string) => (id ? (translations.find((t) => t.id === id)?.short ?? id.toUpperCase()) : "");
  return (
    // Sized to its column (@container): in a narrow one (split screen, a small laptop) the book gives way first, then the name wraps, and the ⓘ and + always show.
    <div data-tour="today" className="@container">
      {/* Its header as the Song Lyrics playlist's (songs/setlist.tsx), with a book for its icon: name in the console's lettering, a + to add. */}
      <div className="flex items-center gap-1.5 rounded-lg bg-surface-2 p-2 @[17rem]:gap-2">
        <BookOpen size={16} className="ml-1 hidden shrink-0 text-muted @[17rem]:block" />
        <span className="today-title min-w-0 pl-1.5 leading-tight text-ink @[17rem]:pl-3">Today&apos;s scriptures</span>
        <span className="shrink-0">
          <InfoTip label="What today's scriptures do">
            Add the sermon&apos;s verses before the service: find each one in the search below and press its +. During the service, when the preacher reads one of them, it goes up by itself, in the
            translation it was added in. Click one to put it up yourself.
          </InfoTip>
        </span>
        <span className="flex-1" />
        <IconButton label="Add a verse: find it below and press its +" onClick={onAdd} className="h-8 w-8 shrink-0 hover:bg-ink/10!">
          <Plus size={16} />
        </IconButton>
      </div>
      {/* The verses added, as they always were: each shows on click, its translation beside it, ✕ takes it off. */}
      {refs.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {refs.map((r) => {
            const { text: label, translation: tr } = splitEntry(r);
            const ref = bible ? parseSearch(label, shapeOf(bible)) : null;
            return (
              <li key={r} className="inline-flex items-center rounded-full bg-surface-2 ring-1 ring-line">
                <button
                  type="button"
                  disabled={!ref}
                  onClick={() => ref && onShow(ref, tr)}
                  title={`Show ${label}${tr ? ` in the ${shortOf(tr)}` : ""}`}
                  className="h-8 pr-1 pl-3 text-xs font-bold hover:text-accent"
                >
                  {label}
                  {tr && <span className="ml-1 font-semibold text-faint">· {shortOf(tr)}</span>}
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${label}`}
                  onClick={() => onSave(refs.filter((x) => x !== r))}
                  className="grid h-8 w-7 place-items-center rounded-full text-muted hover:text-negative-ink"
                >
                  <X size={12} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {error && <p className="mt-1.5 px-1 text-xs font-semibold text-warning">{error}</p>}
    </div>
  );
}
