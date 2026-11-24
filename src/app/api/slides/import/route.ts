import { randomBytes } from "node:crypto";
import { after, NextResponse } from "next/server";
import { churchFolder, cloudinaryConfig, destroy, OFFICE_SLIDES, pageUrl, resourceInfo, sign, uploadFromUrl, type CloudinaryConfig } from "@/lib/cloudinary";
import { isOwnMedia } from "@/lib/display/theme";
import { CANVAS_H, CANVAS_W, cleanTransition, MAX_NOTES, parseCanvas, type CanvasDoc, type Transition } from "@/lib/slides/canvas";
import { PAGE_PICTURE, WORDS_PICTURE, WORDS_W } from "@/lib/slides/pptx-editable";
import { supabaseServer } from "@/lib/supabase/server";
import { ownPublicId } from "../media";
import { churchMember } from "../member";

export const dynamic = "force-dynamic";
// Google can take a while to turn a long deck into a PDF.
export const maxDuration = 60;

const COLUMNS = "id, kind, title, body, image_url, images, position, expires_at, deck_id, fit, heading, notes, transition, canvas, updated_at";
/** A presentation longer than this comes in as its first this-many slides. */
const MAX_PAGES = 200;

// Importing a presentation: every slide becomes a picture
// slide, exactly as it was designed. A PDF (what Google Slides, Keynote and
// Canva export) is read by Cloudinary as it is; PowerPoint is converted to
// one there first (the Aspose add-on), which takes a little while, so the
// console asks again until it's ready. Each slide is a page of the one file.
//
//   { action: "sign", file: "Sunday.pptx" }  the signed upload for the browser
//   { action: "add", public_id, deck_id, title }  the slides, once the file is ready
//   { action: "link", url, deck_id }  a Google Slides link, fetched as a PDF

type Body = { action?: unknown; file?: unknown; public_id?: unknown; deck_id?: unknown; title?: unknown; url?: unknown; pages?: unknown; editable?: unknown };

/**
 * An editable import (lib/slides/pptx-editable.ts): a designed page per
 * slide, its words and moving parts as layers, and in place of
 * PAGE_PICTURE the converted page itself (the slide without its words).
 */
function editablePages(raw: unknown): { title: string; doc: Record<string, unknown> }[] | null {
  if (!Array.isArray(raw) || !raw.length || raw.length > MAX_PAGES) return null;
  return raw.map((r) => {
    const o = r && typeof r === "object" ? (r as Record<string, unknown>) : {};
    return { title: typeof o.title === "string" ? o.title.replace(/\s+/g, " ").trim().slice(0, 100) : "", doc: o.doc && typeof o.doc === "object" ? (o.doc as Record<string, unknown>) : {} };
  });
}

/**
 * The page's picture in place of PAGE_PICTURE (as the background, or a
 * layer), and each text box's words cut from its words-only page (WORDS_PICTURE,
 * see-through), then only what a page may hold.
 */
function withPagePicture(doc: Record<string, unknown>, url: string, publicId: string, cloud: string, wordsPages: { dark: number; light: number; byBox: number } | null): CanvasDoc {
  const bg = doc.background && typeof doc.background === "object" ? (doc.background as Record<string, unknown>) : {};
  const layers = Array.isArray(doc.layers) ? doc.layers : [];
  const page = (n: number) => `https://res.cloudinary.com/${cloud}/image/upload/pg_${n},dn_200,w_${WORDS_W},c_scale/${publicId}.png`;
  // A text box's words as designed: the slide's words pages, for the import to make its picture from.
  const words = (raw: unknown) => {
    const p = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
    const key = typeof p?.src === "string" && p.src.startsWith(WORDS_PICTURE) ? Number(p.src.slice(WORDS_PICTURE.length)) : NaN;
    if (!p || wordsPages === null || !Number.isInteger(key) || key < 0 || key >= 100) return undefined;
    return { ...p, src: page(wordsPages.light), dark: page(wordsPages.dark), ids: page(wordsPages.byBox), key };
  };
  return parseCanvas(
    {
      ...doc,
      background: { ...bg, ...(bg.image === PAGE_PICTURE && { image: url, public_id: publicId }) },
      layers: layers.map((l) => {
        if (!l || typeof l !== "object") return l;
        const o = l as Record<string, unknown>;
        if (o.src === PAGE_PICTURE) return { ...o, src: url, public_id: publicId };
        if (o.type === "text") return { ...o, picture: words(o.picture) };
        return o;
      }),
    },
    isOwnMedia,
  );
}

