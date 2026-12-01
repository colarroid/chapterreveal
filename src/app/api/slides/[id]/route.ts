import { NextResponse } from "next/server";
import { cloudinaryConfig, destroy } from "@/lib/cloudinary";
import { supabaseServer } from "@/lib/supabase/server";
import { filesInUse, imageEntry, ownPublicId, type SlideImage } from "../media";
import { churchMember } from "../member";
import { canvasFileIds, canvasVideoIds } from "@/lib/slides/canvas";

export const dynamic = "force-dynamic";

const COLUMNS = "id, kind, title, body, image_url, images, position, expires_at, deck_id, fit, heading, notes, transition";

async function loadSlide(id: string) {
  const member = await churchMember();
  if (member instanceof NextResponse) return member;
  const supabase = await supabaseServer();
  const { data } = await supabase.from("slides").select("id, kind, public_id, images, canvas").eq("id", id).eq("church_id", member.churchId).maybeSingle();
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return { member, supabase, slide: data as { id: string; kind: string; public_id: string | null; images: SlideImage[]; canvas: unknown } };
}

// Changes a picture slide's pictures: the full new list, in order. New ones
// must be this church's uploads; pictures taken off are deleted from
// Cloudinary. The database checks the plan's pictures-per-slide.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const got = await loadSlide(id);
  if (got instanceof NextResponse) return got;
  const { member, supabase, slide } = got;
  const config = cloudinaryConfig();
  if (!config) return NextResponse.json({ error: "Uploads aren't set up yet." }, { status: 500 });
  if (slide.kind !== "image") return NextResponse.json({ error: "Only picture slides have pictures to change." }, { status: 400 });

  const body = (await req.json().catch(() => ({}))) as { public_ids?: unknown };
  const ids = (Array.isArray(body.public_ids) ? body.public_ids : []).map((v) => ownPublicId(member.churchId, v));
  if (!ids.length || ids.some((v) => !v)) return NextResponse.json({ error: "A picture slide needs at least one of this church's pictures." }, { status: 400 });

  // Pictures already on the slide keep their address (an imported page's names its page).
  const had = new Map(slide.images.map((i) => [i.public_id, i]));
  const images = ids.map((pid) => had.get(pid!) ?? imageEntry(config.cloudName, pid!));
  const { data, error } = await supabase
    .from("slides")
    .update({ images, image_url: images[0].url, public_id: images[0].public_id, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select(COLUMNS)
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const kept = new Set(ids);
  const used = await filesInUse(supabase, member.churchId, id);
  await Promise.allSettled(slide.images.filter((i) => !kept.has(i.public_id) && !used.has(i.public_id)).map((i) => destroy(config, "image", i.public_id)));
  return NextResponse.json(data);
}

// Deletes a slide, and its pictures or video from Cloudinary (unless another slide shows them).
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const got = await loadSlide(id);
  if (got instanceof NextResponse) return got;
  const { member, supabase, slide } = got;
  if (slide.kind === "image" || slide.kind === "video") {
    const config = cloudinaryConfig();
    // Files no other slide shows (the other pages of an imported presentation share one).
    const used = await filesInUse(supabase, member.churchId, id);
    const files = [...new Set(slide.kind === "video" ? (slide.public_id ? [slide.public_id] : []) : slide.images.map((i) => i.public_id))].filter((f) => !used.has(f));
    if (config) {
      const results = await Promise.all(files.map((f) => destroy(config, slide.kind === "video" ? "video" : "image", f)));
      if (results.some((ok) => !ok)) return NextResponse.json({ error: "Cloudinary didn't delete everything. Try again." }, { status: 502 });
    }
  }
  // A designed slide's uploaded pictures: once the slide is gone, unless another slide shows them.
  const canvasFiles = slide.kind === "canvas" ? canvasFileIds(slide.canvas).filter((f) => ownPublicId(member.churchId, f)) : [];
  const videos = new Set(slide.kind === "canvas" ? canvasVideoIds(slide.canvas) : []);
  const { error } = await supabase.from("slides").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (canvasFiles.length) {
    const config = cloudinaryConfig();
    const used = await filesInUse(supabase, member.churchId, null);
    if (config) await Promise.allSettled(canvasFiles.filter((f) => !used.has(f)).map((f) => destroy(config, videos.has(f) ? "video" : "image", f)));
  }
  return NextResponse.json({ ok: true });
}
