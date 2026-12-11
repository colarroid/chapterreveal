import { NextResponse } from "next/server";
import { churchFolder, cloudinaryConfig, destroy } from "@/lib/cloudinary";
import { canvasFileIds } from "@/lib/slides/canvas";
import { OFFICE_SLIDES } from "@/lib/media-urls";
import { supabaseServer } from "@/lib/supabase/server";
import { templateFileIds, type SlideImage } from "../media";
import { churchMember } from "../member";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Deletes several slides at once, or a whole presentation, with their
// files: every slide of an imported presentation (a PowerPoint or PDF) in
// one go, or a presentation and everything in it. A file another slide
// still shows stays. If Cloudinary can't delete a file, nothing is deleted,
// so nothing is left behind in storage that no slide points at.
//
//   { ids: [...] }     these slides
//   { deck_id: "…" }   the presentation and all its slides

const office = new RegExp(`\\.(?:${OFFICE_SLIDES.join("|")})$`);
/** At once, so a long presentation isn't deleted one file at a time. */
const AT_ONCE = 8;

export async function POST(req: Request) {
  const member = await churchMember();
  if (member instanceof NextResponse) return member;
  const body = (await req.json().catch(() => ({}))) as { ids?: unknown; deck_id?: unknown };
  const ids = Array.isArray(body.ids) ? body.ids.filter((v): v is string => typeof v === "string").slice(0, 1000) : [];
  const deckId = typeof body.deck_id === "string" ? body.deck_id : null;
  if (!ids.length && !deckId) return NextResponse.json({ error: "Nothing to delete." }, { status: 400 });

  const supabase = await supabaseServer();
  if (deckId) {
    const { data: deck } = await supabase.from("slide_decks").select("id").eq("id", deckId).eq("church_id", member.churchId).maybeSingle();
    if (!deck) return NextResponse.json({ error: "That presentation isn't this church's." }, { status: 404 });
  }

  // Every media slide of the church: the ones going, and the ones staying
  // (whose files must stay too).
  const { data: media, error: readError } = await supabase.from("slides").select("id, kind, public_id, images, deck_id, canvas").eq("church_id", member.churchId).in("kind", ["image", "video", "canvas"]);
  if (readError) return NextResponse.json({ error: readError.message }, { status: 400 });
  const chosen = new Set(ids);
  const going = (s: { id: string; deck_id: string | null }) => chosen.has(s.id) || (deckId !== null && s.deck_id === deckId);
  const files = new Map<string, "image" | "video">();
  // A template's pictures stay, even once the presentation it was made from is gone.
  const kept = await templateFileIds(supabase);
  for (const s of (media ?? []) as { id: string; kind: string; public_id: string | null; images: SlideImage[] | null; deck_id: string | null; canvas: unknown }[]) {
    // A designed slide's pictures are its uploads (only this church's own folder is ever deleted).
    const own = [...(s.public_id ? [s.public_id] : []), ...(s.images ?? []).map((i) => i.public_id), ...canvasFileIds(s.canvas).filter((f) => f.startsWith(`${churchFolder(member.churchId)}/`))];
    for (const f of own) {
      if (going(s)) files.set(f, s.kind === "video" ? "video" : "image");
      else kept.add(f);
    }
  }
  const remove = [...files].filter(([f]) => !kept.has(f));

  const config = cloudinaryConfig();
  if (config && remove.length) {
    for (let i = 0; i < remove.length; i += AT_ONCE) {
      const results = await Promise.all(remove.slice(i, i + AT_ONCE).map(([f, kind]) => destroy(config, kind, f)));
      if (results.some((ok) => !ok)) return NextResponse.json({ error: "Cloudinary didn't delete everything. Try again." }, { status: 502 });
    }
    // An imported PowerPoint's original, in case it outlived its conversion.
    await Promise.allSettled(remove.filter(([f]) => office.test(f)).map(([f]) => destroy(config, "raw", f)));
  }

  const slides = deckId ? supabase.from("slides").delete().eq("church_id", member.churchId).eq("deck_id", deckId) : supabase.from("slides").delete().eq("church_id", member.churchId).in("id", ids);
  const { error } = await slides;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (deckId) {
    const { error: deckError } = await supabase.from("slide_decks").delete().eq("id", deckId).eq("church_id", member.churchId);
    if (deckError) return NextResponse.json({ error: deckError.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