/** What the console read from a PowerPoint for each page (lib/slides/pptx.ts): kept with its picture. */
interface PageInfo {
  slide: number;
  step: number;
  steps: number;
  transition: Transition | null;
  title: string;
  notes: string;
}

/** The pages' details from the console, read safely: only what each may hold. */
function pageInfos(raw: unknown): PageInfo[] | null {
  if (!Array.isArray(raw) || !raw.length || raw.length > MAX_PAGES * 8) return null;
  return raw.map((r) => {
    const o = r && typeof r === "object" ? (r as Record<string, unknown>) : {};
    const int = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 10_000 ? v : 0);
    return {
      slide: int(o.slide),
      step: int(o.step),
      steps: int(o.steps),
      transition: cleanTransition(o.transition),
      title: typeof o.title === "string" ? o.title.replace(/\s+/g, " ").trim().slice(0, 90) : "",
      notes: typeof o.notes === "string" ? o.notes.slice(0, MAX_NOTES) : "",
    };
  });
}

const extOf = (name: string) => name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";
const isOffice = (ext: string): boolean => (OFFICE_SLIDES as readonly string[]).includes(ext);
const newId = (churchId: string) => `${churchFolder(churchId)}/imp_${randomBytes(9).toString("hex")}`;

export async function POST(req: Request) {
  const member = await churchMember();
  if (member instanceof NextResponse) return member;
  const config = cloudinaryConfig();
  if (!config) return NextResponse.json({ error: "Uploads aren't set up yet (Cloudinary keys missing)." }, { status: 500 });
  // Every plan imports (since 2026-10-26, plans differ only in service time).
  const supabase = await supabaseServer();

  const body = (await req.json().catch(() => ({}))) as Body;

  if (body.action === "sign") {
    const ext = extOf(typeof body.file === "string" ? body.file : "");
    if (ext !== "pdf" && !isOffice(ext)) {
      return NextResponse.json({ error: "Use a PowerPoint file (.pptx or .ppt) or a PDF. From Keynote or Canva, export as PDF first." }, { status: 400 });
    }
    const timestamp = Math.floor(Date.now() / 1000);
    // PowerPoint goes up as a raw file and is converted to a PDF under the
    // same id; a PDF goes up as an image (Cloudinary reads its pages).
    const params: Record<string, string | number> = ext === "pdf" ? { public_id: newId(member.churchId), timestamp } : { public_id: `${newId(member.churchId)}.${ext}`, raw_convert: "aspose", timestamp };
    return NextResponse.json({
      url: `https://api.cloudinary.com/v1_1/${config.cloudName}/${ext === "pdf" ? "image" : "raw"}/upload`,
      fields: { ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), api_key: config.apiKey, signature: sign(params, config.apiSecret) },
      public_id: params.public_id,
    });
  }

  const deckId = typeof body.deck_id === "string" ? body.deck_id : "";
  const { data: deck } = await supabase.from("slide_decks").select("id, name").eq("id", deckId).eq("church_id", member.churchId).maybeSingle();
  if (!deck) return NextResponse.json({ error: "That presentation isn't this church's." }, { status: 400 });

  if (body.action === "add") {
    const publicId = ownPublicId(member.churchId, body.public_id);
    if (!publicId) return NextResponse.json({ error: "That file doesn't belong to this church." }, { status: 400 });
    const office = isOffice(extOf(publicId));
    let info: Record<string, unknown> | null;
    try {
      info = await resourceInfo(config, "image", publicId, true);
      if (!info && office) {
        // Not converted yet: still going, or it failed.
        const raw = await resourceInfo(config, "raw", publicId);
        const status = (raw?.info as { raw_convert?: { aspose?: { status?: string } } } | undefined)?.raw_convert?.aspose?.status;
        if (raw && status !== "failed") return NextResponse.json({ pending: true });
        return NextResponse.json({ error: "Cloudinary couldn't convert this PowerPoint. Save it as a PDF in PowerPoint (File, Save As, PDF) and import that." }, { status: 422 });
      }
    } catch {
      return NextResponse.json({ error: "Couldn't reach Cloudinary. Try again." }, { status: 502 });
    }
    if (!info) return NextResponse.json({ error: "The file didn't arrive. Try the import again." }, { status: 404 });
    // Just converted, Cloudinary may not have counted the pages or be able
    // to make them into pictures yet: a slide added then has the wrong
    // count and a broken picture. Wait until both are there.
    const pages = Number(info.pages);
    if (office && !(pages > 0)) return NextResponse.json({ pending: true });
    if (office && !(await pageReady(config, publicId))) return NextResponse.json({ pending: true });
    const title = typeof body.title === "string" ? body.title : "";
    // Editable: a designed page per slide, when there's one for each page Cloudinary made.
    const editable = editablePages(body.editable);
    // Each slide's page, then (when the words were sent alone too) each one's words on black, on white, and by box.
    if (editable && (editable.length === pages || editable.length * 4 === pages)) {
      const result = await addEditable(config, supabase, member, deck.id, publicId, editable, editable.length * 4 === pages);
      if (office && !("error" in result)) after(() => destroy(config, "raw", publicId).then(() => {}));
      return "error" in result ? NextResponse.json(result, { status: 400 }) : NextResponse.json(result);
    }
    // What the console read from the PowerPoint, when it matches the pages Cloudinary made (else the pictures come in plain).
    const infos = pageInfos(body.pages);
    const result = await addSlides(config, supabase, member, deck.id, publicId, pages > 0 ? pages : 1, title, infos && infos.length === pages ? infos : null, sizeOf(info));
    // The PowerPoint itself is no longer needed: the slides show its PDF.
    if (office && !("error" in result)) after(() => destroy(config, "raw", publicId).then(() => {}));
    return "error" in result ? NextResponse.json(result, { status: 400 }) : NextResponse.json(result);
  }

  if (body.action === "link") {
    const id = (typeof body.url === "string" ? body.url : "").match(/docs\.google\.com\/presentation\/d\/([\w-]{20,})/)?.[1];
    if (!id) return NextResponse.json({ error: "Paste the link to a Google Slides presentation (it starts with docs.google.com/presentation)." }, { status: 400 });
    let uploaded: Record<string, unknown>;
    try {
      uploaded = await uploadFromUrl(config, `https://docs.google.com/presentation/d/${id}/export/pdf`, { public_id: newId(member.churchId) });
    } catch {
      return NextResponse.json(
        { error: "Google didn't share that presentation. In Google Slides, click Share, set General access to “Anyone with the link”, then try again. Or download it as PDF (File, Download) and import the file." },
        { status: 422 },
      );
    }
    const publicId = String(uploaded.public_id ?? "");
    const result = await addSlides(config, supabase, member, deck.id, publicId, Number(uploaded.pages) || 1, deck.name, null, sizeOf(uploaded));
    return "error" in result ? NextResponse.json(result, { status: 400 }) : NextResponse.json(result);
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}

