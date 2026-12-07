import { randomBytes } from "node:crypto";
import { after, NextResponse } from "next/server";
import { churchFolder, cloudinaryConfig, destroy, OFFICE_SLIDES, pageUrl, resourceInfo, sign, uploadFromUrl, type CloudinaryConfig } from "@/lib/cloudinary";
import { isOwnMedia } from "@/lib/display/theme";
import { CANVAS_H, CANVAS_W, cleanTransition, MAX_NOTES, parseCanvas, type Transition } from "@/lib/slides/canvas";
import { supabaseServer } from "@/lib/supabase/server";
import { ownPublicId } from "../media";
import { churchMember } from "../member";

export const dynamic = "force-dynamic";
// Google can take a while to turn a long deck into a PDF.
export const maxDuration = 60;

const COLUMNS = "id, kind, title, body, image_url, images, position, expires_at, deck_id, fit, heading, notes, transition, canvas, updated_at";
/** A presentation longer than this comes in as its first this-many slides. */
const MAX_PAGES = 200;
/** Editable pages sent at once (each can be a few dozen KB). */
const DESIGNED_PER_CALL = 8;

// Importing a presentation: every slide becomes a picture
// slide, exactly as it was designed. A PDF (what Google Slides, Keynote and
// Canva export) is read by Cloudinary as it is; PowerPoint is converted to
// one there first (the Aspose add-on), which takes a little while, so the
// console asks again until it's ready. Each slide is a page of the one file.
//
//   { action: "sign", file: "Sunday.pptx" }  the signed upload for the browser
//   { action: "add", public_id, deck_id, title }  the slides, once the file is ready
//   { action: "link", url, deck_id }  a Google Slides link, fetched as a PDF

