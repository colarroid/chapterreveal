import { doing } from "@/lib/live/stalls";
import { buildAway } from "@/lib/workers/build-away";
import { storeVideo } from "./device-video";
import { CANVAS_H, CANVAS_W, MAX_HTML, MAX_LAYERS, type CanvasDoc, type DeckFont, type HtmlLayer, type Layer, type VideoLayer } from "./canvas";
import { notesOf, slidesInOrder, titleOf, transitionOf } from "./pptx";
import { plainFont } from "./font-file";
import { fxOf, mediaOf, type Box } from "./pptx-fx";
import { slidePieces } from "./pptx-pieces";
import { pptxFiles, unzipPptx } from "./pptx-zip";
import { fontsNeedingPicture, wordsPicture } from "./words-picture";

// A PowerPoint made into designed slides, in the browser, exactly as it was
// designed. pptx-renderer (Apache-2.0) draws each slide faithfully: text in
// its own fonts (the ones the file carries are loaded from it), shapes,
// pictures, tables, charts, SmartArt. Each slide is then taken apart into
// layers:
//
//   - its background, with anything from its layout or master, at the bottom
//     (locked);
//   - each of its own shapes, text boxes and groups a layer of its own
//     (canvas.ts HtmlLayer): drawn exactly as the renderer drew it, moved,
//     resized and animated like any layer, its words editable in place;
//   - pictures uploaded to the church's storage (a chart's drawing too), and
//     the fonts the file carries, kept once in this app's storage
//     (deck-fonts) under names of their own.
//
// Its animations (on clicks, and what moves by itself: entrances as a
// slide opens, spins and paths repeated), transitions, notes and titles come from lib/slides/pptx.ts,
// which reads them from the file itself.

export interface ImportedPage {
  title: string;
  doc: CanvasDoc;
  /** Videos or sounds on the slide that couldn't come in (a sound, a linked or online video, no room on this computer, or no videos on the plan). */
  media?: number;
}

/**
 * Numbers in a drawing's tags to two decimal places: the renderer writes
 * "10.197333333333333", and a slide of decorative shapes came to 236 KB
 * that way (The Hope Nation Church, 2026-11-29), over what a slide may be.
 * A hundredth of a pixel is finer than any screen.
 */
export function compactNumbers(html: string): string {
  return html.replace(/<[^>]+>/g, (tag) => tag.replace(/(-?\d+\.\d)\d{2,}/g, (n) => String(Math.round(parseFloat(n) * 100) / 100)));
}

/**
 * A video the renderer drew (its file's and first frame's addresses, while
 * the file is open): kept on this computer to play from here, never uploaded
 * (lib/slides/device-video.ts); its first frame uploaded as a picture, for the
 * thumbnails and computers without it. Null when it can't be kept.
 */
async function keepVideo(video: HTMLVideoElement, uploadPicture: ImportTools["uploadPicture"], name: string): Promise<Pick<VideoLayer, "key" | "name" | "size" | "poster" | "public_id"> | null> {
  try {
    const blob = await (await fetch(video.src)).blob();
    const key = await storeVideo(blob);
    if (!key) return null;
    let poster: { url: string; public_id: string } | null = null;
    if (video.poster) {
      try {
        const pic = await (await fetch(video.poster)).blob();
        const up = await uploadPicture(new File([pic], "poster", { type: pic.type || "image/png" }));
        poster = "url" in up ? up : null;
      } catch {
        poster = null;
      }
    }
    return { key, name: name.slice(0, 255) || "Video", size: blob.size, ...(poster && { poster: poster.url, public_id: poster.public_id }) };
  } catch {
    return null;
  }
}

export interface ImportTools {
  churchId: string;
  /** A picture into the church's storage (lib Cloudinary): its address and name, or why not. */
  uploadPicture: (file: File) => Promise<{ url: string; public_id: string } | { error: string }>;
  /** Its videos kept on this computer to play from here (never uploaded). Off: left out (and counted). */
  keepVideos?: boolean;
  /** A font file into deck-fonts at this path (`<church>/<hash>.<ext>`): its public address, or null. */
  uploadFont: (path: string, data: Uint8Array) => Promise<string | null>;
  /** Slides prepared so far, of how many. */
  progress: (done: number, of: number) => void;
}

/** Editable pages saved at once (the server takes a few at a time)… */
const SAVE_AT_ONCE = 8;
/** …and no more than this much in one request (the host refuses over 4.5 MB). */
const SAVE_BYTES = 3_000_000;

