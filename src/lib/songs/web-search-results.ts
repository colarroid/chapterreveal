import { z } from "zod";

// The pure parts of looking a song up online: which search results are worth
// opening, numbering their lines for Kimi to point at, and copying out the lines
// it points at. The lyrics are copied from the page, so no word is Kimi's own.

const SearchHit = z.object({ title: z.string().nullish(), link: z.string().nullish() });

export const GoogleResults = z.object({ organic: z.array(SearchHit).nullish() });

/** Kimi's own search (POST /v1/tools/search). */
export const KimiResults = z.object({ search_results: z.array(z.object({ title: z.string().nullish(), url: z.string().nullish() })).nullish() });

export type SearchHit = z.infer<typeof SearchHit>;

export type Page = { title: string; site: string; lines: string[] };

/** The query sent to the search service. */
export function lyricsQuery(query: string): string {
  return /\blyrics\b/i.test(query) ? query : `${query} lyrics`;
}

// Video, audio and social pages rarely have the words as text.
const NO_LYRICS = ["youtube.com", "youtu.be", "facebook.com", "instagram.com", "tiktok.com", "spotify.com", "music.apple.com", "soundcloud.com", "pinterest.com", "x.com", "twitter.com"];

function hostOf(link: string): string | null {
  try {
    const url = new URL(link);
    return /^https?:$/.test(url.protocol) ? url.hostname.replace(/^www\./, "").toLowerCase() : null;
  } catch {
    return null;
  }
}

/** A page's site, to name it to Kimi and in the logs. */
export function hostnameOf(link: string): string {
  return hostOf(link) ?? "unknown site";
}

const saysLyrics = (hit: SearchHit) => /lyric/i.test(`${hit.title ?? ""} ${hit.link ?? ""}`);

/** The addresses to open: pages that say they have lyrics first, otherwise in Google's order. */
export function pagesToOpen(hits: SearchHit[], most: number): string[] {
  const links: string[] = [];
  for (const hit of [...hits.filter(saysLyrics), ...hits.filter((hit) => !saysLyrics(hit))]) {
    const host = hit.link ? hostOf(hit.link) : null;
    if (!hit.link || !host || NO_LYRICS.some((site) => host === site || host.endsWith(`.${site}`))) continue;
    links.push(hit.link);
    if (links.length === most) break;
  }
  return links;
}

/** A page's Markdown as plain lines. Blank lines stay, because they separate the song's parts. */
export function pageLines(markdown: string): string[] {
  const lines = markdown
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) =>
      line
        .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
        .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+)/, "")
        .replace(/\*\*|__/g, "")
        .replace(/^\*(.+)\*$/, "$1")
        .replace(/\\$/, "")
        .trim(),
    );
  // At most one blank line in a row.
  return lines.filter((line, i) => line || (i > 0 && lines[i - 1]));
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "\u2019", lsquo: "\u2018", rdquo: "\u201d", ldquo: "\u201c", ndash: "\u2013", mdash: "\u2014", hellip: "\u2026" };

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] !== "#") return ENTITIES[code.toLowerCase()] ?? whole;
    const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : whole;
  });
}

/** A page's title and its text as lines. Line breaks stay, because a song's lines and parts depend on them. */
export function htmlToPage(html: string): { title: string; text: string } {
  const title = decodeEntities(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim();
  const text = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(head|script|style|noscript|svg|iframe|nav|form|select|template)\b[\s\S]*?<\/\1\s*>/gi, " ")
    // In HTML a line break in the source is only a space.
    .replace(/\s+/g, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|h[1-6]|ul|ol|table|blockquote|section|article)\s*>/gi, "\n\n")
    .replace(/<\/(div|li|tr|header|footer|aside)\s*>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  return { title, text: decodeEntities(text) };
}

/** Whether a page's address may be opened from the server: the open web only, not anything on a private network. */
export function isOpenWeb(link: string): boolean {
  const host = hostOf(link);
  if (!host || !host.includes(".")) return false;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host.startsWith("[")) return false;
  return !/\.(local|internal|localhost|lan|home|corp)$/.test(host);
}

/** How much of each page Kimi reads, and of each line: a long paragraph isn't lyrics anyway. */
const PAGE_CHARS = 10_000;
const LINE_CHARS = 200;

export type NumberedLine = { page: number; at: number };

