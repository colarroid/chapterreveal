import type { SupabaseClient } from "@supabase/supabase-js";
import { churchFolder, deliveryUrl } from "@/lib/cloudinary";
import { OFFICE_SLIDES } from "@/lib/media-urls";
import { canvasFileIds } from "@/lib/slides/canvas";

/** One picture on a picture slide, as stored in slides.images. */
export interface SlideImage {
  url: string;
  public_id: string;
}

// A picture's id, or an imported presentation's (PowerPoint keeps its
// extension in the id: Cloudinary converts it under the same name).
const OWN_ID = new RegExp(`^[\\w/-]+(\\.(?:${OFFICE_SLIDES.join("|")}))?$`);

/** A Cloudinary id in this church's own folder, or null. */
export function ownPublicId(churchId: string, value: unknown): string | null {
  return typeof value === "string" && value.startsWith(`${churchFolder(churchId)}/`) && OWN_ID.test(value) ? value : null;
}

export const imageEntry = (cloudName: string, publicId: string): SlideImage => ({ url: deliveryUrl(cloudName, "image", publicId), public_id: publicId });

/**
 * The files the church's other slides still show: picture and video slides,
 * the pictures on designed (canvas) slides, and announcements' band pictures. Every slide of an imported
 * presentation is a page of one file, so a file is deleted from Cloudinary
 * only when the last slide using it goes. `exceptSlide`: leave that slide
 * out (the one being deleted), or null for every slide.
 */
export async function filesInUse(supabase: SupabaseClient, churchId: string, exceptSlide: string | null): Promise<Set<string>> {
  let q = supabase.from("slides").select("kind, public_id, images, canvas").eq("church_id", churchId).in("kind", ["image", "video", "canvas"]);
  if (exceptSlide) q = q.neq("id", exceptSlide);
  // Announcements' band pictures too (migration 0089; before it, there are none).
  const [{ data }, { data: notices }] = await Promise.all([q, supabase.from("announcements").select("look").eq("church_id", churchId)]);
  const used = new Set<string>();
  for (const a of (notices ?? []) as { look: { public_id?: unknown } | null }[]) if (typeof a.look?.public_id === "string") used.add(a.look.public_id);
  for (const s of (data ?? []) as { kind: string; public_id: string | null; images: SlideImage[] | null; canvas: unknown }[]) {
    if (s.public_id) used.add(s.public_id);
    for (const i of s.images ?? []) used.add(i.public_id);
    for (const f of canvasFileIds(s.canvas)) used.add(f);
  }
  return used;
}