/** Pages in groups to save: up to SAVE_AT_ONCE, and SAVE_BYTES, each (a bigger page alone). */
export function saveGroups<T>(pages: T[]): T[][] {
  const groups: T[][] = [];
  let group: T[] = [];
  let bytes = 0;
  for (const p of pages) {
    const size = JSON.stringify(p).length;
    if (group.length && (group.length >= SAVE_AT_ONCE || bytes + size > SAVE_BYTES)) {
      groups.push(group);
      group = [];
      bytes = 0;
    }
    group.push(p);
    bytes += size;
  }
  if (group.length) groups.push(group);
  return groups;
}

const hex = async (data: BufferSource) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", data))].map((b) => b.toString(16).padStart(2, "0")).join("");

/** Waits for the browser to have drawn what's been added (pictures loaded, fonts in). */
const settle = async (el: HTMLElement) => {
  await Promise.all([...el.querySelectorAll("img")].map((img) => (img.complete ? null : new Promise((r) => ((img.onload = r), (img.onerror = r))))));
  await document.fonts.ready;
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
};

/** At most this long at once before a click or a key gets its turn. */
const TURN_MS = 12;
/** Between an import's steps: lets the console answer when the last turn has been long enough. */
function turns(): () => Promise<void> {
  let since = performance.now();
  return async () => {
    if (performance.now() - since < TURN_MS) return;
    await new Promise((r) => setTimeout(r, 0));
    since = performance.now();
  };
}

/** A drawn slide's shapes, not its background. */
const notBackground = (el: Element) => !el.hasAttribute("data-pptx-background-image") && !el.matches("svg[data-pptx-background-gradient]");

/** The font, once the browser has it; null when it won't take it. */
const loaded = (face: FontFace): Promise<FontFace | null> => face.load().catch(() => null);

const PICTURE_TYPES = /^image\/(png|jpeg|webp)$/;

const reader = () => import("@aiden0z/pptx-renderer");

/**
 * The PowerPoint reader made ready while the operator is still picking the file.
 * The browser takes up to half a second over it on a church laptop, the first
 * time in a visit: better while they look at their files than as slides come in.
 */
export const readyPptx = () => void reader().catch(() => {});

/** Reads a PowerPoint into designed pages. Throws when it can't be read at all. */
export async function importPptx(bytes: Uint8Array, tools: ImportTools): Promise<ImportedPage[]> {
  const done = doing("presentation import");
  /** The deck's own fonts, in the page only while it's read. */
  const faces: FontFace[] = [];
  try {
    return await importing(bytes, tools, faces);
  } finally {
    for (const face of faces) document.fonts.delete(face);
    done();
  }
}

