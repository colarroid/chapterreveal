// Keeps scripture available through network drops (registered in production
// by src/components/offline.tsx).
//
//  - Bibles: served from the browser's copy, downloaded only when there
//    isn't one. A Bible's file never changes under the same address (a
//    licensed one re-uploaded gets a new version), so there's nothing to
//    refresh. The console stores each one it loads, and the others in the
//    background (bible.ts), so they're here even from before this worker.
//  - The app's code (/_next/static): never changes under the same name, so
//    the stored copy is always right.
//  - Pictures (slides, backgrounds, on Cloudinary, whose addresses change
//    with the picture): the kept copy, else fetched and kept. The loading
//    screen saves the church's ahead (src/lib/offline-kit.ts), so a reload,
//    or the screens with the internet gone, show them at once.
//  - Fonts, the logo and the audio worklet: the kept copy at once, a fresh
//    one fetched behind it for next time.
//  - The console pages and the projector page: from the network when it
//    answers within a few seconds, otherwise the last copy. A reload during
//    an outage still opens the console with the Bible ready.
// Everything else (sign-in, saving, speech) goes to the network as normal.

const BIBLES = "scripture-bibles"; // Same name as BIBLE_CACHE in src/lib/scripture/bible.ts.
const STATIC = "scripture-static-v1";
const PAGES = "scripture-pages-v1";
const MEDIA = "scripture-media-v1"; // Same name as MEDIA_CACHE in src/lib/offline-kit.ts.
const FILES = "scripture-files-v1";
// Videos on designed slides (an imported PowerPoint's), kept on this computer only, never uploaded
// (src/lib/slides/device-video.ts): kept on update, and on sign-out too (there's no other copy to fetch again).
const VIDEOS = "scripture-videos-v1"; // Same name as VIDEO_CACHE there.
const KEEP = [BIBLES, STATIC, PAGES, MEDIA, FILES, VIDEOS];
const MEDIA_MAX = 600;
const PAGE_WAIT_MS = 4000;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name.startsWith("scripture-") && !KEEP.includes(name)) await caches.delete(name);
      // Bibles were once kept here as plain text (licensed ones from a public
      // address, built-in ones from /bibles/ until 2026-11-23); the encrypted
      // ones (/api/bible) replace them. The word study stays. Same test as
      // isPlainBibleCopy in src/lib/scripture/bible.ts.
      const bibles = await caches.open(BIBLES);
      for (const req of await bibles.keys()) if (isPlainBibleCopy(req.url)) await bibles.delete(req);
      await self.clients.claim();
    })(),
  );
});

// Signing out clears the stored pages and pictures: they hold the church's details.
self.addEventListener("message", (event) => {
  // The pictures are the church's too.
  if (event.data === "sign-out") event.waitUntil(Promise.all([caches.delete(PAGES), caches.delete(MEDIA)]));
});

// Bibles (/api/bible: encrypted for the church, so they're safe to keep)
// and the word study (/bibles/words-<n>.json: not Bible text).
const isBible = (url) =>
  url.origin === self.location.origin &&
  ((url.pathname.startsWith("/bibles/") && url.pathname.endsWith(".json")) || url.pathname.startsWith("/api/bible/"));

const isPlainBibleCopy = (url) => url.includes("/storage/v1/object/public/bibles/") || /\/bibles\/(?!words-)[a-z0-9-]+\.json$/.test(new URL(url).pathname);

const isOfflinePage = (url) => url.origin === self.location.origin && /^\/(scriptures|dashboard|songs|screen\/[^/]+)\/?$/.test(url.pathname);

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (isBible(url)) return event.respondWith(keptFirst(BIBLES, req.url));
  if (url.origin === self.location.origin && url.pathname.startsWith("/_next/static/")) return event.respondWith(cacheFirst(STATIC, req));
  if (url.hostname === "res.cloudinary.com" && url.pathname.includes("/image/upload/")) return event.respondWith(picture(req));
  if (url.origin === self.location.origin && /^\/(fonts|brand|worklets)\//.test(url.pathname)) return event.respondWith(keptThenRefresh(FILES, req));
  if (req.mode === "navigate" && isOfflinePage(url)) return event.respondWith(networkThenCache(PAGES, req, url.origin + url.pathname));
});

// A picture: kept, else fetched with CORS (readable, so it can be kept
// without counting as an opaque file's padded size) and kept. Cloudinary
// picks the format from what's accepted, which may differ between requests:
// any kept copy of the address will do.
async function picture(req) {
  const cache = await caches.open(MEDIA);
  const hit = await cache.match(req.url, { ignoreVary: true });
  if (hit) return hit;
  try {
    const res = await fetch(req.url, { mode: "cors", credentials: "omit", headers: { Accept: req.headers.get("Accept") || "image/*" } });
    if (res.ok) void cache.put(req.url, res.clone()).then(() => trim(cache, MEDIA_MAX));
    return res;
  } catch {
    // No CORS from this host, or offline: as the page asked.
    return fetch(req);
  }
}

async function keptThenRefresh(cacheName, req) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  const fresh = fetch(req).then((res) => {
    if (res.ok) void cache.put(req, res.clone());
    return res;
  });
  if (hit) {
    fresh.catch(() => {});
    return hit;
  }
  return fresh;
}

async function keptFirst(cacheName, key) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(key);
  if (hit) return hit;
  // Same site: the sign-in cookie goes along, which /api/bible needs.
  const res = await fetch(key, { credentials: "same-origin" }).catch(() => null);
  if (res?.ok) await cache.put(key, res.clone()).then(() => dropOldVersions(cache, key));
  return res ?? Response.error();
}

// Each new release brings new code files under new names, and the old ones
// are never asked for again. Keep the newest few hundred (a release is well
// under that) so the store doesn't grow release after release.
const STATIC_MAX = 400;

async function cacheFirst(cacheName, req) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) void cache.put(req, res.clone()).then(() => trim(cache, STATIC_MAX));
  return res;
}

/** Drops the oldest entries (the store keeps them in the order they were added). */
async function trim(cache, max) {
  const keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - max))) await cache.delete(k);
}

// An added translation re-uploaded on the admin site gets a new version
// (/api/bible/<id>/v2); the old one is never needed again.
async function dropOldVersions(cache, key) {
  const m = key.match(/^(.*\/api\/bible\/[^/]+\/)v\d+$/);
  if (!m) return;
  for (const k of await cache.keys()) if (k.url !== key && k.url.startsWith(m[1])) await cache.delete(k);
}

async function networkThenCache(cacheName, req, key) {
  const cache = await caches.open(cacheName);
  const network = fetch(req).then((res) => {
    // Only real pages: not a redirect to sign-in, not an error page.
    if (res.ok && !res.redirected) void cache.put(key, res.clone());
    return res;
  });
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), PAGE_WAIT_MS));
  try {
    const first = await Promise.race([network, timeout]);
    if (first) return first;
    // Slow network: the stored page now if there is one, otherwise keep waiting.
    return (await cache.match(key)) ?? (await network);
  } catch {
    return (await cache.match(key)) ?? Response.error();
  }
}
