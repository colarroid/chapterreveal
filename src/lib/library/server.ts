import { constants, createCipheriv, createPublicKey, publicEncrypt, randomBytes } from "node:crypto";
import { gzipSync } from "node:zlib";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/supabase/server";

// The whole of a Bible or of the song library leaves this server for one
// kind of person only, a church's staff (an admin or operator, in
// church_members; the congregation follows a church and only ever sees the
// passages of its sermons), and only encrypted with the church's own key.
// That key never leaves in the open either: it's sealed to a lock the
// console made and can't export (/api/library-key), so a saved file or a
// captured download is unreadable anywhere but in that console. Every full
// download is written down (library_downloads), and more than a day's
// allowance is refused: a console needs a handful; scraping needs many.

/** A day's allowance per person: Bible files, song libraries, single songs, keys. */
// Songs: the whole library comes down each time a console opens (a copy older than two minutes), so a
// busy day of reloads (a Sunday, or testing) went past 30 and the console waited on it (2026-12-01).
export const DAILY = { bible: 60, songs: 150, song: 400, key: 20 } as const;
export type DownloadKind = keyof typeof DAILY;

export interface Staff {
  userId: string;
  churchId: string;
  /** Reads with the service key: only after the checks here. */
  admin: SupabaseClient;
}

/** The signed-in church staff member asking, or the response to send them instead. */
export async function staffOnly(): Promise<Staff | NextResponse> {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return NextResponse.json({ error: "Not set up" }, { status: 500 });
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data } = await admin.from("church_members").select("church_id").eq("user_id", user.id).maybeSingle();
  if (!data?.church_id) return NextResponse.json({ error: "Only a church's admins and operators can open this." }, { status: 403 });
  return { userId: user.id, churchId: data.church_id as string, admin };
}

/** Within today's allowance (and written down), or the response refusing it. */
export async function allowed(s: Staff, kind: DownloadKind, item: string): Promise<NextResponse | null> {
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const { count } = await s.admin.from("library_downloads").select("id", { count: "exact", head: true }).eq("user_id", s.userId).eq("kind", kind).gte("at", since);
  if ((count ?? 0) >= DAILY[kind]) return NextResponse.json({ error: "That's more downloads than a console needs in a day. Try again tomorrow, or contact ReedArk." }, { status: 429 });
  await s.admin.from("library_downloads").insert({ user_id: s.userId, church_id: s.churchId, kind, item: item.slice(0, 80) });
  return null;
}

/** The church's own key (made the first time it's asked for). */
export async function churchKey(s: Staff): Promise<Buffer> {
  await s.admin.from("church_keys").upsert({ church_id: s.churchId }, { onConflict: "church_id", ignoreDuplicates: true });
  const { data, error } = await s.admin.from("church_keys").select("key").eq("church_id", s.churchId).single();
  if (error || typeof data?.key !== "string") throw new Error("No key");
  // bytea comes back as \x and hex.
  return Buffer.from((data.key as string).replace(/^\\x/, ""), "hex");
}

/** Compressed, then encrypted with the church's key (AES-256-GCM): 12-byte IV, ciphertext, tag. */
export function seal(plain: Buffer | string, key: Buffer): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const packed = gzipSync(typeof plain === "string" ? Buffer.from(plain) : plain);
  return Buffer.concat([iv, cipher.update(packed), cipher.final(), cipher.getAuthTag()]);
}

/** A sealed response: only this church's console can open it. */
export function sealedResponse(body: Buffer): NextResponse {
  return new NextResponse(new Uint8Array(body), {
    headers: { "Content-Type": "application/octet-stream", "X-Bible-Encoding": "gzip", "Cache-Control": "private, no-store" },
  });
}

/** The church's key, sealed to a console's lock (an RSA-OAEP public key, SHA-256): only that console can open it. */
export function sealKeyTo(publicKeySpkiBase64: string, key: Buffer): string {
  const pub = createPublicKey({ key: Buffer.from(publicKeySpkiBase64, "base64"), format: "der", type: "spki" });
  return publicEncrypt({ key: pub, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, key).toString("base64");
}
