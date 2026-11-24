"use client";

import { FileUp, Link2, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button, Dots, Notice } from "@/components/ui";
import { OFFICE_SLIDES } from "@/lib/media-urls";
import { preparePptx, type PptxPage } from "@/lib/slides/pptx";
import { editablePptx, MEDIA } from "@/lib/slides/pptx-editable";
import { CANVAS_H, CANVAS_W } from "@/lib/slides/canvas";
import { WORD_COLOURS } from "@/lib/slides/pptx-editable";
import { wordPictures } from "@/lib/slides/word-pictures";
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

type Phase = { kind: "idle" } | { kind: "reading" } | { kind: "words"; done: number; of: number } | { kind: "pictures"; done: number; of: number } | { kind: "uploading"; progress: number } | { kind: "converting" } | { kind: "adding" };

const PICTURE_TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };

const extOf = (name: string) => name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";

type WordsPicture = { src: string; dark?: string; ids?: string; key?: number; public_id?: string; same?: boolean; dx: number; dy: number; dw: number; dh: number };
type ImportedLayer = { id: string; type: string; x: number; y: number; w: number; h: number; src?: string; locked?: boolean; picture?: WordsPicture } & Record<string, unknown>;
type ImportedSlide = { id: string; canvas?: { background?: { image?: string }; layers?: ImportedLayer[] } & Record<string, unknown> };

/** A picture's pixels (it must allow being read: the church's own Cloudinary does). */
function pixels(src: string): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const g = c.getContext("2d", { willReadFrequently: true });
      if (!g || !c.width) return reject(new Error("unreadable"));
      g.drawImage(img, 0, 0);
      resolve(g.getImageData(0, 0, c.width, c.height));
    };
    img.onerror = () => reject(new Error("didn't load"));
    img.src = src;
  });
}

/**
 * An editable import's words, made exactly as designed: each slide's words
 * pages (on black, on white, by box) give each text box its see-through
 * picture (lib/slides/word-pictures.ts), uploaded and placed where its words
 * are on the slide, then saved. A text box whose picture can't be made is
 * drawn as text (ReedArk's nearest font). How many were kept exactly.
 */