type Body = { action?: unknown; file?: unknown; public_id?: unknown; deck_id?: unknown; title?: unknown; url?: unknown; pages?: unknown; designed?: unknown };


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

  // An editable import, made in the browser (lib/slides/pptx-import.ts): its
  // pages, a few at a time, each read as any page is (only what a page may
  // hold, pictures and fonts from this app's storage), after the
  // presentation's last slide.
  if (body.action === "designed") {
    const pages = Array.isArray(body.designed) ? body.designed.slice(0, DESIGNED_PER_CALL) : [];
    if (!pages.length) return NextResponse.json({ error: "Nothing to add." }, { status: 400 });
    const { data: last } = await supabase.from("slides").select("position").eq("deck_id", deck.id).order("position", { ascending: false }).limit(1).maybeSingle();
    const start = (last?.position ?? -1) + 1;
    const rows = pages.map((raw, i) => {
      const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
      return {
        church_id: member.churchId,
        deck_id: deck.id,
        kind: "canvas",
        title: (typeof o.title === "string" ? o.title.replace(/\s+/g, " ").trim().slice(0, 120) : "") || `Slide ${start + i + 1}`,
        canvas: parseCanvas(o.doc, isOwnMedia),
        position: start + i,
        created_by: member.userId,
      };
    });
    const { data, error } = await supabase.from("slides").insert(rows).select(COLUMNS).order("position");
    if (error)
      return NextResponse.json(
        { error: /slides_canvas_size/.test(error.message) ? "A slide in it has too much on it to save. Simplify that slide in PowerPoint, or save the file as a PDF and import that." : error.message },
        { status: 400 },
      );
    return NextResponse.json({ slides: data ?? [] });
  }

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
    // What the console read from the PowerPoint, when it matches the pages Cloudinary made (else the pictures come in plain).
    const infos = pageInfos(body.pages);
    const result = await addSlides(config, supabase, member, deck.id, publicId, pages > 0 ? pages : 1, title, infos && infos.length === pages ? infos : null, sizeOf(info));
    // The PowerPoint itself is no longer needed: the slides show its PDF.
    if (office && !("error" in result)) after(() => destroy(config, "raw", publicId).then(() => {}));
    return "error" in result ? NextResponse.json(result, { status: 400 }) : NextResponse.json(result);
  }

  // A Google Slides link, to read here as a PowerPoint (editable): Cloudinary
  // fetches Google's PowerPoint copy and keeps it a moment for the console to
  // read (lib/slides/pptx-import.ts); "drop" deletes it once it's read.
  if (body.action === "link-pptx") {
    const id = googleSlidesId(body.url);
    if (!id) return NextResponse.json({ error: LINK_HELP }, { status: 400 });
    try {
      const got = await uploadFromUrl(config, `https://docs.google.com/presentation/d/${id}/export/pptx`, { public_id: `${newId(member.churchId)}.pptx` }, "raw");
      return NextResponse.json({ url: String(got.secure_url ?? ""), public_id: String(got.public_id ?? ""), title: await googleTitle(id) });
    } catch {
      return NextResponse.json({ error: NOT_SHARED }, { status: 422 });
    }
  }
  if (body.action === "drop") {
    const publicId = typeof body.public_id === "string" ? body.public_id : "";
    // Only an import's own file, in this church's folder.
    if (!publicId.startsWith(`${churchFolder(member.churchId)}/imp_`)) return NextResponse.json({ error: "Not this church's import." }, { status: 400 });
    after(() => destroy(config, "raw", publicId).then(() => {}));
    return NextResponse.json({ ok: true });
  }

  if (body.action === "link") {
    const id = googleSlidesId(body.url);
    if (!id) return NextResponse.json({ error: LINK_HELP }, { status: 400 });
    let uploaded: Record<string, unknown>;
    try {
      uploaded = await uploadFromUrl(config, `https://docs.google.com/presentation/d/${id}/export/pdf`, { public_id: newId(member.churchId) });
    } catch (e) {
      // Shared, but over what the Cloudinary plan takes in one file: the
      // downloaded PDF is read in the browser a page at a time, with no such limit.
      if (/too large/i.test(e instanceof Error ? e.message : "")) return NextResponse.json({ error: TOO_BIG }, { status: 413 });
      return NextResponse.json({ error: NOT_SHARED }, { status: 422 });
    }
    const publicId = String(uploaded.public_id ?? "");
    const result = await addSlides(config, supabase, member, deck.id, publicId, Number(uploaded.pages) || 1, deck.name, null, sizeOf(uploaded));
    return "error" in result ? NextResponse.json(result, { status: 400 }) : NextResponse.json(result);
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}

const LINK_HELP = "Paste the link to a Google Slides presentation (it starts with docs.google.com/presentation).";
const NOT_SHARED = "Google didn't share that presentation. In Google Slides, click Share, set General access to “Anyone with the link”, then try again. Or download it as PDF (File, Download) and import the file.";
const TOO_BIG = "This presentation is too big to bring in from the link. In Google Slides, choose File, Download, PDF, and import that file.";
const googleSlidesId = (url: unknown) => (typeof url === "string" ? url : "").match(/docs\.google\.com\/presentation\/d\/([\w-]{20,})/)?.[1] ?? null;

/** A shared Google Slides presentation's name (its page's title), or "". */
async function googleTitle(id: string): Promise<string> {
  try {
    const res = await fetch(`https://docs.google.com/presentation/d/${id}/edit`, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    const title = (await res.text()).match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
    return title.replace(/\s*-\s*Google (Slides|Präsentationen|Diapositives)\s*$/i, "").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim().slice(0, 100);
  } catch {
    return "";
  }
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
  // The page is the background: filling ReedArk's 16:9 page, or (another shape) all of it in the middle.
  const ratio = size ? size.w / size.h : CANVAS_W / CANVAS_H;
  const fills = Math.abs(ratio - CANVAS_W / CANVAS_H) < 0.02;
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
        background: { color: "#000000", image: url, public_id: publicId, ...(!fills && { fit: "contain" }), dim: 0 },
        layers: [],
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
