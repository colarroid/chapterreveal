import { doing } from "@/lib/live/stalls";
import { BOOKS } from "./books";
import { formatRef, type BibleShape, type VerseRef } from "./parser";
import type { DisplayTheme } from "@/lib/display/theme";
import type { TranslationInfo } from "./translations";
import { decryptBible } from "./bible-crypto";
import type { CanvasDoc, Transition } from "@/lib/slides/canvas";

/** A whole translation, indexed [book][chapter - 1][verse - 1]. */
export interface Translation {
  id: string;
  name: string;
  books: string[][][];
  /** Shown next to the reference; the id in capitals when not set. */
  short?: string;
  /** Credit line the licence asks for, shown under the verse. */
  copyright?: string;
}

const shortOf = (t: Translation) => t.short ?? t.id.toUpperCase();

export interface Verse {
  book: number;
  chapter: number;
  verse: number;
  /** The last verse of a block the translation prints as one ("1-5"): see mergedAt. */
  through?: number;
  text: string;
}

/** "1-5 God's Message to his anointed…": the verses a block covers, at the start of its text. */
const SPAN_PREFIX = /^\s*(\d+)\s*[-–]\s*(\d+)\b[\s.:]*/;
/** Repeated text shorter than this could be chance ("Selah."): not a block. */
const SAME_TEXT_MIN = 20;

/**
 * The block a verse belongs to, in a translation that prints several verses
 * as one paragraph (The Message: Isaiah 45:1-5 is one). Stored either as the
 * paragraph in each of its verses, or once, starting "1-5", with the verses
 * after it empty. Null for a verse of its own.
 *
 * At The Habitat Church (2026-12-06) the preacher read Isaiah 45 in The
 * Message, "Verse three… Four… Five", and every one showed the whole of 1-5,
 * labelled "1-5" in the list: "It's not changing, you are projecting the same
 * thing now."
 */
export function mergedAt(t: Translation, book: number, chapter: number, v: number): { from: number; to: number; text: string } | null {
  const ch = t.books[book]?.[chapter - 1];
  const at = (n: number) => ch?.[n - 1] ?? "";
  if (!ch || v < 1 || v > ch.length) return null;
  // Starting "a-b" here, or at a verse before it with only empty verses (or the same text) between.
  for (let k = v; k >= Math.max(1, v - 40); k--) {
    const m = SPAN_PREFIX.exec(at(k));
    if (m && Number(m[1]) === k && Number(m[2]) > k && Number(m[2]) >= v) {
      const to = Math.min(Number(m[2]), ch.length);
      return { from: k, to, text: at(k).replace(SPAN_PREFIX, "") };
    }
    if (k < v && at(k) !== "" && at(k) !== at(v)) break;
    if (k === v && at(v) !== "" && v > 1 && at(v - 1) !== at(v) && at(v - 1) !== "") break;
  }
  // The same paragraph in each verse.
  const text = at(v);
  if (text.length < SAME_TEXT_MIN) return null;
  let from = v;
  let to = v;
  while (from > 1 && at(from - 1) === text) from--;
  while (to < ch.length && at(to + 1) === text) to++;
  return to > from ? { from, to, text: text.replace(SPAN_PREFIX, "") } : null;
}

/**
 * The slide of `slides` for verse `v`: its own, or in a block printed as one
 * (mergedAt) the part that stands for it, or the last part before it. -1 if
 * none has it.
 */
export function slideForVerse(slides: Slide[], v: number): number {
  const exact = slides.findIndex((sl) => (sl.at ?? sl.lines[0]?.verse) === v);
  if (exact >= 0) return exact;
  let found = -1;
  slides.forEach((sl, i) => {
    const first = sl.lines[0];
    if (first && first.verse <= v && (first.through ?? first.verse) >= v && (sl.at ?? first.verse) <= v) found = i;
  });
  return found;
}

export function shapeOf(t: Translation): BibleShape {
  return {
    chapters: (b) => t.books[b]?.length ?? 0,
    verses: (b, c) => t.books[b]?.[c - 1]?.length ?? 0,
  };
}