/** Whether the first page loads as a picture (it also warms Cloudinary's copy for the console). */
async function pageReady(config: CloudinaryConfig, publicId: string): Promise<boolean> {
  try {
    const res = await fetch(pageUrl(config.cloudName, publicId, 1), { method: "HEAD", cache: "no-store" });
    return res.ok && (res.headers.get("content-type") ?? "").startsWith("image/");
  } catch {
    return false;
  }
}

/** One designed slide per page, after the presentation's last slide: its words to change, over its page. */
async function addEditable(
  config: CloudinaryConfig,
  supabase: Awaited<ReturnType<typeof supabaseServer>>,
  member: { userId: string; churchId: string },
  deckId: string,
  publicId: string,
  pages: { title: string; doc: Record<string, unknown> }[],
  withWords: boolean,
): Promise<{ slides: unknown[]; pages: number; capped: boolean } | { error: string }> {
  const { data: last } = await supabase.from("slides").select("position").eq("deck_id", deckId).order("position", { ascending: false }).limit(1).maybeSingle();
  const start = (last?.position ?? -1) + 1;
  const rows = pages.map((p, i) => ({
    church_id: member.churchId,
    deck_id: deckId,
    kind: "canvas",
    title: p.title || `Slide ${i + 1}`,
    canvas: withPagePicture(p.doc, pageUrl(config.cloudName, publicId, i + 1), publicId, config.cloudName, withWords ? { dark: pages.length + i + 1, light: pages.length * 2 + i + 1, byBox: pages.length * 3 + i + 1 } : null),
    position: start + i,
    created_by: member.userId,
  }));
  const { data, error } = await supabase.from("slides").insert(rows).select(COLUMNS).order("position");
  if (error) return { error: error.message };
  return { slides: data ?? [], pages: pages.length, capped: false };
}

