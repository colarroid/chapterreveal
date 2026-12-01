import { NextResponse } from "next/server";
import { cloudinaryConfig, destroy } from "@/lib/cloudinary";
import { supabaseServer } from "@/lib/supabase/server";
import { filesInUse, ownPublicId } from "../media";
import { churchMember } from "../member";

export const dynamic = "force-dynamic";

// Pictures a designed (canvas) slide no longer shows: taken off it and
// saved, or uploaded while editing and then left behind (Cancel). Called by
// the editor after it saves or closes, so Undo while editing never brings
// back a picture that's already gone. Only this church's own uploads, and
// only those no slide shows (another designed slide, a copy of this one),
// are deleted from Cloudinary.
export async function POST(req: Request) {
  const member = await churchMember();
  if (member instanceof NextResponse) return member;
  const body = (await req.json().catch(() => ({}))) as { public_ids?: unknown };
  const ids = [...new Set((Array.isArray(body.public_ids) ? body.public_ids : []).slice(0, 100).map((v) => ownPublicId(member.churchId, v)).filter((v): v is string => !!v))];
  if (!ids.length) return NextResponse.json({ deleted: 0 });
  const config = cloudinaryConfig();
  if (!config) return NextResponse.json({ deleted: 0 });
  const supabase = await supabaseServer();
  const used = await filesInUse(supabase, member.churchId, null);
  const going = ids.filter((f) => !used.has(f));
  // A picture or a video (an imported PowerPoint's): the editor doesn't say which, and the other answers "not found".
  const results = await Promise.all(going.map(async (f) => (await Promise.all([destroy(config, "image", f), destroy(config, "video", f)])).every(Boolean)));
  return NextResponse.json({ deleted: results.filter(Boolean).length });
}
