"use client";

import { AudioLines, FileText, FileUp, Link2, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { CanvasView } from "@/components/canvas-view";
import { Button, IconButton } from "@/components/ui";
import { OFFICE_SLIDES } from "@/lib/media-urls";
import { HEARD_MOMENTS, MOMENT_NAMES, type HeardMoment } from "@/lib/slides/moments";
import { cleanTemplate, EVERY_SERVICE, TEMPLATE_COLUMNS, templateLabel, type SlideTemplate } from "@/lib/slides/templates";
import { supabaseBrowser } from "@/lib/supabase/client";

// The Slides page's own parts: bringing in the slides a church already uses,
// first on the page, and which of them are ready to be offered when that
// part of the service is heard (lib/slides/parts.ts).

/** What an import is started with: a file already picked, or a Google Slides link to paste. */
export type ImportFrom = File | "link" | undefined;

const EDGE = "border border-dashed border-accent/60 bg-bg";
const ACCEPT_OFFICE = OFFICE_SLIDES.map((e) => `.${e}`).join(",");

/** Files dropped on it start an import (left to the browser, one would open in place of the console). */
export function useDrop(onFile: (f: File) => void) {
  const [over, setOver] = useState(false);
  return {
    over,
    drop: {
      onDragOver: (e: React.DragEvent) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setOver(true);
      },
      onDragLeave: (e: React.DragEvent) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(false),
      onDrop: (e: React.DragEvent) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files[0];
        if (f) onFile(f);
      },
    },
  };
}

function Source({ icon, name, note, onClick }: { icon: ReactNode; name: string; note: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex items-center gap-3 rounded-lg bg-surface-2 py-2.5 pr-4 pl-3 text-left ring-1 ring-line transition hover:bg-surface-3 active:scale-[0.98]">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-accent-fill/15 text-accent">{icon}</span>
      <span className="min-w-0">
        <span className="block text-sm font-bold">{name}</span>
        <span className="block text-xs text-muted">{note}</span>
      </span>
    </button>
  );
}

/** Three slides as a church might have made them, fanned out. */
function Fan() {
  const slide = "corners-plain absolute flex aspect-video w-[52%] flex-col items-center justify-center overflow-hidden rounded-lg text-center shadow-pop ring-1 ring-line [container-type:inline-size]";
  const title = "text-[11cqw] leading-[1.05] font-bold";
  const line = "mt-[3cqw] text-[5cqw] leading-snug";
  return (
    <div aria-hidden className="relative mx-auto aspect-[10/7] w-full max-w-[500px]">
      <div className={`${slide} top-[3%] right-0 rotate-[5deg] bg-[linear-gradient(180deg,#f7f3ea,#e4dcc8)] font-serif text-[#7a1f1f]`}>
        <p className={title}>First timers</p>
        <p className={line}>We are glad you came</p>
      </div>
      <div className={`${slide} top-[14%] left-0 -rotate-[5deg] bg-[linear-gradient(180deg,#0f4c9c,#06224d)] text-white`}>
        <p className={`${title} uppercase`}>
          Welcome
          <br />
          to church
        </p>
      </div>
      <div className={`${slide} bottom-[2%] left-[22%] w-[58%]! rotate-[1.5deg] bg-[linear-gradient(160deg,#5b1fa6,#2a0a5e)] text-[#ffe08a]`}>
        <p className={`${title} uppercase`}>Offering</p>
        <p className={line}>Your Bank · 0123456789</p>
      </div>
    </div>
  );
}

