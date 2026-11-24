"use client";

// The church's key for its Bibles and songs (lib/library/server). It never
// arrives in the open: this console makes a lock (an RSA-OAEP key pair whose
// private half can't be exported), sends the open half to /api/library-key,
// and the key comes back sealed to it, opened here straight into a key that
// can't be exported either. Both are kept in this browser's IndexedDB, so the
// console reads its encrypted offline copies without the internet, while
// copying the stored files, or a download caught on the network, gives
// nothing readable anywhere else.

const DB = "reedark-keys";
const STORE = "keys";
/** The church key, opened from its sealed copy. (Keys kept under the old name, fetched in the open, are dropped.) */
const NAME = "library-v2";
const LOCK = "lock";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function stored<T>(name: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const get = db.transaction(STORE).objectStore(STORE).get(name);
      get.onsuccess = () => resolve((get.result as T | undefined) ?? null);
      get.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function keep(name: string, value: unknown) {
  try {
    const db = await openDb();
    const store = db.transaction(STORE, "readwrite").objectStore(STORE);
    store.put(value, name);
    // The key that came in the open before sealing: gone.
    if (name === NAME) store.delete("bible");
  } catch {
    // Private mode or storage blocked: fetched again next time.
  }
}

/** This console's lock: the private half can't leave this browser. */
async function lock(): Promise<CryptoKeyPair> {
  const kept = await stored<CryptoKeyPair>(LOCK);
  if (kept?.privateKey && kept.publicKey) return kept;
  const pair = await crypto.subtle.generateKey({ name: "RSA-OAEP", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, false, ["wrapKey", "unwrapKey"]);
  await keep(LOCK, pair);
  return pair;
}

const base64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)));

let current: Promise<CryptoKey> | null = null;

/** This church's key: kept in this browser, else sealed to this console by the server (then kept). */
export function bibleKey(): Promise<CryptoKey> {
  current ??= (async () => {
    const kept = await stored<CryptoKey>(NAME);
    if (kept) return kept;
    const pair = await lock();
    const res = await fetch("/api/library-key", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ publicKey: base64(await crypto.subtle.exportKey("spki", pair.publicKey)) }),
    });
    const data = (await res.json().catch(() => ({}))) as { sealed?: string; error?: string };
    if (!res.ok || typeof data.sealed !== "string") throw new Error(data.error ?? "Couldn't get the key for this church's Bibles and songs.");
    const sealed = Uint8Array.from(atob(data.sealed), (c) => c.charCodeAt(0));
    // Opened straight into a key that can't be exported: usable here, never readable out.
    const key = await crypto.subtle.unwrapKey("raw", sealed, pair.privateKey, { name: "RSA-OAEP" }, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
    await keep(NAME, key);
    return key;
  })();
  current.catch(() => (current = null));
  return current;
}

/**
 * Opens what the server sealed (a Bible, the songs): 12-byte IV, then the
 * ciphertext and tag. `gzip`: it was compressed before it was encrypted
 * (the X-Bible-Encoding header); copies kept from before that aren't.
 */
export async function decryptBible(data: ArrayBuffer, gzip = false): Promise<string> {
  const key = await bibleKey();
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: data.slice(0, 12) }, key, data.slice(12));
  if (!gzip) return new TextDecoder().decode(plain);
  return new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
}

/** Seals text in this browser with the church's key, as the server does (for copies kept here). */
export async function sealHere(text: string): Promise<ArrayBuffer> {
  const key = await bibleKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const packed = await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
  const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, packed);
  const out = new Uint8Array(12 + sealed.byteLength);
  out.set(iv, 0);
  out.set(new Uint8Array(sealed), 12);
  return out.buffer;
}

/** On sign out: the keys leave this browser. */
export function forgetBibleKey() {
  current = null;
  try {
    indexedDB.deleteDatabase(DB);
  } catch {}
}