/** The verses a reference covers. A chapter-only reference opens at verse 1. */
export function versesFor(t: Translation, r: VerseRef): Verse[] {
  const chapter = t.books[r.book]?.[r.chapter - 1];
  if (!chapter) return [];
  const s = r.verseStart ?? 1;
  const e = Math.min(r.verseEnd ?? s, chapter.length);
  const out: Verse[] = [];
  for (let v = s; v <= e; v++) {
    // A block printed as one ("1-5"): once, whole, wherever in it the reference starts.
    const block = mergedAt(t, r.book, r.chapter, v);
    if (block) {
      out.push({ book: r.book, chapter: r.chapter, verse: block.from, through: block.to, text: block.text });
      v = block.to;
      continue;
    }
    // Modern translations leave out a few verses the KJV has (Acts 8:37,
    // John 5:4...). Say so rather than showing nothing.
    const text = chapter[v - 1] || `This verse is not included in the ${shortOf(t)}.`;
    out.push({ book: r.book, chapter: r.chapter, verse: v, text });
  }
  return out;
}

/** The verse after (step 1) or before (step -1) a verse, across chapter and book ends. */
export function stepVerse(t: Translation, book: number, chapter: number, verse: number, step: 1 | -1): VerseRef | null {
  // Not in this Bible (a Deuterocanonical book in a 66-book one).
  if (!t.books[book]?.[chapter - 1]) return null;
  let b = book, c = chapter, v = verse + step;
  if (v < 1) {
    c -= 1;
    if (c < 1) {
      b -= 1;
      if (b < 0) return null;
      c = t.books[b].length;
    }
    v = t.books[b][c - 1].length;
  } else if (v > t.books[b][c - 1].length) {
    c += 1;
    v = 1;
    if (c > t.books[b].length) {
      b += 1;
      c = 1;
      if (b >= t.books.length) return null;
    }
  }
  return { book: b, chapter: c, verseStart: v, verseEnd: v };
}

// ---------------------------------------------------------------------------
// Slides

export interface Slide {
  /** "John 3:16" or "John 3:16-18", with "(1/2)" when a verse spans slides. */
  label: string;
  /** Verse numbers and their text on this slide (`through`: a block printed as one, "1-5"). */
  lines: { verse: number; through?: number; text: string }[];
  /**
   * The verse this part of a block printed as one stands for (mergedAt): its
   * place in the paragraph, by share, so "verse three" of 1-5 opens about
   * there. None on any other slide (its first line's verse).
   */
  at?: number;
  translation: string;
  copyright?: string;
  /**
   * What it is; scripture when unset. "song": lyrics, lines as written.
   * "text": a text slide (announcement), lines as written. "image" and
   * "video": a picture or video slide, `image` filling the screen. "word":
   * a Hebrew or Greek word behind a verse's English (`word`), its meaning
   * as the one line and the English word as the heading. "qr": the church's
   * member sign-up code (`qr`), with `heading` above it (its lines kept), a
   * small `caption` under the heading, and `message` below the code.
   */
  kind?: "song" | "text" | "image" | "video" | "countdown" | "clock" | "word" | "qr" | "canvas";
  /** Canvas slides: the page the church designed, its layers placed freely (lib/slides/canvas.ts). */
  canvas?: CanvasDoc;
  /** QR slides: the link the code opens. */
  qr?: string;
  /** Word slides: the word as written, how it's said, its Strong's number and language. */
  word?: { lemma: string; xlit: string; strong: string; gloss: string; lang: "hebrew" | "greek" };
  /** Text slides: a heading above the lines ("Welcome"), when the slide shows one. */
  heading?: string;
  /** Text slides: a sermon point, which goes to every output scripture goes to (the lower thirds included). */
  point?: boolean;
  /**
   * Text slides (with `point`): the sermon's title as the preacher announced
   * it (lib/live/sermon-title.ts), its words the one line. Full screen, in
   * the notes look (components/sermon-title-notes.tsx), with the passage named
   * with it under the title: `passages`, stacked when he named more than
   * one ("our anchor scripture is… we have other references…"). `passage` is
   * the first, for a projector page still on the version before.
   */
  sermonTitle?: { passage?: string; passages?: string[] };
  /**
   * Sermon points named in one breath, on one slide: each label ("Point 1")
   * over its words, with space between them. `lines` holds the same words,
   * for whatever reads a slide's lines.
   */
  points?: { label: string; text: string; scripture?: string }[];
  /**
   * Sermon points: every point of the sermon so far, as one list (the
   * console's Show all): `heading` over numbered points, each point's
   * `scripture` (the verse up when it was heard) a small line above it when
   * it changes.
   */
  list?: boolean;
  /** QR slides: a small line in capitals between the heading and the code. */
  caption?: string;
  /** Countdown slides: the instant counted down to (ms since the epoch). */
  until?: number;
  /** Countdown and clock slides: the words above the numbers, and (countdown) once it reaches zero. */
  message?: string;
  after?: string;
  /** Picture and video slides: the file (this app's own storage only). */
  image?: string;
  /** Picture slides with several pictures, side by side (the first is `image`). */
  images?: string[];
  /** Picture slides: each picture's full height on screen (the default), or its full width. */
  fit?: "height" | "width";
  /** Designed pages: which click of the page's builds is showing (0: as the page goes up). */
  step?: number;
  /** Picture slides: how it comes onto the screen (an imported presentation keeps PowerPoint's). None: a gentle fade. */
  transition?: Transition;
  /**
   * Video slides played from the computer: the slide's id, under which the
   * console hands the file to the projector window (lib/live/local-video.ts).
   * No `image`: the file is never uploaded.
   */
  local?: string;
  /** Local videos: the video's own sound off, and what happens when it ends. */
  muted?: boolean;
  end?: "hold" | "black" | "next";
  /** Scripture shown as the answer to a question: the answer, lit up in the verse where it's there (answer-mark.ts). */
  mark?: string;
  /** How the output draws it; added by the console as it sends the slide. */
  theme?: DisplayTheme;
}

