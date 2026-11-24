import { createCipheriv, randomBytes } from "node:crypto";
import { gzipSync } from "node:zlib";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";
import { BUILT_IN_TRANSLATIONS, BUILT_IN_VERSION, builtInBiblePath } from "@/lib/scripture/translations";

export const dynamic = "force-dynamic";

// A licensed Bible (added on the admin site) for a signed-in church member,
// encrypted with the church's own key (AES-256-GCM): what crosses the
// network, and the copy the console keeps for offline use, is unreadable
// without it. The console decrypts it in memory (lib/scripture/bible-crypto).
// The file itself is in a private bucket that only this server reads (with
// the service key, after checking who's asking): no one can download it
// from storage themselves, so every copy outside the server is encrypted.
// It's compressed before it's encrypted (encrypted data doesn't compress):
// about a third of the download, said by the X-Bible-Encoding header.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; version: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id, version } = await params;
  // A built-in (public-domain) Bible: /api/bible/kjv/builtin, from built-in/ in the same private bucket.
  const builtIn = version === BUILT_IN_VERSION && BUILT_IN_TRANSLATIONS.some((t) => t.id === id);
  const v = Number(version.replace(/^v/, ""));
  if (!builtIn && (!/^[a-z0-9][a-z0-9-]{1,15}$/.test(id) || !Number.isInteger(v) || v < 1)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const supabase = await supabaseServer();
  // The church's key: only a church member has one.
  const { data: key, error: keyError } = await supabase.rpc("bible_key");
  if (keyError || typeof key !== "string") return NextResponse.json({ error: "No church" }, { status: 403 });
  // The bucket, read by this server alone (storage itself lets no member
  // read it: migration 0101). Without the service key (a local copy) it's
  // read as the member, as before that migration.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const reader = url && serviceKey ? createClient(url, serviceKey, { auth: { persistSession: false } }) : supabase;
  // A licensed one only while it's published (the admin site); a built-in one always.
  const { data: row } = builtIn ? { data: null } : await reader.from("translations").select("version").eq("id", id).eq("published", true).maybeSingle();
  if (!builtIn && !row) return NextResponse.json({ error: "Not found" }, { status: 404 });
  let file = await reader.storage.from("bibles").download(builtIn ? builtInBiblePath(id) : `${id}/v${v}.json`);
  // A version replaced on the admin site (its file is deleted then): the
  // current one instead, so a console opened before the upload still gets
  // the Bible rather than an error.
  if (!builtIn && (file.error || !file.data) && row && row.version !== v) file = await reader.storage.from("bibles").download(`${id}/v${row.version}.json`);
  if (file.error || !file.data) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(key, "base64"), iv);
  const packed = gzipSync(Buffer.from(await file.data.arrayBuffer()));
  const body = Buffer.concat([iv, cipher.update(packed), cipher.final(), cipher.getAuthTag()]);
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/octet-stream",
      "X-Bible-Encoding": "gzip",
      // Only this browser may keep it: it's this church's encryption.
      "Cache-Control": "private, max-age=86400",
    },
  });
}