/** A file's page size, as Cloudinary read it (a PDF's first page). */
const sizeOf = (info: Record<string, unknown> | null) => {
  const w = Number(info?.width);
  const h = Number(info?.height);
  return w > 0 && h > 0 ? { w, h } : null;
};

/**
 * One designed slide per page, after the presentation's last slide: the
 * page's picture filling it, exactly as designed (a 4:3 page in the middle,
 * on black), so it shows full size like any designed slide, and words or
 * anything else can go over it. Its transition and notes come with it.
 */
async function addSlides(
  config: CloudinaryConfig,
  supabase: Awaited<ReturnType<typeof supabaseServer>>,
  member: { userId: string; churchId: string },
  deckId: string,
  publicId: string,
  pages: number,
  title: string,
  infos: PageInfo[] | null = null,
  size: { w: number; h: number } | null = null,
): Promise<{ slides: unknown[]; pages: number; capped: boolean } | { error: string }> {
  const count = Math.min(pages, MAX_PAGES);
  // The page on ReedArk's 16:9 page: filling it, or (another shape) fitted in the middle.
  const ratio = size ? size.w / size.h : CANVAS_W / CANVAS_H;
  const fills = Math.abs(ratio - CANVAS_W / CANVAS_H) < 0.02;
  const fit = ratio > CANVAS_W / CANVAS_H ? { w: CANVAS_W, h: CANVAS_W / ratio } : { w: CANVAS_H * ratio, h: CANVAS_H };
  const { data: last } = await supabase.from("slides").select("position").eq("deck_id", deckId).order("position", { ascending: false }).limit(1).maybeSingle();
  const start = (last?.position ?? -1) + 1;
  const name = title.replace(/\.[a-z0-9]+$/i, "").trim().slice(0, 100) || "Imported";
  const rows = Array.from({ length: count }, (_, i) => {
    const url = pageUrl(config.cloudName, publicId, i + 1);
    const info = infos?.[i];
    // A slide's own title when it has one; a click of its builds says which.
    const base = info ? info.title || `${name} ${info.slide}` : count > 1 ? `${name} ${i + 1}` : name;
    const canvas = parseCanvas(
      {
        v: 1,
        background: { color: "#000000", ...(fills && { image: url, public_id: publicId }), dim: 0 },
        layers: fills ? [] : [{ id: `page-${i + 1}`, type: "image", src: url, public_id: publicId, fit: "contain", radius: 0, x: (CANVAS_W - fit.w) / 2, y: (CANVAS_H - fit.h) / 2, w: fit.w, h: fit.h, rotation: 0, opacity: 1, locked: true }],
        ...(info?.transition && { transition: info.transition }),
        ...(info?.notes && { notes: info.notes }),
      },
      isOwnMedia,
    );
    return {
      church_id: member.churchId,
      deck_id: deckId,
      kind: "canvas",
      title: (info && info.steps > 0 ? `${base} (${info.step + 1}/${info.steps + 1})` : base).slice(0, 120),
      canvas,
      position: start + i,
      created_by: member.userId,
    };
  });
  const { data, error } = await supabase.from("slides").insert(rows).select(COLUMNS).order("position");
  if (error) return { error: error.message };
  return { slides: data ?? [], pages, capped: pages > MAX_PAGES };
}