/** Whether a slide has words to draw: lines, or numbers drawn live (a countdown or clock). A slide with none is "words cleared". */
export const hasWords = (slide: Slide | null | undefined): boolean => !!slide && ((slide.lines?.length ?? 0) > 0 || slide.kind === "countdown" || slide.kind === "clock" || slide.kind === "qr" || (slide.kind === "canvas" && !!slide.canvas));

/** Roughly what stays readable at projector size on a 16:9 screen. */
export const SLIDE_CHARS = 280;

// Breaks a long verse into pieces at the best punctuation near the limit.
function splitText(text: string, max: number): string[] {
  const parts: string[] = [];
  let rest = text;
  while (rest.length > max) {
    const window = rest.slice(0, max);
    let cut = -1;
    for (const re of [/[.;:?!]\s/g, /,\s/g, /\s/g]) {
      let m: RegExpExecArray | null;
      let best = -1;
      while ((m = re.exec(window))) if (m.index > max * 0.4) best = m.index + 1;
      if (best > 0) {
        cut = best;
        break;
      }
    }
    if (cut < 0) cut = max;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

/**
 * Lays a selection out as slides: short verses share a slide, a long verse
 * gets several. Each slide names exactly the verses it shows.
 */
export function buildSlides(t: Translation, r: VerseRef, max = SLIDE_CHARS): Slide[] {
  const verses = versesFor(t, r);
  const slides: Slide[] = [];
  let lines: { verse: number; through?: number; text: string }[] = [];
  let len = 0;

  const label = (ls: { verse: number; through?: number }[], part?: string) =>
    formatRef({ book: r.book, chapter: r.chapter, verseStart: ls[0].verse, verseEnd: ls[ls.length - 1].through ?? ls[ls.length - 1].verse }) +
    (part ? ` (${part})` : "");

  const flush = () => {
    if (lines.length) slides.push({ label: label(lines), lines, translation: shortOf(t), copyright: t.copyright });
    lines = [];
    len = 0;
  };

  for (const v of verses) {
    if (v.text.length > max) {
      flush();
      const parts = splitText(v.text, max);
      parts.forEach((p, i) =>
        slides.push({
          label: label([v], `${i + 1}/${parts.length}`),
          lines: [{ verse: v.verse, ...(v.through && { through: v.through }), text: p }],
          translation: shortOf(t),
          copyright: t.copyright,
          // A block's parts in order through its verses.
          ...(v.through && { at: v.verse + Math.floor((i * (v.through - v.verse + 1)) / parts.length) }),
        }),
      );
      continue;
    }
    if (len + v.text.length > max) flush();
    lines.push({ verse: v.verse, ...(v.through && { through: v.through }), text: v.text });
    len += v.text.length;
  }
  flush();
  return slides;
}

export function bookName(b: number): string {
  return BOOKS[b]?.name ?? "";
}

// ---------------------------------------------------------------------------
// Loading, in the browser

const cache = new Map<string, Promise<Translation>>();

/**
 * Plain copies of Bibles kept here from before every Bible came encrypted:
 * licensed ones from a public bucket, and the built-in ones from /bibles/
 * (until 2026-11-23). They go: the encrypted ones replace them. The word
 * study (/bibles/words-<n>.json, not Bible text) stays.
 */
let forgotPlain = false;
/** A plain (unencrypted) Bible kept in the browser's store. Same test as in public/sw.js. */
export const isPlainBibleCopy = (url: string) => url.includes("/storage/v1/object/public/bibles/") || /\/bibles\/(?!words-)[a-z0-9-]+\.json$/.test(new URL(url, "https://x").pathname);
async function forgetPlainLicensedCopies() {
  if (forgotPlain || typeof caches === "undefined") return;
  forgotPlain = true;
  try {
    const store = await caches.open(BIBLE_CACHE);
    for (const req of await store.keys()) if (isPlainBibleCopy(req.url)) await store.delete(req);
  } catch {}
}

/** The browser's offline store for Bibles. Same name as BIBLES in public/sw.js. */
export const BIBLE_CACHE = "scripture-bibles";

/**
 * The stored copy when there is one; otherwise the file from the network,
 * kept in the offline store for next time.
 */
export async function fetchBible(url: string): Promise<Response> {
  const store = typeof caches === "undefined" ? null : await caches.open(BIBLE_CACHE).catch(() => null);
  // Kept already: used straight away. A Bible's file never changes under
  // the same address (a licensed one re-uploaded gets a new version), so
  // there's nothing to check the internet for.
  const kept = await store?.match(url).catch(() => undefined);
  if (kept) return kept;
  try {
    const res = await fetch(url);
    if (res.ok && store) void store.put(url, res.clone()).catch(() => {});
    return res;
  } catch (e) {
    const hit = await store?.match(url);
    if (hit) return hit;
    throw e;
  }
}

/**
 * Puts a translation's file in the offline store without reading it, so
 * switching to it later is instant. Nothing to do when it's already there.
 */
export async function warmTranslation(info: TranslationInfo): Promise<void> {
  if (typeof caches === "undefined" || cache.has(info.url)) return;
  const store = await caches.open(BIBLE_CACHE).catch(() => null);
  if (!store || (await store.match(info.url))) return;
  // Low priority: anything the console needs now goes first on a slow connection.
  const res = await fetch(info.url, { priority: "low" } as RequestInit);
  if (res.ok) await store.put(info.url, res);
}

/**
 * Fetches a translation once per page load, and keeps it for offline use.
 * Its name and credit line come from the list, so editing them on the admin site
 * doesn't need a new upload.
 */
export function loadTranslation(info: TranslationInfo): Promise<Translation> {
  let p = cache.get(info.url);
  if (!p) {
    void forgetPlainLicensedCopies();
    p = fetchBible(info.url)
      .then(async (r) => {
        if (!r.ok) throw new Error(`Could not load ${info.id}`);
        // Licensed text arrives (and is kept offline) encrypted for this church.
        if (info.encrypted) {
          const plain = await decryptBible(await r.arrayBuffer(), r.headers.get("x-bible-encoding") === "gzip");
          const done = doing("bible");
          try {
            return JSON.parse(plain) as Translation;
          } finally {
            done();
          }
        }
        return r.json() as Promise<Translation>;
      })
      .then((t) => ({ ...t, id: info.id, short: info.short, copyright: info.copyright }));
    p.catch(() => cache.delete(info.url));
    cache.set(info.url, p);
  }
  return p;
}
