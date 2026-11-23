"use client";

import { FileUp, Link2, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button, Dots, Notice } from "@/components/ui";
import { OFFICE_SLIDES } from "@/lib/media-urls";
import { preparePptx, type PptxPage } from "@/lib/slides/pptx";
import { useLeaveWarning } from "@/lib/use-leave-warning";

// Importing a presentation into the open one: a PowerPoint
// file, a PDF (what Google Slides, Keynote and Canva export), or a Google
// Slides link. Every slide comes in as a picture slide, exactly as it was
// designed (app/api/slides/import). PowerPoint is converted by Cloudinary
// first, so the console asks every few seconds until it's ready. A .pptx
// keeps its transitions, speaker notes and click builds (lib/slides/pptx.ts).

/**
 * The largest PowerPoint or PDF imported. Cloudinary's plan can cap lower:
 * then it refuses the file, and the console says so plainly (below).
 */
const OFFICE_MAX = 100 * 1024 * 1024;
const PDF_MAX = 100 * 1024 * 1024;
const POLL_MS = 3000;
/** PowerPoint taking longer than this to convert is given up on. */
const CONVERT_MAX_MS = 4 * 60_000;
const ACCEPT = [...OFFICE_SLIDES.map((e) => `.${e}`), ".pdf"].join(",");

type Phase = { kind: "idle" } | { kind: "uploading"; progress: number } | { kind: "converting" } | { kind: "adding" };

const extOf = (name: string) => name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";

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

export function ImportPresentation<S>({ deckId, onAdded, onCancel }: { deckId: string; onAdded: (slides: S[], note: string) => void; onCancel: () => void }) {
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const busy = phase.kind !== "idle";
  // Ask before a refresh or close cuts off an import.
  useLeaveWarning(busy);

  const done = (r: { slides: S[]; pages: number; capped: boolean }) => {
    setPhase({ kind: "idle" });
    onAdded(r.slides, r.capped ? `The first ${r.slides.length} of its ${r.pages} slides were imported.` : `${r.slides.length} slide${r.slides.length === 1 ? "" : "s"} imported.`);
  };

  async function importFile(file: File) {
    setError("");
    const problem = fileProblem(file);
    if (problem) return setError(problem);
    const office = extOf(file.name) !== "pdf";
    try {
      setPhase({ kind: "uploading", progress: 0 });
      // A .pptx is read first (lib/slides/pptx.ts): its transitions, notes and
      // titles come along, and its builds become a picture per click. If it
      // can't be read, the file goes up as it is, as before.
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
      const signed = await post<{ url: string; fields: Record<string, string>; public_id: string }>({ action: "sign", file: file.name });
      const form = new FormData();
      for (const [k, v] of Object.entries(signed.fields)) form.append(k, v);
      form.append("file", file, file.name);
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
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
        const r = await post<{ pending?: boolean; slides: S[]; pages: number; capped: boolean }>({ action: "add", public_id: signed.public_id, deck_id: deckId, title: file.name, ...(pages && { pages }) });
        if (!r.pending) return done(r);
        if (Date.now() - started > CONVERT_MAX_MS) throw new Error("The conversion is taking too long. Save the PowerPoint as a PDF and import that instead.");
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      }
    } catch (e) {
      setPhase({ kind: "idle" });
      setError(e instanceof Error ? e.message : "The import didn't work. Try again.");
    }
  }

  async function importLink() {
    setError("");
    setPhase({ kind: "adding" });
    try {
      done(await post<{ slides: S[]; pages: number; capped: boolean }>({ action: "link", url: link.trim(), deck_id: deckId }));
    } catch (e) {
      setPhase({ kind: "idle" });
      setError(e instanceof Error ? e.message : "The import didn't work. Try again.");
    }
  }

  return (
    <div className="space-y-3 rounded-lg bg-surface-2 p-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-bold">Import a presentation</p>
        <button type="button" onClick={onCancel} disabled={busy} aria-label="Cancel" className="grid h-7 w-7 place-items-center rounded-full text-muted hover:bg-surface-3 hover:text-ink disabled:opacity-40">
          <X size={14} />
        </button>
      </div>

      {busy ? (
        <div className="flex h-28 flex-col items-center justify-center gap-2 rounded-lg bg-bg text-center text-sm">
          <Dots className="text-muted" />
          <span className="font-bold">
            {phase.kind === "uploading" ? `Uploading ${Math.round(phase.progress * 100)}%` : phase.kind === "converting" ? "Converting the slides" : "Adding the slides"}
          </span>
          {phase.kind === "converting" && <span className="px-4 text-xs text-muted">PowerPoint can take up to a minute or two. Keep this page open.</span>}
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={() => input.current?.click()}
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
            className={`flex h-28 w-full flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed bg-bg text-center transition hover:border-ink/30 ${dragging ? "border-accent" : "border-line-strong"}`}
          >
            <FileUp size={20} className="text-muted" />
            <span className="text-sm font-bold">Choose or drop a file</span>
            <span className="text-xs text-muted">PowerPoint or PDF, up to 100 MB</span>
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
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (link.trim()) void importLink();
            }}
          >
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">Google Slides link</span>
              <Link2 size={14} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
              <input
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="Or paste a Google Slides link"
                className="inset-field h-9 w-full rounded-md bg-bg pr-3 pl-8 text-sm"
              />
            </label>
            <Button type="submit" size="sm" variant="secondary" className="h-9!" disabled={!link.trim()}>
              Import
            </Button>
          </form>
          <p className="text-xs leading-snug text-muted">
            Each slide comes in as a picture, exactly as designed. From PowerPoint (.pptx), transitions, speaker notes and click animations come too: each click becomes its own slide. To change the words, edit the original and import it again. A Google Slides link needs sharing
            set to &ldquo;Anyone with the link&rdquo;. From Keynote or Canva, export as PDF first.
          </p>
        </>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}
