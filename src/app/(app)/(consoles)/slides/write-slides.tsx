"use client";

import { ChevronLeft, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CanvasView } from "@/components/canvas-view";
import { Button } from "@/components/ui";
import type { LookKey } from "@/lib/slides/canvas";
import { buildSlide, saidTitle, type Said } from "@/lib/slides/looks";
import { readWords } from "@/lib/slides/write";
import { LookPicker } from "./look-picker";
import { SaidDialog } from "./said-dialog";

// "Write it, get slides": the announcements as the church sends them round,
// typed or pasted, each a slide beside them as they're read
// (lib/slides/write.ts: no AI). What was picked out is marked in the words;
// a slide is clicked to change it; one look for them all.

export type WriteInto = "every" | "new" | "open";

const EXAMPLE = `1. Midweek service holds this Wednesday, 6pm, main auditorium. Come with a friend.

2. Believers' class starts next Sunday, 8am. Register at the information desk.

3. Happy birthday to Ada Obi and Tunde Bello`;

/** The words with what was picked out marked, drawn behind the box they're typed in: the two must wrap alike. */
const BOX = "w-full px-4 py-3.5 text-[15px] leading-[1.6] whitespace-pre-wrap [overflow-wrap:anywhere]";

export function WriteSlides({
  text,
  onText,
  look: firstLook,
  into: places,
  earlier,
  onAdd,
  onClose,
}: {
  /** The words so far: kept by the Slides page, so leaving and coming back loses nothing. */
  text: string;
  onText: (text: string) => void;
  look: LookKey;
  /** Where they can go, and why one can't be chosen now. */
  into: { key: WriteInto; label: string; closed?: string }[];
  /** How many slides Announcements and Birthdays have now, that the new ones can take the place of. */
  earlier: { announcements: number; birthdays: number };
  onAdd: (slides: Said[], look: LookKey, into: WriteInto, replace: boolean) => Promise<string | void>;
  onClose: () => void;
}) {
  const [look, setLook] = useState(firstLook);
  const [into, setInto] = useState<WriteInto>(() => places.find((p) => !p.closed)?.key ?? places[0].key);
  const [replace, setReplace] = useState(true);
  /** Slides changed by hand (or left out: null), by the words they came from. */
  const [changed, setChanged] = useState<Record<string, Said | null>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const read = useMemo(() => readWords(text), [text]);
  const slides = useMemo(
    () =>
      read.slides.flatMap((w) => {
        const said = w.from in changed ? changed[w.from] : w.said;
        return said ? [{ from: w.from, said, doc: buildSlide(said, look) }] : [];
      }),
    [read, changed, look],
  );
  const open = slides.find((s) => s.from === editing);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => box.current?.focus(), []);
  // The marks scroll with the words.
  const under = useRef<HTMLDivElement>(null);
  const marked = useMemo(() => {
    const out: { t: string; on: boolean }[] = [];
    let at = 0;
    for (const m of read.marks) {
      out.push({ t: text.slice(at, m.start), on: false }, { t: text.slice(m.start, m.end), on: true });
      at = m.end;
    }
    // A last empty line takes up its room, as it does in the box.
    return [...out, { t: `${text.slice(at)}\n`, on: false }];
  }, [read, text]);
  // What the new ones would take the place of: only the parts they fill.
  const births = slides.some((s) => s.said.kind === "names");
  const others = slides.some((s) => s.said.kind !== "names");
  const old = (others ? earlier.announcements : 0) + (births ? earlier.birthdays : 0);
  const add = async () => {
    setBusy(true);
    setError("");
    const problem = await onAdd(slides.map((s) => s.said), look, into, into === "every" && replace && old > 0);
    setBusy(false);
    if (problem) setError(problem);
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 sm:gap-3 lg:gap-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 card px-3 py-3">
        <button type="button" onClick={onClose} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full pr-3.5 pl-2 text-sm font-bold text-muted transition hover:bg-surface-2 hover:text-ink">
          <ChevronLeft size={18} /> Back
        </button>
        <div className="min-w-0 flex-1 basis-56">
          <h1 className="truncate text-base font-bold">Write it, get slides</h1>
          <p className="truncate text-xs text-muted">Paste the announcements the way you&rsquo;d send them on WhatsApp</p>
        </div>
        <Button size="sm" className="h-9!" loading={busy} disabled={!slides.length} onClick={() => void add()}>
          {!busy && <Plus size={15} />} Add {slides.length > 0 ? `${slides.length} slide${slides.length === 1 ? "" : "s"}` : "slides"}
        </Button>
      </div>
      <div className="grid min-h-0 flex-1 gap-4 sm:gap-3 lg:grid-cols-[minmax(300px,2fr)_minmax(0,4fr)] lg:gap-4">
        <section aria-label="Your words" className="flex min-h-[300px] flex-col card p-4 lg:min-h-0">
          <div className="inset-field relative min-h-0 flex-1 overflow-hidden rounded-xl bg-bg">
            <div ref={under} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
              <div className={`${BOX} text-transparent`}>
                {marked.map((m, i) =>
                  m.on ? (
                    <mark key={i} className="rounded-[3px] bg-accent-fill/25 text-transparent">
                      {m.t}
                    </mark>
                  ) : (
                    m.t
                  ),
                )}
              </div>
            </div>
            <textarea
              ref={box}
              value={text}
              onChange={(e) => onText(e.target.value.slice(0, 12_000))}
              onScroll={(e) => under.current && (under.current.scrollTop = e.currentTarget.scrollTop)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Escape") e.currentTarget.blur();
              }}
              placeholder={EXAMPLE}
              aria-label="Your announcements"
              spellCheck={false}
              className={`${BOX} absolute inset-0 h-full resize-none [scrollbar-width:none] bg-transparent outline-none placeholder:text-faint`}
            />
          </div>
          <p className="mt-3 text-[13px] leading-relaxed text-muted">Dates, times, names and account numbers are picked out as you type. Check them before you add the slides.</p>
        </section>
        <section aria-label="The slides" className="@container flex min-h-[320px] flex-col card p-4 lg:min-h-0">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pb-4">
            <LookPicker value={look} onPick={setLook} />
            {places.length > 1 && (
              <div role="radiogroup" aria-label="Where they go" className="flex flex-wrap gap-1 rounded-lg bg-surface-2 p-1">
                {places.map((p) => (
                  <button key={p.key} type="button" role="radio" aria-checked={into === p.key} disabled={!!p.closed} title={p.closed} onClick={() => setInto(p.key)} className={`h-7 rounded-md px-2.5 text-[13px] font-semibold transition disabled:opacity-45 ${into === p.key ? "bg-bg text-ink shadow-card" : "text-muted hover:text-ink"}`}>
                    {p.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          {into === "every" && old > 0 && slides.length > 0 && (
            <label className="mb-4 flex cursor-pointer items-center gap-2.5 text-sm">
              <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} className="h-4 w-4 accent-[var(--accent-fill)]" />
              Take the place of the {old} slide{old === 1 ? "" : "s"} there now
            </label>
          )}
          {error && (
            <p role="alert" className="mb-3 text-sm font-semibold text-negative-ink">
              {error}
            </p>
          )}
          {slides.length ? (
            <ol className="-m-1 grid min-h-0 flex-1 grid-cols-1 content-start gap-3 overflow-y-auto p-1 @md:grid-cols-2 @2xl:grid-cols-3">
              {slides.map((s, i) => (
                // The first large, so the look is easy to judge.
                <li key={s.from} className={`min-w-0 ${i === 0 && slides.length > 2 ? "@2xl:col-span-2 @2xl:row-span-2" : ""}`}>
                  <button type="button" onClick={() => setEditing(s.from)} aria-label={`Change ${saidTitle(s.said)}`} className="corners-plain relative block aspect-video w-full overflow-hidden rounded-lg ring-1 ring-line transition hover:ring-2 hover:ring-accent">
                    <CanvasView doc={s.doc} still />
                  </button>
                </li>
              ))}
              <li className="flex items-center text-[13px] text-muted">Click a slide to change it.</li>
            </ol>
          ) : (
            <div className="grid flex-1 place-items-center rounded-xl border border-dashed border-line-strong p-6 text-center text-sm text-muted">
              <p className="max-w-xs">{text.trim() ? "Keep going: each announcement becomes a slide here." : "Your slides appear here as you type or paste, one for each announcement."}</p>
            </div>
          )}
        </section>
      </div>
      {open && (
        <SaidDialog
          key={open.from}
          heading="Change this slide"
          initial={open.said}
          look={look}
          kinds
          saveLabel="Done"
          onSave={(said) => {
            setChanged((c) => ({ ...c, [open.from]: said }));
            setEditing(null);
          }}
          onRemove={() => {
            setChanged((c) => ({ ...c, [open.from]: null }));
            setEditing(null);
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