async function importing(bytes: Uint8Array, tools: ImportTools, faces: FontFace[]): Promise<ImportedPage[]> {
  const R = await reader();
  const rest = turns();
  // Opened once, beside the page (or here, where there's no worker).
  const zip = (await buildAway({ kind: "unzip", bytes })) ?? unzipPptx(bytes);
  // Each slide is read when its turn comes (lazySlides): all of them at once froze the
  // console for three seconds (The Hope Nation Church's 12 slides, measured 2026-12-22).
  const pres = R.buildPresentation(pptxFiles(zip), { lazySlides: true });
  await rest();
  const order = slidesInOrder(zip);
  await rest();

  // The slide on ReedArk's 16:9 page: filling it, or (another shape) fitted in the middle.
  const W = pres.width;
  const H = pres.height;
  const scale = Math.min(CANVAS_W / W, CANVAS_H / H);
  const ox = (CANVAS_W - W * scale) / 2;
  const oy = (CANVAS_H - H * scale) / 2;

  // Its fonts: each kept once, under a name of its own; the renderer's names for them, mapped to ours.
  const fonts: DeckFont[] = [];
  const familyFor = new Map<string, string>();
  const left: typeof pres.embeddedFonts = [];
  for (const f of pres.embeddedFonts ?? []) {
    const plain = (await buildAway({ kind: "font", bytes: f.data })) ?? (await plainFont(new Uint8Array(f.data)));
    // Ready before any slide is drawn, and there till the last one is. Left to the renderer it was
    // unwrapped again for every slide, on the page, and a text box could be measured before it was in.
    const face = plain && (await loaded(new FontFace(f.renderFamily, plain.slice().buffer, { weight: f.weight, style: f.style })));
    if (face) {
      document.fonts.add(face);
      faces.push(face);
    } else left.push(f);
    await rest();
    if (!plain) continue;
    const hash = await hex(plain.slice().buffer);
    const src = await tools.uploadFont(`${tools.churchId}/${hash.slice(0, 32)}.ttf`, plain);
    if (!src) continue;
    const family = `rdkf-${(await hex(new TextEncoder().encode(f.family.toLowerCase()))).slice(0, 12)}`;
    familyFor.set(f.renderFamily, family);
    fonts.push({ family, src, weight: Number(f.weight) || 400, style: f.style === "italic" ? "italic" : "normal" });
  }
  pres.embeddedFonts = left;

  // Where slides are drawn: out of sight, at their own size.
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  Object.assign(host.style, { position: "fixed", left: "-100000px", top: "0", width: `${W}px`, pointerEvents: "none" });
  document.body.appendChild(host);

  // Pictures already uploaded (the same one is often on several slides).
  const uploaded = new Map<string, { url: string; public_id: string } | null>();
  const upload = async (src: string, drawn?: Blob): Promise<{ url: string; public_id: string } | null> => {
    if (uploaded.has(src)) return uploaded.get(src)!;
    let result: { url: string; public_id: string } | null = null;
    try {
      let blob = drawn ?? (await (await fetch(src)).blob());
      // Not a kind the church's storage keeps: drawn into a PNG first.
      if (!PICTURE_TYPES.test(blob.type)) blob = await asPng(src);
      const up = await tools.uploadPicture(new File([blob], "picture", { type: blob.type || "image/png" }));
      result = "url" in up ? up : null;
    } catch {
      result = null;
    }
    uploaded.set(src, result);
    return result;
  };

  /**
   * An element's drawing, ready to keep: its pictures in the church's
   * storage (a chart drawn into one), its fonts under our names, placed at
   * its own top-left. With the names of the pictures it holds.
   */
  const keep = async (el: HTMLElement): Promise<{ html: string; files: string[]; media: number }> => {
    const files: string[] = [];
    // Videos and sounds: the file's own (an AVI, a WAV…) live only while it's
    // being read, so they'd be a blank on the screens. Left out, and counted
    // so the operator is told to add them as video slides.
    let media = 0;
    for (const m of [...el.querySelectorAll("video, audio")]) {
      m.remove();
      media++;
    }
    // Charts (drawn on a canvas): into pictures.
    for (const canvas of [...el.querySelectorAll("canvas")]) {
      try {
        const png = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
        const up = png && (await upload(`chart:${await hex(await png.arrayBuffer())}`, png));
        const img = document.createElement("img");
        img.style.cssText = canvas.style.cssText;
        img.style.width ||= `${canvas.clientWidth}px`;
        img.style.height ||= `${canvas.clientHeight}px`;
        if (up) {
          img.src = up.url;
          files.push(up.public_id);
        }
        canvas.replaceWith(img);
      } catch {
        canvas.remove();
      }
    }
    for (const img of [...el.querySelectorAll("img")]) {
      const up = img.src ? await upload(img.src) : null;
      if (up) {
        img.src = up.url;
        files.push(up.public_id);
      } else img.remove();
    }
    for (const image of [...el.querySelectorAll("image")]) {
      const href = image.getAttribute("href") ?? image.getAttribute("xlink:href");
      const up = href && !href.startsWith("#") ? await upload(href) : null;
      if (up) {
        image.setAttribute("href", up.url);
        image.removeAttribute("xlink:href");
        files.push(up.public_id);
      }
    }
    for (const node of [el, ...el.querySelectorAll<HTMLElement>("[style]")]) {
      const bg = node.style.backgroundImage;
      const m = bg?.match(/url\("?(blob:[^")]+|data:[^")]+)"?\)/);
      if (!m) continue;
      const up = await upload(m[1]);
      node.style.backgroundImage = up ? `url("${up.url}")` : "none";
      if (up) files.push(up.public_id);
    }
    // Its fonts by our names, and a font that ever fails to load falls back to a clean sans-serif, never the browser's Times.
    for (const node of [el, ...el.querySelectorAll<HTMLElement>("[style]")]) {
      const list = node.style?.fontFamily;
      if (!list) continue;
      const names = list.split(",").map((f) => f.trim()).filter(Boolean).map((f) => familyFor.get(f.replace(/^["']|["']$/g, "")) ?? familyFor.get(f) ?? f);
      if (!/^(sans-serif|serif|monospace|system-ui)$/.test(names[names.length - 1] ?? "")) names.push("system-ui", "sans-serif");
      node.style.fontFamily = names.join(", ");
    }
    let html = compactNumbers(el.outerHTML);
    // Anywhere else a name is used (an SVG's text): ours.
    for (const [from, to] of familyFor) html = html.split(from).join(to);
    return { html, files: [...new Set(files)], media };
  };

  const pages: ImportedPage[] = [];
  // (Read from the file: a slide not read yet can't say.)
  const shown = pres.slides.filter((_, i) => !order[i]?.hidden);
  try {
    for (const [n, slide] of shown.entries()) {
      tools.progress(n, shown.length);
      const index = pres.slides.indexOf(slide);
      const xml = order[index]?.xml ?? "";
      const part = order[index]?.part ?? "";
      // Read and drawn a few shapes at a time (pptx-pieces.ts), into the first piece's page: its background
      // and its layout's shapes come with the first alone.
      const pieces = slidePieces(slide.sourceXml ?? "").map((sourceXml) => ({ ...slide, nodes: [], ...(slide.sourceXml && { sourceXml }) }));
      const options = { pdfjs: false as const, mediaUrlCache: new Map<string, string>(), chartInstances: new Set<never>() };
      const handles: ReturnType<typeof R.renderSlide>[] = [];
      for (const [i, piece] of pieces.entries()) {
        R.materializeSlideNodes(pres, piece);
        await rest();
        const handle = R.renderSlide(pres, i ? { ...piece, showMasterSp: false } : piece, options);
        handles.push(handle);
        if (i) handles[0].element.append(...[...handle.element.children].filter(notBackground));
        else host.appendChild(handle.element);
        await rest();
      }
      const root = handles[0].element;
      await Promise.all(handles.map((h) => h.ready));
      await settle(root);
      root.style.transform = "none";
      const kids = [...root.children] as HTMLElement[];
      const drawn = kids.filter(notBackground);
      const nodes: { id: string }[] = pieces.flatMap((p) => p.nodes);
      // Its own shapes are drawn last, one each, in order (after its layout's and master's).
      const own = drawn.length >= nodes.length ? drawn.slice(drawn.length - nodes.length) : [];
      // Its animations, every kind, by shape (lib/slides/pptx-fx.ts): read with each shape's place on the slide.
      const boxes = new Map<string, Box>();
      own.forEach((el, k) => {
        const id = nodes[k]?.id;
        if (id) boxes.set(id, { x: (parseFloat(el.style.left) || 0) / W, y: (parseFloat(el.style.top) || 0) / H, w: (parseFloat(el.style.width) || el.offsetWidth || 1) / W, h: (parseFloat(el.style.height) || el.offsetHeight || 1) / H });
      });
      const animations = fxOf(xml, (spid) => boxes.get(spid) ?? null);
      const plays = mediaOf(xml);
      await rest();
      const layers: Layer[] = [];

      // The background and anything from the layout or master: one locked layer at the bottom.
      const page = root.cloneNode(true) as HTMLElement;
      const ownIndex = new Set(own.map((el) => kids.indexOf(el)));
      [...page.children].forEach((child, i) => ownIndex.has(i) && child.remove());
      Object.assign(page.style, { transform: "none", position: "relative", left: "0", top: "0" });
      const back = await keep(page);
      let media = back.media;
      layers.push({ id: `p${n}`, type: "html", html: back.html, nw: W, nh: H, x: ox, y: oy, w: W * scale, h: H * scale, rotation: 0, opacity: 1, locked: true, ...(back.files.length && { files: back.files }) } satisfies HtmlLayer);

      // Each of its own shapes, text boxes and groups.
      for (const [k, el] of own.entries()) {
        const node = nodes[k];
        const x = parseFloat(el.style.left) || 0;
        const y = parseFloat(el.style.top) || 0;
        const w = parseFloat(el.style.width) || el.offsetWidth || 1;
        const h = parseFloat(el.style.height) || el.offsetHeight || 1;
        const copy = el.cloneNode(true) as HTMLElement;
        Object.assign(copy.style, { left: "0px", top: "0px" });
        const fx = animations.get(node.id);
        // A video the file carries: kept on this computer and played from here.
        const video = copy.querySelector("video");
        if (video?.src && tools.keepVideos) {
          const layer = await keepVideo(video, tools.uploadPicture, (node as { name?: string }).name ?? "");
          if (layer) {
            const play = plays.get(node.id);
            layers.push({
              id: `s${n}-${node.id}`.slice(0, 40),
              type: "video",
              ...layer,
              x: ox + x * scale,
              y: oy + y * scale,
              w: w * scale,
              h: h * scale,
              rotation: 0,
              opacity: 1,
              play: play?.play ?? 0,
              at: play?.at ?? 0,
              loops: play?.loops ?? false,
              muted: play?.muted ?? false,
              ...(fx && { fx }),
            } satisfies VideoLayer);
            continue;
          }
        }
        // Animated a paragraph at a time: each paragraph marked, for the screens to find.
        if (fx?.some((e) => e.p)) markParagraphs(copy);
        const kept = await keep(copy);
        media += kept.media;
        await rest();
        if (kept.html.length > MAX_HTML) continue;
        // Words in a font the screens may not have: a picture of them too (words-picture.ts).
        let picture: HtmlLayer["picture"];
        if (el.textContent?.trim() && !fx?.some((e) => e.p) && !copy.querySelector("img, image, canvas, video, audio, svg image")) {
          const own = new Set([...familyFor.values()]);
          if ((await fontsNeedingPicture(kept.html, own)).length) {
            const png = await wordsPicture(kept.html, w, h, Math.min(3, Math.max(1, 2 / scale)));
            const up = png && (await tools.uploadPicture(new File([png], "words", { type: "image/png" })).catch(() => null));
            if (up && "url" in up) picture = { src: up.url, public_id: up.public_id };
          }
        }
        layers.push({
          id: `s${n}-${node.id}`.slice(0, 40),
          type: "html",
          html: kept.html,
          nw: w,
          nh: h,
          x: ox + x * scale,
          y: oy + y * scale,
          w: w * scale,
          h: h * scale,
          rotation: 0,
          opacity: 1,
          ...(el.textContent?.trim() && { words: true }),
          ...(kept.files.length && { files: kept.files }),
          ...(picture && { picture }),
          ...(fx && { fx }),
        } satisfies HtmlLayer);
      }
      // Named while it's still drawn (sizes are read from the page).
      const title = titleOf(xml) || biggestWords(own) || `Slide ${n + 1}`;
      for (const h of handles) h.dispose();
      for (const url of options.mediaUrlCache.values()) URL.revokeObjectURL(url);
      root.remove();

      const doc: CanvasDoc = { v: 1, background: { color: "#000000", dim: 0 }, layers: layers.slice(0, MAX_LAYERS), transition: transitionOf(xml), ...(fonts.length && { fonts }) };
      const notes = part ? notesOf(zip, part) : "";
      if (notes) doc.notes = notes;
      pages.push({ title, doc, ...(media && { media }) });
    }
    tools.progress(shown.length, shown.length);
  } finally {
    host.remove();
  }
  return pages;
}

/**
 * A slide's name when it has no title (a deck from Google Slides or Canva):
 * its biggest words, as the eye reads it.
 */
function biggestWords(elements: HTMLElement[]): string {
  let best = "";
  let size = 0;
  for (const el of elements) {
    for (const node of el.querySelectorAll<HTMLElement>("span, div, p")) {
      const words = [...node.childNodes].filter((c) => c.nodeType === Node.TEXT_NODE).map((c) => c.textContent ?? "").join("").replace(/\s+/g, " ").trim();
      if (!words) continue;
      const px = parseFloat(getComputedStyle(node).fontSize) || 0;
      if (px > size) {
        size = px;
        best = (node.closest("div")?.textContent ?? words).replace(/\s+/g, " ").trim();
      }
    }
  }
  return best.slice(0, 100);
}

/** A picture of a kind the storage doesn't keep (a GIF, an SVG…), drawn into a PNG. */
function asPng(src: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth || 1;
      c.height = img.naturalHeight || 1;
      c.getContext("2d")!.drawImage(img, 0, 0);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error("no picture"))), "image/png");
    };
    img.onerror = () => reject(new Error("didn't load"));
    img.src = src;
  });
}

/** A text box animated a paragraph at a time: its paragraphs (the drawing's column of lines) marked data-p, numbered from 0 as PowerPoint counts them. */
function markParagraphs(box: HTMLElement) {
  const column = [...box.querySelectorAll<HTMLElement>("div")].find((d) => d.style.flexDirection === "column" && d.children.length > 0);
  if (!column) return;
  ([...column.children] as HTMLElement[]).forEach((p, i) => p.setAttribute("data-p", String(i)));
}