/** The pages with every line that has words numbered, across all pages, and where each number leads. */
export function numberPages(pages: Page[]): { text: string; numbered: Map<number, NumberedLine> } {
  const numbered = new Map<number, NumberedLine>();
  const parts: string[] = [];
  let n = 0;
  pages.forEach((page, p) => {
    parts.push(`[Page ${p + 1}] ${page.title} (${page.site})`);
    let left = PAGE_CHARS;
    for (let at = 0; at < page.lines.length && left > 0; at++) {
      const line = page.lines[at];
      if (!line) continue;
      numbered.set(++n, { page: p, at });
      const shown = line.length > LINE_CHARS ? `${line.slice(0, LINE_CHARS)}…` : line;
      parts.push(`${n}: ${shown}`);
      left -= shown.length;
    }
    parts.push("");
  });
  return { text: parts.join("\n").trim(), numbered };
}

/**
 * Some pages come through with a blank line after every line. Those blanks
 * aren't the song's parts, and left in they'd make a slide of every line.
 */
function withoutFalseBreaks(lines: string[]): string[] {
  const blocks = lines.join("\n").split(/\n\s*\n/);
  const single = blocks.filter((block) => !block.includes("\n")).length;
  return blocks.length >= 6 && single / blocks.length >= 0.7 ? lines.filter(Boolean) : lines;
}

/** The lines Kimi pointed at, copied from one page. Empty when the numbers lead nowhere. */
export function cutLyrics(pages: Page[], numbered: Map<number, NumberedLine>, ranges: [number, number][]): string {
  const valid = ranges
    .filter(([start, end]) => end >= start && numbered.has(start) && numbered.has(end))
    .sort((a, b) => a[0] - b[0]);
  if (!valid.length) return "";
  const page = numbered.get(valid[0][0])!.page;
  const stretches: string[] = [];
  for (const [start, end] of valid) {
    const from = numbered.get(start)!;
    const to = numbered.get(end)!;
    if (from.page !== page || to.page !== page) continue;
    stretches.push(withoutFalseBreaks(pages[page].lines.slice(from.at, to.at + 1)).join("\n"));
  }
  return stretches.join("\n\n").trim();
}

// ---- Who sings it ------------------------------------------------------------
// "No turning back" alone finds nothing to read, but Google's own results name
// the song's artiste in their titles ("Gaise Baba - No Turning Back [I Have
// Decided]"). The artiste most of the matching titles give is searched again
// with the title, as a person would.

const folded = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

/** A result title without what sites add: "| Site", "(Lyrics)", "[Official Video]", "Lyrics". */
function bareTitle(title: string): string {
  return title
    .replace(/\s[|·•]\s.*$/, "")
    .replace(/[([][^)\]]*(?:lyric|video|audio|official|live|visuali[sz]er|mp3|download)[^)\]]*[)\]]/gi, "")
    .replace(/\b(?:official\s+)?(?:lyrics?|lyric video|music video|video|audio|mp3|download)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Whether a piece of a title is the song asked for: most of its words are there. */
function isTheSong(piece: string, query: string): boolean {
  const asked = folded(query).split(" ").filter((w) => w.length > 1);
  if (!asked.length) return false;
  const have = new Set(folded(piece).split(" "));
  return asked.filter((w) => have.has(w)).length / asked.length >= 0.75;
}

/** A name, not a phrase: a few words, no digits, not a site's own words. */
function looksLikeName(s: string): boolean {
  const words = s.split(/\s+/);
  return words.length >= 1 && words.length <= 5 && s.length <= 40 && !/\d/.test(s) && !/\b(?:lyrics?|chords|song|songs|hymn|meaning|download|free)\b/i.test(s);
}

/**
 * The artiste Google's results name for the song typed, or null. Titles read
 * "Artiste - Song", "Song - Artiste" or "Song by Artiste"; the name given most
 * often wins. Null when what was typed already includes it.
 */
export function artistFromHits(query: string, hits: SearchHit[]): string | null {
  const counts = new Map<string, { name: string; n: number }>();
  for (const hit of hits) {
    const title = bareTitle(hit.title ?? "");
    let name: string | null = null;
    const by = title.match(/^(.*?)\s+by\s+(.+)$/i);
    if (by && isTheSong(by[1], query)) name = by[2];
    else {
      const parts = title.split(/\s+[-–—:]\s+/);
      if (parts.length >= 2) {
        if (isTheSong(parts.slice(1).join(" "), query) && !isTheSong(parts[0], query)) name = parts[0];
        else if (isTheSong(parts[0], query) && !isTheSong(parts.slice(1).join(" "), query)) name = parts[parts.length - 1];
      }
    }
    name = name?.replace(/\s*(?:ft\.?|feat\.?|featuring)\s.*$/i, "").trim() ?? null;
    if (!name || !looksLikeName(name)) continue;
    const key = folded(name);
    const seen = counts.get(key);
    counts.set(key, { name: seen?.name ?? name, n: (seen?.n ?? 0) + 1 });
  }
  const best = [...counts.values()].sort((a, b) => b.n - a.n)[0];
  if (!best) return null;
  // Typed already ("No turning back gaise"): nothing new to add.
  const typed = new Set(folded(query).split(" "));
  if (folded(best.name).split(" ").some((w) => w.length > 2 && typed.has(w))) return null;
  return best.name;
}

/**
 * The pages read, without waiting for the slowest: as soon as `enough` are
 * in, or `graceMs` after the first one, or when all have answered. Waiting
 * for every page held a search up to the slowest site (up to 16 s: tried
 * directly, then through Kimi's fetch), though one good page is all it needs.
 * In the tasks' order (Google's: the first results are the likeliest).
 */
export function enoughPages<T>(tasks: Promise<T | null>[], enough: number, graceMs: number): Promise<T[]> {
  return new Promise((resolve) => {
    const got: { i: number; page: T }[] = [];
    let left = tasks.length;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      resolve([...got].sort((a, b) => a.i - b.i).map((g) => g.page));
    };
    if (!left) return finish();
    tasks.forEach((task, i) => {
      task
        .catch(() => null)
        .then((page) => {
          if (done) return;
          left--;
          if (page !== null) {
            got.push({ i, page });
            if (got.length >= enough) return finish();
            timer ??= setTimeout(finish, graceMs);
          }
          if (!left) finish();
        });
    });
  });
}