async function finishWords<S>(
  slides: S[],
  upload: (file: File) => Promise<{ url: string; public_id: string } | { error: string }>,
  progress: (done: number, of: number) => void,
): Promise<{ slides: S[]; exact: number; of: number }> {
  const list = slides as unknown as ImportedSlide[];
  // Counted by slide, as the church knows the deck (not by its many text boxes).
  const of = list.filter((s) => s.canvas?.layers?.some((l) => l.picture?.dark)).length;
  let words = 0;
  let done = 0;
  let exact = 0;
  const { supabaseBrowser } = await import("@/lib/supabase/client");
  const finished: ImportedSlide[] = [];
  // A slide at a time: three full pages each, worked on in this browser.
  for (const s of list) {
    const layers = s.canvas?.layers ?? [];
    const waiting = layers.filter((l) => l.picture?.dark && l.picture.ids && l.picture.key !== undefined);
    if (!waiting.length) {
      finished.push(s);
      continue;
    }
    const made = new Map<number, { url: string; public_id: string; x: number; y: number; w: number; h: number }>();
    let width = 1;
    try {
      const first = waiting[0].picture!;
      const [onBlack, onWhite, byBox] = await Promise.all([pixels(first.dark!), pixels(first.src), pixels(first.ids!)]);
      width = onWhite.width;
      // The converter kept the page on white see-through: it's the words alone already.
      const clear = onWhite.data[3] < 255 && onWhite.data[onWhite.data.length - 1] < 255;
      for (const pic of wordPictures(onBlack, onWhite, byBox, WORD_COLOURS, waiting.map((l) => l.picture!.key!), clear)) {
        const c = document.createElement("canvas");
        c.width = pic.w;
        c.height = pic.h;
        c.getContext("2d")!.putImageData(new ImageData(pic.data, pic.w, pic.h), 0, 0);
        const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
        const up = blob ? await upload(new File([blob], "words.png", { type: "image/png" })) : { error: "no picture" };
        if ("url" in up) made.set(pic.key, { ...up, x: pic.x, y: pic.y, w: pic.w, h: pic.h });
      }
    } catch {
      // This slide's words are drawn as text.
    }
    progress(++done, of);
    // Where the slide is on the page (the whole page, or a 4:3 slide's picture in the middle), to place the words.
    const page = s.canvas?.background?.image ? { x: 0, y: 0, w: CANVAS_W, h: CANVAS_H } : (layers.find((l) => l.type === "image" && l.locked && String(l.id).endsWith("-page")) ?? { x: 0, y: 0, w: CANVAS_W, h: CANVAS_H });
    const scale = page.w / width;
    const next = layers.map((l) => {
      if (!l.picture?.dark) return l;
      words++;
      const m = l.picture.key !== undefined ? made.get(l.picture.key) : undefined;
      if (!m) {
        // No picture of its words: drawn as text.
        const rest = { ...l };
        delete rest.picture;
        return rest;
      }
      exact++;
      // The layer's box becomes exactly where its words are (PowerPoint's frame often isn't), so
      // what's selected, moved and resized is the words themselves.
      return {
        ...l,
        x: page.x + m.x * scale,
        y: page.y + m.y * scale,
        w: m.w * scale,
        h: m.h * scale,
        picture: { src: m.url, public_id: m.public_id, dx: 0, dy: 0, dw: 1, dh: 1, ...(l.picture.same && { same: true }) },
      };
    });
    const canvas = { ...s.canvas, layers: next };
    await supabaseBrowser().from("slides").update({ canvas }).eq("id", s.id);
    finished.push({ ...s, canvas });
  }
  return { slides: finished as unknown as S[], exact, of: words };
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
  deckId,
  onAdded,
  onCancel,
  uploadPicture,
}: {
  deckId: string;
  onAdded: (slides: S[], note: string) => void;
  onCancel: () => void;
  /** A picture from the file (a layer that moves), into the church's storage. */
  uploadPicture: (file: File) => Promise<{ url: string; public_id: string } | { error: string }>;
}) {
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  /** A PowerPoint's words as text to change (and its animations as layers'), not part of a picture. */
  const [editable, setEditable] = useState(true);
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
      // Editable (lib/slides/pptx-editable.ts): each slide a designed page, its
      // words and moving parts as layers over a picture of the rest. Its
      // pictures that move go up first, to be layers of their own.
      let pages: PptxPage[] | null = null;
      let pagesToEdit: { title: string; doc: unknown }[] | null = null;
      // A file it can't read that way comes in as pictures instead.
      let read: ReturnType<typeof editablePptx> | null = null;
      if (extOf(file.name) === "pptx" && editable) {
        setPhase({ kind: "reading" });
        try {
          read = editablePptx(new Uint8Array(await file.arrayBuffer()));
        } catch {
          read = null;
        }
      }
      if (read) {
        const parts = Object.keys(read.media);
        const urls = new Map<string, { url: string; public_id: string }>();
        for (const [i, part] of parts.entries()) {
          setPhase({ kind: "pictures", done: i, of: parts.length });
          const ext = part.split(".").pop()!.toLowerCase();
          const up = await uploadPicture(new File([read.media[part] as BlobPart], part.split("/").pop()!, { type: PICTURE_TYPES[ext] ?? "image/png" }));
          if ("url" in up) urls.set(part, up);
        }
        pagesToEdit = read.slides.map((s) => ({
          title: s.title,
          doc: {
            ...s.doc,
            // Each moving picture at its new address (one that didn't upload is left out).
            layers: s.doc.layers.flatMap((l) => {
              if (l.type !== "image" || !l.src.startsWith(MEDIA)) return [l];
              const up = urls.get(l.src.slice(MEDIA.length));
              return up ? [{ ...l, src: up.url, public_id: up.public_id }] : [];
            }),
          },
        }));
        file = new File([read.bytes as BlobPart], file.name, { type: file.type });
        setPhase({ kind: "uploading", progress: 0 });
      } else if (extOf(file.name) === "pptx") {
        // As pictures (lib/slides/pptx.ts): its transitions, notes and titles
        // come along, and its builds become a picture per click. If it can't
        // be read, the file goes up as it is, as before.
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
        const r = await post<{ pending?: boolean; slides: S[]; pages: number; capped: boolean }>({ action: "add", public_id: signed.public_id, deck_id: deckId, title: file.name, ...(pagesToEdit ? { editable: pagesToEdit } : pages && { pages }) });
        if (!r.pending) {
          // The words exactly as designed: their see-through pictures, made now.
          if (!pagesToEdit) return done(r);
          setPhase({ kind: "words", done: 0, of: 0 });
          const words = await finishWords(r.slides, uploadPicture, (d, of) => setPhase({ kind: "words", done: d, of }));
          setPhase({ kind: "idle" });
          const count = `${r.slides.length} slide${r.slides.length === 1 ? "" : "s"} imported.`;
          return onAdded(
            words.slides,
            words.exact < words.of ? `${count} ${words.of - words.exact} of ${words.of} text boxes couldn't be kept exactly as designed, so they use ReedArk's nearest fonts.` : count,
          );
        }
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
            {phase.kind === "reading"
              ? "Reading the slides"
              : phase.kind === "words"
                ? `Preparing the slides${phase.of ? `: ${Math.min(phase.done + 1, phase.of)} of ${phase.of}` : ""}`
              : phase.kind === "pictures"
                ? `Uploading pictures ${phase.done + 1} of ${phase.of}`
                : phase.kind === "uploading"
                  ? `Uploading ${Math.round(phase.progress * 100)}%`
                  : phase.kind === "converting"
                    ? "Converting the slides"
                    : "Adding the slides"}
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
          {/* PowerPoint only: its words to change, or every slide as a picture. */}
          <div role="radiogroup" aria-label="How a PowerPoint comes in" className="grid grid-cols-2 gap-2">
            {(
              [
                [true, "Editable", "Closest to the original: change the words, keep the animations. Text uses ReedArk's fonts."],
                [false, "As it is", "Every slide a picture, exactly as designed. The words can't be changed."],
              ] as const
            ).map(([value, title, about]) => (
              <button
                key={title}
                type="button"
                role="radio"
                aria-checked={editable === value}
                onClick={() => setEditable(value)}
                className={`rounded-lg bg-bg px-3 py-2.5 text-left text-sm ring-1 transition ${editable === value ? "ring-2 ring-accent" : "ring-line hover:ring-line-strong"}`}
              >
                <span className="font-semibold">{title}</span>
                <span className="mt-0.5 block text-xs leading-snug text-muted">{about}</span>
              </button>
            ))}
          </div>
          <p className="text-xs leading-snug text-muted">
            For PowerPoint (.pptx). Transitions and speaker notes come either way. A PDF or Google Slides link comes in as it is; a Google Slides link needs sharing set to
            &ldquo;Anyone with the link&rdquo;. From Keynote or Canva, export as PDF first.
          </p>
        </>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}
