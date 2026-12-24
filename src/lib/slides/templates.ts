// Public slide templates every church can start from (Slides → Templates),
// made and published by ReedArk's admins (Settings → Templates; migration
// 0119). Using one makes a presentation of the church's own with copies of
// its slides: every part its own layer, to change as the church likes, while
// the template stays as it is.

import { isOwnMedia } from "@/lib/display/theme";
import { canvasFileIds, parseCanvas, type CanvasDoc } from "./canvas";

export interface TemplateCategory {
  id: string;
  name: string;
  position: number;
}

export interface TemplateSlide {
  title: string;
  canvas: CanvasDoc;
}

export interface SlideTemplate {
  id: string;
  category_id: string;
  name: string;
  /** A line about its look, under its name. */
  look: string;
  slides: TemplateSlide[];
  published: boolean;
  created_at: string;
}

/** The category with Welcome to Closing in one set, once in each look (migration 0131). */
export const EVERY_SERVICE = "every-service";
/** A template's name in lists: what it's for, and for one in several looks, which. */
export const templateLabel = (t: SlideTemplate, category: string) => (t.category_id === EVERY_SERVICE ? `${category || "Every service"}, ${t.name}` : category || t.name);

/** What to read from slide_templates. */
export const TEMPLATE_COLUMNS = "id, category_id, name, look, slides, published, created_at";

/** A template row from anywhere, its slides drawn only with what a screen may show; null when it has none. */
export function cleanTemplate(row: unknown): SlideTemplate | null {
  const o = row && typeof row === "object" ? (row as Record<string, unknown>) : null;
  if (!o || typeof o.id !== "string" || typeof o.name !== "string") return null;
  const slides = (Array.isArray(o.slides) ? o.slides : []).flatMap((s): TemplateSlide[] => {
    const x = s && typeof s === "object" ? (s as Record<string, unknown>) : null;
    return x ? [{ title: typeof x.title === "string" ? x.title.slice(0, 120) : "", canvas: parseCanvas(x.canvas, isOwnMedia) }] : [];
  });
  if (!slides.length) return null;
  return {
    id: o.id,
    category_id: typeof o.category_id === "string" ? o.category_id : "",
    name: o.name,
    look: typeof o.look === "string" ? o.look : "",
    slides,
    published: o.published === true,
    created_at: typeof o.created_at === "string" ? o.created_at : "",
  };
}

/** Where a template says this, a church's copy has its own name. */
export const YOUR_CHURCH = "Your church";

/**
 * A template's slide as a church's own copy: the same look, without the
 * Cloudinary ids of the template's files, so nothing the church does with
 * its copy (deleting it, changing a picture) ever deletes them.
 */
export function adoptable(doc: CanvasDoc, church = ""): CanvasDoc {
  const copy = JSON.parse(JSON.stringify(doc)) as CanvasDoc & { background: { public_id?: string } };
  delete copy.background.public_id;
  for (const l of copy.layers as unknown as Record<string, unknown>[]) {
    delete l.public_id;
    delete l.files;
    if (church && l.text === YOUR_CHURCH) l.text = church;
    if (l.picture && typeof l.picture === "object") delete (l.picture as Record<string, unknown>).public_id;
  }
  return copy;
}

/** A slide row as a template's: a designed slide as it is; a picture slide (a page brought in as a picture) as a page with that picture behind. */
export function asTemplateSlide(s: {
  title: string | null;
  kind: string;
  canvas: unknown;
  image_url: string | null;
  public_id: string | null;
  fit: string | null;
}): { title: string; canvas: unknown } | null {
  const title = (s.title ?? "").slice(0, 120);
  if (s.kind === "canvas" && s.canvas) return { title, canvas: s.canvas };
  if (s.kind === "image" && s.image_url)
    return {
      title,
      canvas: { v: 1, background: { color: "#000000", image: s.image_url, ...(s.public_id && { public_id: s.public_id }), ...(s.fit === "contain" && { fit: "contain" }), dim: 0 }, layers: [] },
    };
  return null;
}

/** Every Cloudinary file a template's slides show (kept while it's a template: template_file_ids). */
export const templateFiles = (slides: { canvas: unknown }[]): string[] => [...new Set(slides.flatMap((s) => canvasFileIds(s.canvas)))];

/** A category's id from its name: "Offering & tithes" → "offering-tithes". */
export const categoryId = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "category";
