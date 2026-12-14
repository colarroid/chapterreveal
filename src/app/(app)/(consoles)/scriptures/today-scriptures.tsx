"use client";

// Today's Scriptures: the verses planned for the service, above the Bible.

import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Dropdown } from "@/components/dropdown";
import { Button, IconButton, Kbd } from "@/components/ui";
import { type TranslationInfo } from "@/lib/scripture/translations";
import { joinEntry, splitEntry } from "@/lib/scripture/plan";
import { MAX_PLAN } from "./use-scripture-plan";
import { shapeOf, versesFor, type Translation } from "@/lib/scripture/bible";
import { formatRef, parseSearch, type VerseRef } from "@/lib/scripture/parser";
import { bookLabel, completeOnSpace, exactRef, suggestBooks, typingBook } from "@/lib/scripture/search-complete";
import { findTyped, warmWords } from "@/lib/scripture/word-search";
import { InfoTip } from "@/components/motion";

// The row buttons, as the Song Lyrics playlist's (songs/setlist.tsx).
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
  planned.book === shown.book && planned.chapter === shown.chapter && (planned.verseStart === undefined || (shown.verseStart !== undefined && shown.verseStart >= planned.verseStart && shown.verseStart <= (planned.verseEnd ?? planned.verseStart)));

/**
 * Today's scriptures: the sermon's passages, typed in before the service
 * (several at once, separated by commas). Each is a button that puts it up;
 * while listening, a reference to one, or its words read, goes up as clear.
 */