/** A church with no presentations yet: its own slides first, templates for one that has none. */
export function BringSlides({ over, onImport, onNew, onTemplate, onAllTemplates }: { /** A file is being dragged over the page. */ over: boolean; onImport: (from: ImportFrom) => void; onNew: () => void; onTemplate: (t: SlideTemplate) => void; onAllTemplates: () => void }) {
  const picker = useRef<HTMLInputElement>(null);
  const pick = (kinds: string) => {
    if (!picker.current) return;
    picker.current.accept = kinds;
    picker.current.click();
  };
  const [templates, setTemplates] = useState<SlideTemplate[]>([]);
  useEffect(() => {
    let live = true;
    void supabaseBrowser()
      .from("slide_templates")
      .select(TEMPLATE_COLUMNS)
      .eq("published", true)
      .eq("category_id", EVERY_SERVICE)
      .order("created_at", { ascending: false })
      .limit(4)
      .then(({ data }) => live && setTemplates((data ?? []).flatMap((r) => cleanTemplate(r) ?? [])));
    return () => {
      live = false;
    };
  }, []);
  return (
    <div className="@container">
      <div className={`grid items-center gap-x-8 gap-y-6 overflow-hidden rounded-xl p-6 transition @3xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] @3xl:px-10 @3xl:py-6 ${EDGE} ${over ? "bg-accent-fill/[0.07]! border-accent!" : ""}`}>
        <div className="min-w-0">
          <h1 className="max-w-md text-balance text-2xl leading-[1.1] font-bold tracking-tight @3xl:text-[34px]">Bring the slides you already use</h1>
          <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-muted">Your offering, welcome and announcement slides come in looking the way they do now, animations included.</p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Source icon={<FileText size={18} />} name="PowerPoint" note="Stays editable" onClick={() => pick(ACCEPT_OFFICE)} />
            <Source icon={<Link2 size={18} />} name="Google Slides" note="Paste its link" onClick={() => onImport("link")} />
            <Source icon={<FileText size={18} />} name="PDF" note="Each page a slide" onClick={() => pick(".pdf")} />
          </div>
          <p className="mt-4 text-[13px] text-muted">{over ? "Drop it to import." : "Or drop a file here. Made in Canva? Download it as PowerPoint or PDF first."}</p>
          <input
            ref={picker}
            type="file"
            aria-label="Presentation to import"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) onImport(f);
            }}
          />
        </div>
        <div className="hidden @3xl:block">
          <Fan />
        </div>
      </div>
      <div className="mt-7 mb-3.5 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <h2 className="text-lg font-bold tracking-tight">No slides yet? {templates.length ? "Start with a template" : "Make your own"}</h2>
          {templates.length > 0 && <p className="mt-0.5 text-sm text-muted">Welcome, First timers, Offering, Announcements, Birthdays, Prayer and Closing. Change any word.</p>}
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={onNew}>
            Start blank
          </Button>
          <Button size="sm" variant="secondary" onClick={onAllTemplates}>
            All templates
          </Button>
        </div>
      </div>
      {templates.length > 0 && (
        <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,220px),1fr))] gap-4">
          {templates.map((t) => (
            <li key={t.id} className="min-w-0">
              <button type="button" onClick={() => onTemplate(t)} className="block w-full text-left">
                <span className="corners-plain relative block aspect-video overflow-hidden rounded-lg bg-black ring-1 ring-line transition hover:ring-ink/30">
                  <CanvasView doc={t.slides[0].canvas} still />
                </span>
                <span className="mt-2 block truncate text-sm font-bold">{templateLabel(t, "Every service")}</span>
                <span className="block text-xs text-muted">{t.slides.length} slides</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The first box among the presentations: another one in. */
export function ImportTile({ over, onImport }: { over: boolean; onImport: () => void }) {
  return (
    <button type="button" onClick={onImport} className={`flex h-full min-h-44 w-full flex-col items-center justify-center gap-1 rounded-xl p-5 text-center transition hover:border-accent ${EDGE} ${over ? "bg-accent-fill/[0.07]! border-accent!" : ""}`}>
      <span className="mb-2 grid h-9 w-9 place-items-center rounded-lg bg-accent-fill/15 text-accent">
        <FileUp size={18} />
      </span>
      <span className="text-sm font-bold">{over ? "Drop to import" : "Import slides"}</span>
      <span className="text-xs leading-relaxed text-muted">
        PowerPoint, Google Slides or PDF.
        <br />
        Drop a file here.
      </span>
    </button>
  );
}

const list = (names: string[]) => new Intl.ListFormat("en-GB", { type: "conjunction" }).format(names);

const listeners = new Set<() => void>();
const PUT_AWAY = (churchId: string) => `reedark.slides-ready-closed:${churchId}`;
/** Closed for good on this computer. While the page is first drawn: not shown, so it never flashes. */
function useClosed(churchId: string): [boolean, () => void] {
  const closed = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => {
      try {
        return localStorage.getItem(PUT_AWAY(churchId)) === "1";
      } catch {
        return false;
      }
    },
    () => true,
  );
  return [
    closed,
    () => {
      try {
        localStorage.setItem(PUT_AWAY(churchId), "1");
      } catch {}
      listeners.forEach((l) => l());
    },
  ];
}

/** Which parts of a service have a slide ready to be offered, and which don't. Gone once they all do, or it's closed. */
export function ReadyStrip({ churchId, ready, unfilled, onTemplate }: { churchId: string; ready: ReadonlySet<HeardMoment>; /** With a slide that still has its template's example words. */ unfilled: HeardMoment[]; onTemplate: () => void }) {
  const [closed, close] = useClosed(churchId);
  const has = HEARD_MOMENTS.filter((m) => ready.has(m)).map((m) => MOMENT_NAMES[m]);
  const lacks = HEARD_MOMENTS.filter((m) => !ready.has(m) && !unfilled.includes(m)).map((m) => MOMENT_NAMES[m]);
  const waiting = unfilled.map((m) => MOMENT_NAMES[m]);
  if (closed || (!lacks.length && !waiting.length)) return null;
  return (
    <div className="mb-5 flex flex-wrap items-center gap-x-3.5 gap-y-2 rounded-lg bg-surface-2 py-2 pr-2 pl-4">
      <AudioLines size={18} aria-hidden className="shrink-0 text-accent" />
      <p className="min-w-0 flex-1 basis-64 text-sm leading-relaxed">
        {has.length ? (
          <>
            <b>Ready when {has.length > 1 ? "they’re" : "it’s"} called for:</b> {list(has)}. <span className="text-muted">
              {waiting.length > 0 && `${list(waiting)} still ${waiting.length > 1 ? "have" : "has"} the template’s example words. `}
              {lacks.length > 0 && `${list(lacks)} ${lacks.length > 1 ? "have" : "has"} no slide yet.`}
            </span>
          </>
        ) : (
          <>
            <b>Your Offering slide, ready when it&rsquo;s time.</b> <span className="text-muted">Import your Welcome, Offering and Announcements slides, and each is offered when that part starts.</span>
          </>
        )}
      </p>
      {lacks.length > 0 && (
        <Button size="sm" variant="outline" onClick={onTemplate}>
          Use a template
        </Button>
      )}
      <IconButton label="Close" onClick={close} className="h-8 w-8">
        <X size={16} />
      </IconButton>
    </div>
  );
}

/** What a presentation, or a slide, is offered for. */
export function ReadyFor({ parts }: { parts: HeardMoment[] }) {
  if (!parts.length) return null;
  const names = parts.map((p) => MOMENT_NAMES[p]).join(", ");
  return (
    <span className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-accent" title={`Offered to you when it's heard starting: ${names}`}>
      <AudioLines size={13} aria-hidden className="shrink-0" />
      <span className="truncate">{names}</span>
    </span>
  );
}
