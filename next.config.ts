import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The dev badge would show up on the projector and in vMix.
  devIndicators: false,
  // Which build this browser is running, for the update notice (it compares
  // with /api/version). Vercel sets the commit; locally it's "dev".
  env: { NEXT_PUBLIC_BUILD_ID: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev" },
  // The Bibles kept in the repo (data/bibles) are for the tests and build scripts only.
  outputFileTracingExcludes: { "*": ["data/bibles/**"] },
  experimental: {
    // Pages visited in the last 30 s reopen instantly from memory (tab
    // switching, the back button) instead of waiting on the server again.
    // Saving anything calls router.refresh(), which skips this.
    staleTimes: { dynamic: 30 },
  },
  // The live site's own *.vercel.app addresses send visitors to https://reedark.com.
  // Only production builds: preview builds stay reachable for testing.
  async redirects() {
    // "/index" serves the home page too: one address for it in search results.
    const home = [
      { source: "/index", destination: "/", permanent: true },
      // The Scriptures console was /dashboard until 2026-11-02: old links, bookmarks and installed apps.
      { source: "/dashboard", destination: "/scriptures", permanent: true },
      { source: "/dashboard/:path*", destination: "/scriptures/:path*", permanent: true },
      // This page was /sermon-summaries until 2026-11-06: it was already public and in the sitemap.
      { source: "/sermon-summaries", destination: "/your-companion", permanent: true },
    ];
    if (process.env.VERCEL_ENV !== "production") return home;
    return [
      ...home,
      {
        source: "/:path*",
        has: [{ type: "host", value: "(?<host>.+)\\.vercel\\.app" }],
        destination: "https://reedark.com/:path*",
        permanent: true,
      },
    ];
  },
  // The Bibles are not in the deployment (every deploy carried its own 49 MB
  // copy). Their text is in the private "bibles" bucket and reaches a church
  // only encrypted with its key, through /api/bible (built-in ones under
  // built-in/, lib/scripture/translations.ts). What's left here is the word
  // study (Hebrew and Greek words, not Bible text), served at
  // /bibles/words-<n>.json from the public bibles-public bucket.
  async rewrites() {
    const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
    if (!supabase) return [];
    return [{ source: "/bibles/:file(words-\\d+\\.json)", destination: `${supabase}/storage/v1/object/public/bibles-public/:file` }];
  },
  async headers() {
    return [
      {
        // The offline worker: always checked for a new version.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        // The slide fonts never change under the same name.
        source: "/fonts/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        // The word study never changes under the same name.
        source: "/bibles/:file*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=2592000" },
          // The admin site (another subdomain) reads these to preview them.
          // Public-domain text, so any origin may.
          { key: "Access-Control-Allow-Origin", value: "*" },
        ],
      },
    ];
  },
};

export default nextConfig;
