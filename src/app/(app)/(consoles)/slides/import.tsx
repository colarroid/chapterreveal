"use client";

import { ArrowRight, FileUp, Link2, Presentation, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ErrorToast } from "@/components/error-toast";
import { OFFICE_SLIDES } from "@/lib/media-urls";
import { preparePptx, type PptxPage } from "@/lib/slides/pptx";
import { importPptx, readyPptx, saveGroups } from "@/lib/slides/pptx-import";
import { readPdfPages } from "@/lib/slides/pdf-pages";
import { CANVAS_H, CANVAS_W, type CanvasDoc } from "@/lib/slides/canvas";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Cancelled, showingTasks, startTask, stopIfCancelled, type TaskHandle } from "@/lib/background-tasks";
import { useLeaveWarning } from "@/lib/use-leave-warning";
import { useConsoleActive } from "../active";
import type { ImportFrom } from "./slides-home";

// Importing a presentation into the open one, with nothing to choose: a
// PowerPoint file or a Google Slides link comes in editable, read here in
// the browser exactly as designed (lib/slides/pptx-import.ts: every shape
// and text box a layer, words editable in their own fonts, animations kept).
// A PDF is read here too (lib/slides/pdf-pages.ts): each page a picture,
// uploaded one at a time. A PDF or presentation that can't be read that way comes in as it is:
// each page a picture (app/api/slides/import; PowerPoint converted by
// Cloudinary first, so the console asks every few seconds until it's ready).

/**
 * The largest PowerPoint or PDF imported. Cloudinary's plan can cap lower:
 * then it refuses the file, and the console says so plainly (below).
 */
const OFFICE_MAX = 100 * 1024 * 1024;
const PDF_MAX = 100 * 1024 * 1024;
const POLL_MS = 3000;
/** A PDF longer than this comes in as its first this-many pages (as api/slides/import). */
const PDF_PAGES_MAX = 200;
/** PowerPoint taking longer than this to convert is given up on. */
const CONVERT_MAX_MS = 4 * 60_000;
const ACCEPT = [...OFFICE_SLIDES.map((e) => `.${e}`), ".pdf"].join(",");

type Phase = { kind: "idle" } | { kind: "fetching" } | { kind: "words"; done: number; of: number } | { kind: "uploading"; progress: number } | { kind: "converting" } | { kind: "adding" };

const extOf = (name: string) => name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";

/** Read into pages, but they couldn't be saved: said as it is, not tried another way. */
class SaveFailed extends Error {}
/** A PDF pdf.js couldn't open: it goes up whole instead. */
class NotRead extends Error {}

/** A font a presentation brought, into this app's deck-fonts storage (kept once: its name is its contents): its address. */
async function uploadFont(path: string, data: Uint8Array): Promise<string | null> {
  const storage = supabaseBrowser().storage.from("deck-fonts");
  const { error } = await storage.upload(path, new Blob([data as BlobPart], { type: "font/ttf" }), { contentType: "font/ttf", upsert: false, cacheControl: "31536000" });
  // Already there (an earlier import brought the same font): that copy.
  if (error && !/exist|duplicate/i.test(error.message)) return null;
  return storage.getPublicUrl(path).data.publicUrl;
}