// ---- Without Kimi --------------------------------------------------------------
// When Kimi can't say which lines are the song (it was down for a whole evening
// of services, 2026-12-31), a lyrics page's own shape does: parts labelled Verse
// and Chorus, or else its one long run of short lines. Only from a page whose
// title is the song asked for, and the operator reads the words before saving.

const PART_LABEL = /^[[(]?\s*(?:(?:verse|stanza|chorus|refrain|bridge|pre-?\s?chorus|hook|tag|outro|intro|vamp|interlude|call|response|lead|choir|all)\b\s*(?:\d+|[ivx]+)?\s*(?:[x×]\s*\d+|\d+\s*[x×]|[[(][^)\]]*[)\]])?)\s*[\])]?\s*[:.-]?\s*$/i;
/** A line that's the site's, not the song's: it ends the song. */
const SITE_LINE = /https?:|www\.|@|©|\bcopyright\b|all rights reserved|\b(?:lyrics?|comments?|download|share|submit|subscribe|sign ?up|log ?in|click|cookies?|privacy|related|advertisement|newsletter|follow us|read more|you (?:may|might) also like|embed|songwriters?|written by|composed by|produced by|album|released?|video|mp3|tags?|categor(?:y|ies)|previous|next (?:post|article|song)|posted|leave a reply|search|menu|home)\b\s*(?:[:|]|$)/i;
const MOST_LINE_CHARS = 90;
const MOST_LINE_WORDS = 14;
/** Fewer lines than this aren't a song (a menu, a quote). */
const FEWEST_SONG_LINES = 8;
/** A menu's entries are a word or two; a song's lines are longer, on average. */
const FEWEST_WORDS_A_LINE = 3;
/** Blank lines in a row are one (pageLines), so a part ends where its words do. */
const songLine = (line: string) => line.length <= MOST_LINE_CHARS && line.split(/\s+/).length <= MOST_LINE_WORDS && !SITE_LINE.test(line);

export function lyricsByShape(pages: Page[], query: string): { title: string; site: string; lyrics: string } | null {
  for (const page of pages) {
    if (!isTheSong(page.title, query.replace(/\blyrics\b/gi, " "))) continue;
    // Every run of lines that could be sung, a blank or a part's label not ending it.
    const runs: string[][] = [[]];
    for (const line of page.lines) {
      if (!line || PART_LABEL.test(line) || songLine(line)) runs[runs.length - 1].push(line);
      else runs.push([]);
    }
    const sung = (run: string[]) => run.filter((l) => l && !PART_LABEL.test(l));
    const good = runs.flatMap((run) => {
      // From its first label, when it has labels: what's above is the page's heading.
      const first = run.findIndex((l) => PART_LABEL.test(l));
      const from = first >= 0 ? run.slice(first) : run;
      const words = sung(from);
      if (words.length < FEWEST_SONG_LINES || words.join(" ").split(/\s+/).length / words.length < FEWEST_WORDS_A_LINE) return [];
      return [{ lines: from, score: words.length + (first >= 0 ? 1000 : 0) }];
    });
    const best = good.sort((a, b) => b.score - a.score)[0];
    if (!best) continue;
    const title = bareTitle(page.title).split(/\s+[-–—:|]\s+/).find((piece) => isTheSong(piece, query)) ?? bareTitle(page.title);
    return { title, site: page.site, lyrics: withoutFalseBreaks(best.lines).join("\n").trim() };
  }
  return null;
}