export function TodayScriptures({
  refs,
  bible,
  translations,
  translationId,
  error,
  current,
  onSave,
  onShow,
}: {
  refs: string[];
  bible: Translation | null;
  translations: TranslationInfo[];
  /** The translation on screen: each verse added is in it unless another is chosen. */
  translationId: string;
  error: string;
  /** The verse on screen now: its row is lit, as the song playing is in the playlist. */
  current?: VerseRef | null;
  onSave: (next: string[]) => void;
  onShow: (ref: VerseRef, translation?: string) => void;
}) {
  const [text, setText] = useState("");
  const [bad, setBad] = useState("");
  const [pick, setPick] = useState(0);
  // The translation the preacher reads from, chosen here (else the one on screen).
  const [chosen, setChosen] = useState<string | null>(null);
  const inTranslation = chosen && translations.some((t) => t.id === chosen) ? chosen : translationId;
  const box = useRef<HTMLInputElement>(null);
  const shortOf = (id?: string) => (id ? (translations.find((t) => t.id === id)?.short ?? id.toUpperCase()) : "");
  // A translation typed after the verse ("Romans 8:28 NLT"): taken off, and chosen for it.
  const typedTranslation = useCallback(
    (part: string): { text: string; translation?: string } => {
      const m = part.match(/^(.*\d)\s+([a-z][a-z0-9-]{1,9})$/i);
      const t = m && translations.find((x) => x.id.toLowerCase() === m[2].toLowerCase() || x.short.toLowerCase() === m[2].toLowerCase());
      return t ? { text: m![1], translation: t.id } : { text: part };
    },
    [translations],
  );
  const add = (all = text) => {
    if (!bible) return;
    const shape = shapeOf(bible);
    const next = [...refs];
    const wrong: string[] = [];
    const notes: string[] = [];
    for (const raw of all.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean)) {
      const { text: part, translation: typed } = typedTranslation(raw);
      // Exactly as typed: a verse that doesn't exist isn't swapped for one that does.
      const read = exactRef(part, shape);
      if (!read || "note" in read) {
        wrong.push(raw);
        if (read) notes.push(read.note);
        continue;
      }
      const label = formatRef(read.ref);
      const entry = joinEntry(label, typed ?? inTranslation);
      // Added again in another translation: that one now.
      const at = next.findIndex((e) => splitEntry(e).text === label);
      if (at === -1) next.push(entry);
      else next[at] = entry;
    }
    setBad(wrong.length ? notes.join(" ") || `Not a reference: ${wrong.join(", ")}` : "");
    if (next.join("\n") !== refs.join("\n")) onSave(next.slice(0, MAX_PLAN));
    setText(wrong.join(", "));
    setPick(0);
  };

  // Assisted, as the search is: the reference being typed (after the last
  // comma) gets the books it could be, then the verse it names with its
  // words, so a wrong number shows before it's added; a few of a verse's
  // words find it too ("lord is my shepherd").
  const before = text.slice(0, text.search(/[^,;]*$/));
  const typing = text.slice(before.length).replace(/^\s+/, "");
  const shape = bible ? shapeOf(bible) : null;
  // The verses' words got ready in the background, so the first search doesn't freeze the console.
  useEffect(() => {
    if (bible) void warmWords(bible);
  }, [bible]);
  // The search runs behind the typing: each key shows at once, the list follows (a few milliseconds).
  const searching = useDeferredValue(typing);
  // Worked out when the words change, not each time the console redraws (a search of the whole Bible).
  const { books, rows, note } = useMemo((): { books: number[]; rows: ({ book: number } | { ref: VerseRef; text: string })[]; note?: string } => {
    const none = { books: [], rows: [] };
    if (!bible || !searching.trim()) return none;
    const sh = shapeOf(bible);
    const books = typingBook(searching) && !/\s$/.test(searching) ? suggestBooks(searching, sh) : [];
    if (books.length) return { books, rows: books.map((book) => ({ book })) };
    // ("Romans 8:28 NLT": the verse, the translation chosen with it.)
    const read = exactRef(typedTranslation(searching).text, sh);
    if (read && "note" in read) return { books, rows: [], note: read.note };
    if (read) return { books, rows: [{ ref: read.ref, text: versesFor(bible, read.ref.verseStart ? read.ref : { ...read.ref, verseStart: 1 })[0]?.text ?? "" }] };
    return { books, rows: findTyped(searching, bible) };
  }, [bible, searching, typedTranslation]);
  const at = Math.min(pick, Math.max(0, rows.length - 1));
  const choose = (i: number) => {
    const row = rows[i];
    if (!row || !shape) return;
    if ("book" in row) {
      const done = completeOnSpace(typing, shape, i);
      if (done.text) setText(`${before}${before ? " " : ""}${done.text}`);
      setPick(0);
    } else {
      // A translation typed after it goes with it.
      const typed = typedTranslation(typing).translation;
      add(`${before}${formatRef(row.ref)}${typed ? ` ${typed}` : ""}`);
    }
    box.current?.focus();
  };
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && rows.length > 1) {
      e.preventDefault();
      setPick((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length);
    } else if (e.key === "Tab" && books.length && shape) {
      // Tab takes the highlighted book. (Not Space here: words of a verse are typed too.)
      e.preventDefault();
      choose(at);
    } else if (e.key === " " && shape && /\d$/.test(typing)) {
      // "Psalm 23" then Space: "Psalm 23:". After a verse, Space is a space:
      // a translation can follow ("John 3:16 NLT").
      const done = completeOnSpace(typing, shape);
      if (done.text?.endsWith(":")) {
        e.preventDefault();
        setText(`${before}${before ? " " : ""}${done.text}`);
      }
    } else if (e.key === "Escape") {
      setText("");
    }
  };
  return (
    <section className="card p-3">
      <div className="flex items-center gap-2 px-1">
        <h2 className="console-title">Today&apos;s scriptures</h2>
        <InfoTip label="What today's scriptures do">
          Add the sermon&apos;s passages before the service. Each goes up when the preacher reads it, in the translation you set for it.
        </InfoTip>
      </div>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          // Enter takes what's highlighted: a book, the verse named, or a verse found by its words.
          // (The list a key behind the box: what's typed, read exactly, never an older match.)
          if (rows.length && searching === typing) choose(at);
          else add();
        }}
      >
        {/* One field: the verse, and at its end the translation the preacher reads from (the verse shows in it). */}
        <div className="flex h-9 min-w-0 flex-1 items-center rounded-lg bg-surface-2 ring-1 ring-line field-glow">
          <input
            ref={box}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setPick(0);
              setBad("");
            }}
            onKeyDown={onKey}
            placeholder="Gen 1:1"
            aria-label="Add today's scriptures"
            aria-autocomplete="list"
            aria-controls={rows.length ? "today-choices" : undefined}
            autoComplete="off"
            spellCheck={false}
            className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm outline-none placeholder:text-faint"
          />
          <Dropdown
            ariaLabel="Translation for these verses"
            value={inTranslation}
            onChange={setChosen}
            options={translations.map((t) => ({ value: t.id, label: t.short }))}
            align="right"
            className="mr-1 h-7 shrink-0 text-xs font-bold"
          />
        </div>
        <Button size="sm" type="submit" className="h-9!" disabled={!text.trim() || !bible}>
          Add
        </Button>
      </form>
      {typing.trim() && bible && (
        <div className="mt-1.5 text-sm">
          {rows.length ? (
            <ul id="today-choices" role="listbox" aria-label={books.length ? "Books" : "Verses"}>
              {rows.map((row, i) => (
                <li key={"book" in row ? `b${row.book}` : formatRef(row.ref)} role="option" aria-selected={i === at}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setPick(i)}
                    onClick={() => choose(i)}
                    className={`flex w-full items-start gap-3 rounded-lg px-2.5 py-2 text-left transition ${i === at ? "bg-ink/5" : ""}`}
                  >
                    {"book" in row ? (
                      <>
                        <span className={`min-w-0 flex-1 font-semibold ${i === at ? "text-accent" : ""}`}>{bookLabel(row.book) === "Psalm" ? "Psalms" : bookLabel(row.book)}</span>
                        <span className="text-xs text-faint">
                          {shape!.chapters(row.book)} chapter{shape!.chapters(row.book) === 1 ? "" : "s"}
                        </span>
                      </>
                    ) : (
                      <p className="line-clamp-2 min-w-0 flex-1">
                        <span className="font-bold text-accent">{formatRef(row.ref)}</span> <span className="font-serif text-muted">{row.text}</span>
                      </p>
                    )}
                    {i === at && <Kbd>{"book" in row ? "Tab" : "Enter"}</Kbd>}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className={`px-2.5 py-2 ${note ? "font-semibold text-warning" : "text-faint"}`}>{note ?? (/\d/.test(typing) ? "Not a reference yet: check the chapter and verse." : "Type a book, or a few words of the verse.")}</p>
          )}
        </div>
      )}
      {(bad || error) && <p className="mt-1.5 px-1 text-xs font-semibold text-warning">{bad || error}</p>}
      {refs.length > 0 && (
        // As the Song Lyrics playlist: numbered, in order, each to move or take off, the one on screen lit.
        <ol className="mt-2 max-h-56 space-y-0.5 overflow-y-auto rounded-lg bg-surface-2 p-1.5">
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
    </section>
  );
}