async function post<T>(body: Record<string, unknown>): Promise<T> {
  const res = await fetch("/api/slides/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "The import didn't work. Try again.");
  return data;
}

/** Why a file can't be imported, or null when it can. */
function fileProblem(file: File): string | null {
  const ext = extOf(file.name);
  if (ext === "key") return "Keynote files can't be imported directly. In Keynote, choose File, Export To, PDF, and import that.";
  if (ext === "odp") return "Save the presentation as PowerPoint (.pptx) or PDF, and import that.";
  if (ext !== "pdf" && !(OFFICE_SLIDES as readonly string[]).includes(ext)) return "Use a PowerPoint file (.pptx or .ppt) or a PDF.";
  if (ext !== "pdf" && file.size > OFFICE_MAX) return "This PowerPoint is over 100 MB. In PowerPoint, choose File, Compress Pictures, or save it as a PDF and import that.";
  if (ext === "pdf" && file.size > PDF_MAX) return "This PDF is over 100 MB. Export it again at a smaller size.";
  return null;
}

export function ImportPresentation<S>({
  churchId,
  deckId,
  onAdded,
  onCancel,
  uploadPicture,
  keepVideos = false,
  from,
}: {
  churchId: string;
  deckId: string;
  /** `name`: what the file, or the Google presentation, was called. */
  onAdded: (slides: S[], note: string, name: string) => void;
  onCancel: () => void;
  /** A picture from the file (a layer that moves), into the church's storage. */
  uploadPicture: (file: File) => Promise<{ url: string; public_id: string } | { error: string }>;
  /** Its videos kept on this computer, to play from here (every plan: nothing is uploaded). Off: left out, and said. */
  keepVideos?: boolean;
  /** Started with a file already picked, or on pasting a link. */
  from?: ImportFrom;
}) {
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  /** What's coming in (shown while it does). */
  const [source, setSource] = useState("");
  /** What it was called, to name a new presentation: "" when only Google knows. */
  const called = useRef("");
  const comesFrom = (name: string, title = name.replace(/\.[a-z0-9]{2,5}$/i, "")) => {
    setSource(name);
    called.current = title.replace(/_+/g, " ").trim().slice(0, 80);
  };
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const busy = phase.kind !== "idle";
  // Ask before a refresh or close cuts off an import.
  useLeaveWarning(busy);

  // Going on while the operator is in another console: the pill at the bottom says how far, and how it ended (lib/background-tasks).
  const task = useRef<TaskHandle | null>(null);
  const consoleActive = useConsoleActive();
  useEffect(() => showingTasks("slides", consoleActive), [consoleActive]);
  /** Stopped from the pill (its Cancel): throws Cancelled, between the import's steps. */
  const stopIfStopped = () => stopIfCancelled(task.current?.signal);
  /** Stopped: back as it was, nothing to say. */
  const stopped = () => {
    task.current = null;
    setPhase({ kind: "idle" });
  };
  const imported = (slides: S[], note?: string) => {
    setPhase({ kind: "idle" });
    const said = note ?? `${slides.length} slide${slides.length === 1 ? "" : "s"} imported.`;
    task.current?.done(said);
    task.current = null;
    onAdded(slides, said, called.current);
  };
  const done = (r: { slides: S[]; pages: number; capped: boolean }, fellBack = false) =>
    imported(
      r.slides,
      r.capped
        ? `The first ${r.slides.length} of its ${r.pages} slides were imported.`
        : fellBack
          ? `${r.slides.length} slide${r.slides.length === 1 ? "" : "s"} imported as pictures: this one couldn't be read for editing.`
          : undefined,
    );

  /** A PowerPoint, read here: every slide a page of layers, saved a few at a time. With what to tell the operator. */
  async function importEditable(bytes: Uint8Array): Promise<{ slides: S[]; note?: string }> {
    setPhase({ kind: "words", done: 0, of: 0 });
    const made = await importPptx(bytes, { churchId, uploadPicture, keepVideos, uploadFont, progress: (d, of) => {
        stopIfStopped();
        setPhase({ kind: "words", done: d, of });
      } });
    if (!made.length) throw new Error("No slides");
    setPhase({ kind: "adding" });
    const added: S[] = [];
    for (const group of saveGroups(made.map(({ title, doc }) => ({ title, doc })))) {
      // Stopped part way: the ones saved stay (and are said).
      if (task.current?.signal.aborted) {
        if (!added.length) throw new Cancelled();
        return { slides: added, note: `Stopped: ${added.length} of its ${made.length} slides were imported.` };
      }
      try {
        const r = await post<{ slides: S[] }>({ action: "designed", deck_id: deckId, designed: group });
        added.push(...r.slides);
      } catch (e) {
        // Some saved: those stay, and the operator hears how far it got.
        if (added.length) return { slides: added, note: `${added.length} of its ${made.length} slides were imported; the rest couldn't be saved (${(e as Error).message}). Try importing again.` };
        throw new SaveFailed(`The slides were read but couldn't be saved: ${(e as Error).message}`);
      }
    }
    const media = made.reduce((n, p) => n + (p.media ?? 0), 0);
    const count = `${added.length} slide${added.length === 1 ? "" : "s"} imported.`;
    return {
      slides: added,
      note: media
        ? keepVideos
          ? `${count} ${media === 1 ? "A video or sound in it" : `${media} videos or sounds in it`} couldn't come in (linked or online, or no room on this computer): add ${media === 1 ? "it" : "them"} as a video slide.`
          : `${count} Videos in a presentation need a paid plan, so ${media === 1 ? "its video was" : `its ${media} videos were`} left out.`
        : undefined,
    };
  }

  /**
   * A PDF, read here (lib/slides/pdf-pages.ts): each page a picture, uploaded
   * one at a time, so the PDF itself never goes up whole and Cloudinary's
   * per-file limit doesn't apply to it. Throws NotRead when pdf.js can't open it.
   */
  async function importPdf(bytes: Uint8Array, name: string): Promise<{ slides: S[]; note?: string }> {
    setPhase({ kind: "words", done: 0, of: 0 });
    const title = name.replace(/\.[a-z0-9]+$/i, "").trim().slice(0, 100) || "Imported";
    const made: { title: string; doc: CanvasDoc }[] = [];
    let opened = false;
    let pages = 0;
    try {
      pages = await readPdfPages(bytes, {
        max: PDF_PAGES_MAX,
        opened: () => (opened = true),
        page: async ({ picture, width, height }, i, of) => {
          stopIfStopped();
          setPhase({ kind: "words", done: i, of });
          const up = await uploadPicture(new File([picture], `${title}-${i + 1}.jpg`, { type: "image/jpeg" }));
          if ("error" in up) throw new SaveFailed(`Page ${i + 1} couldn't be uploaded: ${up.error}`);
          // The page is the background: filling ReedArk's 16:9 page, or (another shape) all of it in the middle.
          const fills = Math.abs(width / height - CANVAS_W / CANVAS_H) < 0.02;
          made.push({ title: of > 1 ? `${title} ${i + 1}` : title, doc: { v: 1, background: { color: "#000000", image: up.url, public_id: up.public_id, ...(!fills && { fit: "contain" }), dim: 0 }, layers: [] } as CanvasDoc });
        },
      });
    } catch (e) {
      if (e instanceof SaveFailed || e instanceof Cancelled || opened) throw e;
      throw new NotRead();
    }
    if (!made.length) throw new NotRead();
    setPhase({ kind: "adding" });
    const added: S[] = [];
    for (const group of saveGroups(made)) {
      if (task.current?.signal.aborted) {
        if (!added.length) throw new Cancelled();
        return { slides: added, note: `Stopped: ${added.length} of its ${made.length} pages were imported.` };
      }
      try {
        added.push(...(await post<{ slides: S[] }>({ action: "designed", deck_id: deckId, designed: group })).slides);
      } catch (e) {
        if (added.length) return { slides: added, note: `${added.length} of its ${made.length} pages were imported; the rest couldn't be saved (${(e as Error).message}). Try importing again.` };
        throw new SaveFailed(`The pages were read but couldn't be saved: ${(e as Error).message}`);
      }
    }
    return { slides: added, note: pages > PDF_PAGES_MAX ? `The first ${added.length} of its ${pages} pages were imported.` : undefined };
  }

  async function importFile(file: File) {
    setError("");
    const problem = fileProblem(file);
    if (problem) return setError(problem);
    comesFrom(file.name);
    const office = extOf(file.name) !== "pdf";
    try {
      let fellBack = false;
      if (extOf(file.name) === "pdf") {
        try {
          const r = await importPdf(new Uint8Array(await file.arrayBuffer()), file.name);
          return imported(r.slides, r.note);
        } catch (e) {
          // pdf.js couldn't open it (a password, a damaged file): up as it is, below.
          if (!(e instanceof NotRead)) throw e;
        }
      }
      if (extOf(file.name) === "pptx") {
        try {
          const r = await importEditable(new Uint8Array(await file.arrayBuffer()));
          return imported(r.slides, r.note);
        } catch (e) {
          // Read, but not saved: the reason, not a second try as pictures
          // (a big file with a video in it then failed at Cloudinary with
          // nothing said: The Hope Nation Church, 2026-11-29).
          if (e instanceof SaveFailed || e instanceof Cancelled) throw e;
          // Not readable that way: as it is, below.
          fellBack = true;
        }
      }
      setPhase({ kind: "uploading", progress: 0 });
      // As pictures (lib/slides/pptx.ts): its transitions, notes and titles
      // come along, and its builds become a picture per click. If it can't
      // be read, the file goes up as it is.
      let pages: PptxPage[] | null = null;
      if (extOf(file.name) === "pptx") {
        try {
          const prepared = preparePptx(new Uint8Array(await file.arrayBuffer()));
          if (prepared.pages.length) pages = prepared.pages;
          if (prepared.rewritten) file = new File([prepared.bytes as BlobPart], file.name, { type: file.type });
        } catch {
          pages = null;
        }
      }
      stopIfStopped();
      const signed = await post<{ url: string; fields: Record<string, string>; public_id: string }>({ action: "sign", file: file.name });
      const form = new FormData();
      for (const [k, v] of Object.entries(signed.fields)) form.append(k, v);
      form.append("file", file, file.name);
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        const signal = task.current?.signal;
        if (signal?.aborted) return reject(new Cancelled());
        signal?.addEventListener("abort", () => xhr.abort(), { once: true });
        xhr.onabort = () => reject(new Cancelled());
        xhr.open("POST", signed.url);
        xhr.upload.onprogress = (e) => e.total && setPhase({ kind: "uploading", progress: e.loaded / e.total });
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) return resolve();
          const message = String(JSON.parse(xhr.responseText || "{}").error?.message ?? "");
          // The account's PowerPoint conversion (Cloudinary's Aspose add-on) isn't switched on.
          // Cloudinary's own words go at the end, for whoever sets the account up.
          if (/aspose|raw_convert|add-?on/i.test(message)) reject(new Error(`PowerPoint files can't be imported right now. Save it as a PDF (File, Save As, PDF) and import that. (Cloudinary: ${message})`));
          // Over what the account's Cloudinary plan takes, though under 100 MB.
          else if (/file size too large|too large/i.test(message))
            reject(new Error(office ? "This PowerPoint is too big to import. In PowerPoint, choose File, Compress Pictures, or save it as a PDF and import that." : "This PDF is too big to import. Export it again at a smaller size."));
          else reject(new Error(message ? `Upload failed: ${message}` : "Upload failed."));
        };
        xhr.onerror = () => reject(new Error("Upload failed. Check the connection and try again."));
        xhr.send(form);
      });
      // PowerPoint: converted to a PDF by Cloudinary, which takes a moment.
      setPhase({ kind: office ? "converting" : "adding" });
      const started = Date.now();
      for (;;) {
        stopIfStopped();
        const r = await post<{ pending?: boolean; slides: S[]; pages: number; capped: boolean }>({ action: "add", public_id: signed.public_id, deck_id: deckId, title: file.name, ...(pages && { pages }) });
        if (!r.pending) return done(r, fellBack);
        if (Date.now() - started > CONVERT_MAX_MS) throw new Error("The conversion is taking too long. Save the PowerPoint as a PDF and import that instead.");
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      }
    } catch (e) {
      if (e instanceof Cancelled) return stopped();
      setPhase({ kind: "idle" });
      setError(e instanceof Error ? e.message : "The import didn't work. Try again.");
    }
  }

  /**
   * A Google Slides link: as a PowerPoint, read here (editable). If Google
   * won't give it as one, or it can't be read, its PDF comes in as it is.
   */
  async function importLink() {
    setError("");
    const url = link.trim();
    comesFrom("Google Slides", "");
    setPhase({ kind: "fetching" });
    let copy: { url: string; public_id: string; title: string } | null = null;
    try {
      copy = await post<{ url: string; public_id: string; title: string }>({ action: "link-pptx", url, deck_id: deckId });
      if (copy.title) comesFrom(copy.title);
      stopIfStopped();
      const res = await fetch(copy.url, { signal: task.current?.signal });
      if (!res.ok) throw new Error("Couldn't read it");
      const added = await importEditable(new Uint8Array(await res.arrayBuffer()));
      return imported(added.slides, added.note);
    } catch (e) {
      if (e instanceof Cancelled || (e instanceof DOMException && e.name === "AbortError")) return stopped();
      // Not shared: no way in either way. Say how. (Read but not saved: the reason.)
      if (e instanceof SaveFailed || (!copy && e instanceof Error && /share|Paste the link/i.test(e.message))) {
        setPhase({ kind: "idle" });
        return setError(e.message);
      }
    } finally {
      if (copy) void post({ action: "drop", public_id: copy.public_id, deck_id: deckId }).catch(() => {});
    }
    try {
      stopIfStopped();
      setPhase({ kind: "adding" });
      done(await post<{ slides: S[]; pages: number; capped: boolean }>({ action: "link", url, deck_id: deckId }), true);
    } catch (e) {
      if (e instanceof Cancelled) return stopped();
      setPhase({ kind: "idle" });
      setError(e instanceof Error ? e.message : "The import didn't work. Try again.");
    }
  }

  // Picked before this opened: it starts by itself, once.
  const begun = useRef(false);
  useEffect(() => {
    if (!(from instanceof File) || begun.current) return;
    begun.current = true;
    void importFile(from);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, with the file it opened with
  }, []);

  // How far along: a share of the bar when it's known.
  const share = phase.kind === "words" && phase.of ? Math.min(1, (phase.done + 1) / phase.of) : phase.kind === "uploading" ? phase.progress : null;
  // The task follows the import: how far while it runs, and why it stopped if it fails.
  useEffect(() => {
    if (!busy) return;
    task.current ??= startTask("slides", "Importing a presentation", "/slides", true);
    task.current.progress(share, `Importing ${source || "a presentation"}`);
  }, [busy, share, source]);
  useEffect(() => {
    if (!error || !task.current) return;
    task.current.failed(`Import failed: ${error}`);
    task.current = null;
  }, [error]);

  const step =
    phase.kind === "fetching"
      ? "Getting the presentation from Google"
      : phase.kind === "words"
        ? phase.of
          ? `Reading slide ${Math.min(phase.done + 1, phase.of)} of ${phase.of}`
          : "Opening the presentation"
        : phase.kind === "uploading"
          ? `Uploading ${Math.round(phase.progress * 100)}%`
          : phase.kind === "converting"
            ? "Converting the slides"
            : "Adding the slides";

  return (
    <div className="w-full overflow-hidden rounded-2xl bg-surface text-ink shadow-[0_0_0_1px_var(--line),0_12px_40px_-12px_rgba(0,0,0,0.35)]">
      <div className="flex items-start gap-3 px-5 pt-5 pb-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface-2 ring-1 ring-line">
          <Presentation size={18} />
        </span>
        <div className="min-w-0 flex-1 pt-0.5">
          <h2 className="text-[15px] leading-tight font-semibold tracking-[-0.01em]">Import a presentation</h2>
          <p className="mt-1 text-[13px] text-muted">PowerPoint and Google Slides come in editable, with their animations. PDFs come in as they are.</p>
        </div>
        <button type="button" onClick={onCancel} disabled={busy} aria-label="Close" title="Close" className="-mt-1 -mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-ink disabled:opacity-40">
          <X size={16} />
        </button>
      </div>

      <div className="px-5 pb-5">
        {busy ? (
          // Coming in: what, how far, and to keep the page open.
          <div className="rounded-xl bg-surface-2 p-4 ring-1 ring-line" aria-live="polite">
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-bg ring-1 ring-line">
                <FileUp size={16} className="text-muted" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold">{source}</p>
                <p className="text-xs text-muted tabular-nums">{step}</p>
              </div>
            </div>
            <div className="mt-3.5 h-1.5 overflow-hidden rounded-full bg-bg">
              {share === null ? (
                <div className="import-indeterminate h-full w-1/3 rounded-full bg-accent-fill" />
              ) : (
                <div className="h-full rounded-full bg-accent-fill transition-[width] duration-300 ease-out" style={{ width: `${Math.max(4, share * 100)}%` }} />
              )}
            </div>
            <p className="mt-2.5 text-[11px] text-faint">{phase.kind === "converting" ? "This can take a minute or two. " : ""}Keep this page open until it&rsquo;s done.</p>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                input.current?.click();
                readyPptx();
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const file = e.dataTransfer.files[0];
                if (file) void importFile(file);
              }}
              className={`group flex w-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed px-4 py-8 text-center transition ${
                dragging ? "border-accent bg-accent-fill/[0.06]" : "border-line-strong bg-surface-2/60 hover:border-ink/25 hover:bg-surface-2"
              }`}
            >
              <span className={`grid h-12 w-12 place-items-center rounded-full bg-bg ring-1 ring-line transition duration-200 ${dragging ? "-translate-y-0.5 scale-105" : "group-hover:-translate-y-0.5"}`}>
                <FileUp size={20} />
              </span>
              <span>
                <span className="block text-sm font-semibold">{dragging ? "Drop to import" : "Drop a presentation here"}</span>
                <span className="mt-0.5 block text-[13px] text-muted">
                  or <span className="font-medium text-ink underline decoration-line-strong underline-offset-4">browse your files</span>
                </span>
              </span>
              <span className="flex flex-wrap justify-center gap-1.5">
                {["PPTX", "PDF", "Up to 100 MB"].map((t) => (
                  <span key={t} className="rounded-full bg-bg px-2 py-0.5 text-[11px] font-medium text-muted ring-1 ring-line">
                    {t}
                  </span>
                ))}
              </span>
            </button>
            <input
              ref={input}
              type="file"
              accept={ACCEPT}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void importFile(file);
                e.target.value = "";
              }}
            />
            <div className="my-4 flex items-center gap-3 text-[11px] font-medium tracking-[0.08em] text-faint uppercase">
              <span className="h-px flex-1 bg-line" />
              or
              <span className="h-px flex-1 bg-line" />
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (link.trim()) void importLink();
              }}
              className="flex h-11 items-center gap-2 rounded-xl bg-surface-2 pr-1.5 pl-3 ring-1 ring-line transition field-glow"
            >
              <Link2 size={15} className="shrink-0 text-faint" />
              <label className="min-w-0 flex-1">
                <span className="sr-only">Google Slides link</span>
                <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Paste a Google Slides link" autoFocus={from === "link"} className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-faint" />
              </label>
              <button
                type="submit"
                disabled={!link.trim()}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-ink px-3 text-[13px] font-semibold text-bg transition hover:opacity-90 active:scale-[0.97] disabled:opacity-30"
              >
                Import <ArrowRight size={14} />
              </button>
            </form>
            <p className="mt-2 text-[11px] text-faint">The link needs sharing set to &ldquo;Anyone with the link&rdquo;. From Keynote or Canva, export as PowerPoint or PDF first.</p>
          </>
        )}
      </div>
      {error && <ErrorToast message={error} onClose={() => setError("")} />}
    </div>
  );
}
