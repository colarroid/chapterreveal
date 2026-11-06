import { z } from "zod";

// What Kimi's search service returns, and how it's laid out for Kimi to read.
// Only the fields used here are required, so an extra or missing field in a
// result doesn't lose the search.

const Result = z.object({
  title: z.string().nullish(),
  url: z.string().nullish(),
  site_name: z.string().nullish(),
  snippet: z.string().nullish(),
  chunks: z.array(z.object({ text: z.string().nullish() })).nullish(),
});

export const SearchResults = z.object({ search_results: z.array(Result).nullish() });

export type SearchResult = z.infer<typeof Result>;

/** Enough for several pages of a song, without slowing Kimi's reading down. */
const MOST_CHARS = 16_000;

/** The query sent to the search service. */
export function lyricsQuery(query: string): string {
  return /\blyrics\b/i.test(query) ? query : `${query} lyrics`;
}

/** The results as plain text, best first and cut to size. Empty when no result has any words. */
export function songMaterial(results: SearchResult[]): string {
  let left = MOST_CHARS;
  const pages: string[] = [];
  for (const result of results) {
    const passages = (result.chunks ?? []).map((chunk) => chunk.text?.trim()).filter(Boolean);
    const words = passages.length ? passages.join("\n\n") : (result.snippet?.trim() ?? "");
    if (!words || left <= 0) continue;
    const head = `[Page ${pages.length + 1}] ${result.title?.trim() || "Untitled"} (${result.site_name?.trim() || result.url?.trim() || "unknown site"})\n`;
    const page = (head + words).slice(0, left);
    left -= page.length;
    pages.push(page);
  }
  return pages.join("\n\n");
}
