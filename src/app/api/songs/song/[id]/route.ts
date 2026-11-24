import { NextResponse } from "next/server";
import { allowed, churchKey, seal, sealedResponse, staffOnly } from "@/lib/library/server";

export const dynamic = "force-dynamic";

// One library song's words (as ReedArk's library has it), for the console:
// a song just added, or one put back to the library's version. A church's
// admins and operators only, encrypted with its key, within a day's allowance.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const s = await staffOnly();
  if (s instanceof NextResponse) return s;
  const refused = await allowed(s, "song", id);
  if (refused) return refused;
  const { data } = await s.admin.from("songs").select("title, author, copyright, ccli_number, slides").eq("id", id).or(`church_id.is.null,church_id.eq.${s.churchId}`).maybeSingle();
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return sealedResponse(seal(JSON.stringify({ id, ...data }), await churchKey(s)));
}
