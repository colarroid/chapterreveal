"use client";

import { ArrowUp, CornerDownLeft, Plus } from "lucide-react";
import { useCallback, useDeferredValue, useMemo, useRef, useState, type RefObject } from "react";
import { SearchField } from "@/components/search-field";
import { IconButton, Kbd } from "@/components/ui";
import { outbox } from "@/lib/live/outbox";
import { shapeOf, versesFor, type Translation } from "@/lib/scripture/bible";
import { formatRef, parseSearch, type VerseRef } from "@/lib/scripture/parser";
import { bookLabel, completeOnSpace, mayOpenPhrase, numbersInWords, suggestBooks, typingBook } from "@/lib/scripture/search-complete";
import { findTyped, scopeOf } from "@/lib/scripture/word-search";
import { supabaseBrowser } from "@/lib/supabase/client";
import { warmWords } from "@/lib/workers/away";
import { isPlanned } from "./today-scriptures";

/**
 * The console's search: a verse by its reference or by its words, with what
 * it found under the box. What's typed is kept here, not in the console, so
 * a letter redraws this box and not the whole console (measured 2026-12-22).
 */
export function VerseSearch({
  churchId,
  bible,
  quoteBibles,
  context,
  serviceIdRef,
  searchBox,
  adding,
  onAddingDone,
  planned,
  onAdd,
  onShow,
}: {
  churchId: string;
  bible: Translation | null;
  /** The other translations the church uses: a verse by its words in one of them is found too. */
  quoteBibles: Translation[];
  /** What the last verse was, for "verse 5". */
  context: () => Parameters<typeof parseSearch>[2];
  /** The service going on, for the searches kept. */
  serviceIdRef: RefObject<string | null>;
  searchBox: RefObject<HTMLInputElement | null>;
  /**
   * Adding to today's scriptures (the + in its header): Enter, or a click on a verse found, adds it to the list
   * instead of putting it up, and the box stays open for the next. Until the box is left or Esc pressed.
   */
  adding: boolean;
  onAddingDone: () => void;
  /** Today's scriptures, as kept. */
  planned: string[];
  onAdd: (ref: VerseRef) => void;
  onShow: (ref: VerseRef) => void;
}) {
  const [query, setQuery] = useState("");
  const searchRef = useMemo(() => (bible && query.trim() ? parseSearch(query, shapeOf(bible), context()) : null), [bible, query, context]);

  // Type-ahead (lib/scripture/search-complete.ts): "ps" then Space becomes
  // "Psalm ", "23" then Space "Psalm 23:". While a book is being typed, the
  // books it could be are listed; ↑ ↓ choose, Space or Tab takes one.
  // Backspace straight after a completion puts back what was typed.
  const [pick, setPick] = useState(0);
  const [undo, setUndo] = useState<{ before: string; after: string } | null>(null);
  const [searchNote, setSearchNote] = useState<string | null>(null);
  // Not once the book is done ("Psalm " waits for the chapter).
  const bookChoices = useMemo(() => (bible && typingBook(query) && !/\s$/.test(query) ? suggestBooks(query, shapeOf(bible)) : []), [bible, query]);

  // Words, not a verse: "the lord is my shepherd", or "John 3 so loved the
  // world" (in that chapter), "Romans where it says more than conquerors"
  // (in that book). A whole reference ("John 3 16") stays a reference.
  const find = useCallback((query: string) => {
    // While the books it could be are listed, those; and a phrase from then on, letter by letter.
    if (!bible || !query.trim() || (typingBook(query) && !/\s$/.test(query) && suggestBooks(query, shapeOf(bible)).length > 0)) return [];
    const ref = parseSearch(query, shapeOf(bible), {});
    if (ref?.verseStart) return [];
    const scoped = scopeOf(query, bible);
    if (!/[a-z]{2,}/i.test(scoped ? scoped.words : query)) return [];
    // "John three": the chapter.
    if (scoped && numbersInWords(scoped.words)) return [];
    const here = findTyped(query, bible, 6);
    if (here.length) return here;
    // Not in this translation's words: the verse in another the church uses ("close to the
    // brokenhearted" is the NIV; the NKJV says "near to those who have a broken heart"),
    // shown in this one.
    for (const other of quoteBibles) {
      if (other.id === bible.id) continue;
      const there = findTyped(query, other, 6)
        .map((h) => ({ ref: h.ref, text: bible.books[h.ref.book]?.[h.ref.chapter - 1]?.[(h.ref.verseStart ?? 1) - 1] ?? "" }))
        .filter((h) => h.text);
      if (there.length) return there;
    }
    return [];
  }, [bible, quoteBibles]);
  // The letter shows first, what it finds just after; Enter never waits on that (hitsNow).
  const searching = useDeferredValue(query);
  const wordHits = useMemo(() => find(searching), [find, searching]);
  const hitsNow = () => (searching === query ? wordHits : find(query));
  const wordPick = Math.min(pick, Math.max(0, wordHits.length - 1));

  // Searches by words during a service, kept (verse_searches, migration
  // 0112): the one picked, or one that found nothing and was given up on,
  // so the after-service check sees what the box couldn't find.
  const searchesLogged = useRef(new Set<string>());
  function logSearch(q: string, found: number, picked?: VerseRef) {
    const serviceId = serviceIdRef.current;
    const text = q.replace(/\s+/g, " ").trim().slice(0, 200);
    if (!serviceId || !text || !bible) return;
    if (!found && parseSearch(text, shapeOf(bible), {})?.verseStart) return;
    const scoped = scopeOf(text, bible);
    if (!(scoped ? /[a-z]{2,}/i.test(scoped.words) : /[a-z]{2,}\s+[a-z]{2,}/i.test(text))) return;
    const label = picked ? formatRef(picked).slice(0, 60) : null;
    const key = `${text.toLowerCase()}|${label ?? ""}`;
    if (searchesLogged.current.has(key)) return;
    searchesLogged.current.add(key);
    const row = { client_id: crypto.randomUUID(), at: new Date().toISOString(), service_id: serviceId, church_id: churchId, query: text, found, picked: label };
    setTimeout(() => outbox(supabaseBrowser()).add("verse_searches", row), 0);
  }
  /** Leaving the box with words that found nothing. */
  const gaveUp = () => {
    if (query.trim() && !searchRef?.verseStart && !hitsNow().length) logSearch(query, 0);
  };

  /** The other translations, ready to be searched before one is needed (off the page: lib/workers/away.ts). */
  async function warmOthers() {
    for (const other of quoteBibles) await warmWords(other);
  }

  function typeQuery(text: string, completedFrom?: string) {
    if (!text) gaveUp();
    setQuery(text);
    setPick(0);
    setSearchNote(null);
    setUndo(completedFrom === undefined ? null : { before: completedFrom, after: text });
  }

  function complete(choice = pick): boolean {
    if (!bible) return false;
    const done = completeOnSpace(query, shapeOf(bible), choice);
    if (done.text === null) {
      setSearchNote(done.note ?? null);
      return false;
    }
    typeQuery(done.text, query);
    return true;
  }

  function onSearchKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === " " || (e.key === "Tab" && bookChoices.length > 0)) {
      // Space after a finished step completes it; Space elsewhere types a space, and after a word a
      // phrase may open with ("the lord is my shepherd"), unless a book was chosen with the arrows.
      if (e.key === " " && pick === 0 && mayOpenPhrase(query)) return;
      if (complete()) e.preventDefault();
      else if (e.key === "Tab") e.preventDefault();
    } else if (e.key === "Backspace" && undo && query === undo.after) {
      e.preventDefault();
      typeQuery(undo.before);
    } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && bookChoices.length > 1) {
      e.preventDefault();
      setPick((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + bookChoices.length) % bookChoices.length);
    } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && wordHits.length > 1) {
      e.preventDefault();
      setPick((i) => (Math.min(i, wordHits.length - 1) + (e.key === "ArrowDown" ? 1 : -1) + wordHits.length) % wordHits.length);
    } else if (e.key === "Escape") {
      typeQuery("");
      searchBox.current?.blur();
    }
  }

  /** A verse found by its words, chosen: up on the screen, or into today's scriptures. */
  function takeHit(ref: VerseRef) {
    logSearch(query, hitsNow().length, ref);
    if (adding) return addToPlan(ref);
    onShow(ref);
    typeQuery("");
    searchBox.current?.blur();
  }

  function addToPlan(ref: VerseRef) {
    onAdd(ref);
    typeQuery("");
    searchBox.current?.focus();
  }

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    // Enter on a book still being typed takes the highlighted one, rather
    // than putting chapter 1 of it on screen.
    if (bookChoices.length > 0) {
      complete();
      return;
    }
    const hits = hitsNow();
    const hit = hits[Math.min(pick, Math.max(0, hits.length - 1))];
    if (hit) return takeHit(hit.ref);
    if (!searchRef) return gaveUp();
    if (adding) return addToPlan(searchRef);
    onShow(searchRef);
    typeQuery("");
    searchBox.current?.blur();
  }

  return (
    <form data-tour="search" onSubmit={submitSearch} className="inset-field shrink-0 rounded-xl bg-surface-2">
      <SearchField
        flush
        label="Find a verse"
        inputRef={searchBox}
        value={query}
        onChange={(e) => typeQuery(e.target.value)}
        onKeyDown={onSearchKey}
        onFocus={() => void warmOthers()}
        onBlur={() => {
          gaveUp();
          onAddingDone();
        }}
        aria-autocomplete="list"
        aria-controls={bookChoices.length > 0 ? "search-books" : undefined}
        placeholder={adding ? "Add to today's scriptures, e.g. John 3 16" : "Find a verse, e.g. John 3 16"}
        enterKeyHint="go"
        end={
          <button
            type="submit"
            disabled={!searchRef && bookChoices.length === 0 && wordHits.length === 0}
            aria-label={adding ? "Add to today's scriptures" : "Show this verse"}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent-fill text-on-accent transition hover:brightness-110 disabled:bg-surface-3 disabled:text-faint"
          >
            <ArrowUp size={16} />
          </button>
        }
      />
      {query.trim() && (
        <div className="border-t border-line p-1.5 text-sm">
          {bookChoices.length > 0 && bible ? (
            // The books it could be: the highlighted one is what Space, Tab or Enter takes.
            <ul id="search-books" role="listbox" aria-label="Books">
              {bookChoices.map((b, i) => (
                <li key={b} role="option" aria-selected={i === pick}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      complete(i);
                      searchBox.current?.focus();
                    }}
                    onMouseEnter={() => setPick(i)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition ${i === pick ? "bg-ink/5" : ""}`}
                  >
                    <span className={`min-w-0 flex-1 font-semibold ${i === pick ? "text-accent" : ""}`}>{bookLabel(b) === "Psalm" ? "Psalms" : bookLabel(b)}</span>
                    <span className="text-xs text-faint">
                      {shapeOf(bible).chapters(b)} chapter{shapeOf(bible).chapters(b) === 1 ? "" : "s"}
                    </span>
                    {i === pick && <Kbd>{pick === 0 && mayOpenPhrase(query) ? "Tab" : "Space"}</Kbd>}
                  </button>
                </li>
              ))}
            </ul>
          ) : wordHits.length > 0 ? (
            // The verses with those words: the highlighted one is what Enter shows.
            <ul role="listbox" aria-label="Verses with those words">
              {wordHits.map((h, i) => (
                <li key={formatRef(h.ref)} role="option" aria-selected={i === wordPick} className={`group flex items-center rounded-lg transition ${i === wordPick ? "bg-ink/5" : ""}`} onMouseEnter={() => setPick(i)}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => takeHit(h.ref)}
                    className="flex min-w-0 flex-1 items-start gap-3 px-3 py-2 text-left"
                  >
                    <p className="line-clamp-2 min-w-0 flex-1">
                      <span className="font-bold text-accent">{formatRef(h.ref)}</span> <span className="font-serif text-muted">{h.text}</span>
                    </p>
                  </button>
                  <ResultButton
                    adding={adding}
                    planned={isPlanned(planned, h.ref)}
                    onClick={() => takeHit(h.ref)}
                  />
                </li>
              ))}
            </ul>
          ) : searchRef && bible ? (
            // Clicking the result, or its Enter icon, does the same as pressing Enter.
            <div className="group flex items-center rounded-lg transition hover:bg-ink/5">
              <button type="submit" onMouseDown={(e) => adding && e.preventDefault()} className="flex min-w-0 flex-1 items-start gap-3 px-3 py-2.5 text-left active:scale-[0.99]">
                <p className="line-clamp-2 min-w-0 flex-1">
                  <span className="font-bold text-accent">{formatRef(searchRef)}</span>{" "}
                  <span className="font-serif text-muted">
                    {versesFor(bible, searchRef.verseStart ? searchRef : { ...searchRef, verseStart: 1 })[0]?.text}
                  </span>
                </p>
              </button>
              <ResultButton adding={adding} planned={isPlanned(planned, searchRef)} submit />
            </div>
          ) : (
            <p className="px-3 py-2.5 text-faint">{searchNote ?? (/[a-z]{2,}\s+[a-z]{2,}/i.test(query) ? "No verse found with those words." : "No reference recognised yet.")}</p>
          )}
        </div>
      )}
    </form>
  );
}

/**
 * Beside a verse the search found: the Enter icon puts it on screen, as Enter does. While adding to
 * today's scriptures (the + in its header) it's a + that adds it, as Enter then does.
 */
function ResultButton({ adding, planned, submit, onClick }: { adding: boolean; planned: boolean; submit?: boolean; onClick?: () => void }) {
  if (adding && planned) return <span className="console-label mr-2 shrink-0 text-faint">Added</span>;
  return (
    <IconButton
      type={submit ? "submit" : "button"}
      label={adding ? "Add to today's scriptures" : "Show this verse"}
      // Adding keeps the focus in the search box, so the next verse can be typed straight away.
      onMouseDown={(e) => (adding || !submit) && e.preventDefault()}
      onClick={onClick}
      className="mr-1 h-8 w-8 opacity-60 group-hover:opacity-100"
    >
      {adding ? <Plus size={16} /> : <CornerDownLeft size={16} />}
    </IconButton>
  );
}
