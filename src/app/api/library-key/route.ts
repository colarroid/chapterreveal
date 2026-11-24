import { NextResponse } from "next/server";
import { allowed, churchKey, sealKeyTo, staffOnly } from "@/lib/library/server";

export const dynamic = "force-dynamic";

// The church's key for its Bibles and songs, for one console: the console
// makes a lock it can't export (an RSA-OAEP key pair in its browser) and
// sends the open half; the key comes back sealed to it, so it's never seen
// in the open, in the browser or on the network (lib/scripture/bible-crypto).
export async function POST(req: Request) {
  const s = await staffOnly();
  if (s instanceof NextResponse) return s;
  const body = (await req.json().catch(() => ({}))) as { publicKey?: unknown };
  // A 2048-bit SPKI key is about 400 characters of base64.
  if (typeof body.publicKey !== "string" || body.publicKey.length < 200 || body.publicKey.length > 1200) return NextResponse.json({ error: "Bad lock" }, { status: 400 });
  const refused = await allowed(s, "key", "key");
  if (refused) return refused;
  try {
    return NextResponse.json({ sealed: sealKeyTo(body.publicKey, await churchKey(s)) }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Bad lock" }, { status: 400 });
  }
}
