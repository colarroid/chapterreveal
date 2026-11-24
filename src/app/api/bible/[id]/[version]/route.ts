import { NextResponse } from "next/server";
import { allowed, churchKey, seal, sealedResponse, staffOnly } from "@/lib/library/server";
import { BUILT_IN_TRANSLATIONS, BUILT_IN_VERSION, builtInBiblePath } from "@/lib/scripture/translations";

export const dynamic = "force-dynamic";

// A Bible (licensed, added on the admin site, or built in) for a church's admin or operator,
// encrypted with the church's own key (AES-256-GCM): what crosses the
// network, and the copy the console keeps for offline use, is unreadable
// without it. The console decrypts it in memory (lib/scripture/bible-crypto).
// The file itself is in a private bucket that only this server reads (with
// the service key, after checking who's asking): no one can download it
// from storage themselves, so every copy outside the server is encrypted.
// It's compressed before it's encrypted (encrypted data doesn't compress):
// about a third of the download, said by the X-Bible-Encoding header.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; version: string }> }) {
  const { id, version } = await params;
  // A built-in (public-domain) Bible: /api/bible/kjv/builtin, from built-in/ in the same private bucket.
  const builtIn = version === BUILT_IN_VERSION && BUILT_IN_TRANSLATIONS.some((t) => t.id === id);
  const v = Number(version.replace(/^v/, ""));
  if (!builtIn && (!/^[a-z0-9][a-z0-9-]{1,15}$/.test(id) || !Number.isInteger(v) || v < 1)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  // A church's admins and operators only (the console), within a day's allowance.
  const s = await staffOnly();
  if (s instanceof NextResponse) return s;
  // A licensed one only while it's published (the admin site); a built-in one always.
  const { data: row } = builtIn ? { data: null } : await s.admin.from("translations").select("version").eq("id", id).eq("published", true).maybeSingle();
  if (!builtIn && !row) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const refused = await allowed(s, "bible", id);
  if (refused) return refused;
  let file = await s.admin.storage.from("bibles").download(builtIn ? builtInBiblePath(id) : `${id}/v${v}.json`);
  // A version replaced on the admin site (its file is deleted then): the
  // current one instead, so a console opened before the upload still gets
  // the Bible rather than an error.
  if (!builtIn && (file.error || !file.data) && row && row.version !== v) file = await s.admin.storage.from("bibles").download(`${id}/v${row.version}.json`);
  if (file.error || !file.data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const res = sealedResponse(seal(Buffer.from(await file.data.arrayBuffer()), await churchKey(s)));
  // Only this browser may keep it: it's this church's encryption.
  res.headers.set("Cache-Control", "private, max-age=86400");
  return res;
}
