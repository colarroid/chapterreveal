import type { SupabaseClient } from "@supabase/supabase-js";
import { churchFolder, deliveryUrl } from "@/lib/cloudinary";
import { OFFICE_SLIDES } from "@/lib/media-urls";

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
 * The files the church's other slides still show. Every slide of an
 * imported presentation is a page of one file, so a file is deleted from
 * Cloudinary only when the last slide using it goes.
 */
export async function filesInUse(supabase: SupabaseClient, churchId: string, exceptSlide: string): Promise<Set<string>> {
  const { data } = await supabase.from("slides").select("public_id, images").eq("church_id", churchId).neq("id", exceptSlide).in("kind", ["image", "video"]);
  const used = new Set<string>();
  for (const s of (data ?? []) as { public_id: string | null; images: SlideImage[] | null }[]) {
    if (s.public_id) used.add(s.public_id);
    for (const i of s.images ?? []) used.add(i.public_id);
  }
  return used;
}
