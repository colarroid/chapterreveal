import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { searchSongOnline } from "./web-search";
import { artistFromHits, cutLyrics, enoughPages, htmlToPage, isOpenWeb, lyricsByShape, lyricsQuery, numberPages, pageLines, pagesToOpen, type Page } from "./web-search-results";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/ops/kimi-health", () => ({ noteKimiFailure: vi.fn() }));

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}
function kimiSays(answer: unknown) {
  return json({ choices: [{ finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(answer) } }] });
}

const GOOGLE = { organic: [{ title: "Video", link: "https://www.youtube.com/watch?v=1" }, { title: "Kadosh lyrics", link: "https://lyrics.example/kadosh" }] };
const KIMI_FOUND = { search_results: [{ title: "Video", url: "https://www.youtube.com/watch?v=1" }, { title: "Kadosh lyrics", url: "https://other.example/kadosh" }] };
const PAGE = { title: "Kadosh - Dunsi", markdown: "# Kadosh lyrics\n\nVerse 1\nHoly holy\nKadosh\n\nShare this song" };
// A hymn in the public domain (1873).
const HYMN_WORDS = ["Verse 1", "Blessed assurance, Jesus is mine", "O what a foretaste of glory divine", "Heir of salvation, purchase of God", "Born of His Spirit, washed in His blood", "", "Chorus", "This is my story, this is my song", "Praising my Saviour all the day long", "This is my story, this is my song", "Praising my Saviour all the day long"].join("\n");
const HYMN = { title: "Blessed Assurance Lyrics | Hymns", markdown: `# Blessed Assurance\n\nHome\n\n${HYMN_WORDS}\n\nRelated: more hymns\n\nComments` };
// Numbered lines: 1 "Kadosh lyrics", 2 "Verse 1", 3 "Holy holy", 4 "Kadosh", 5 "Share this song".
const POINTED = { found: true, title: "Kadosh", author: "Dunsi", ranges: [[2, 4]] };

type Stub = { google?: () => Response; direct?: () => Response; page?: () => Response; point?: () => Response; backup?: () => Response };

const refused = () => new Response("no", { status: 403, headers: { "content-type": "text/html" } });

/** Answers each service separately, and counts the calls. */
function stubFetch(stub: Stub) {
  const calls = { google: 0, direct: 0, page: 0, point: 0, backup: 0 };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("serper.dev")) {
        calls.google++;
        return (stub.google ?? (() => json(GOOGLE)))();
      }
      if (!url.includes("moonshot")) {
        calls.direct++;
        return (stub.direct ?? refused)();
      }
      if (url.endsWith("/tools/fetch")) {
        calls.page++;
        return (stub.page ?? (() => json(PAGE)))();
      }
      if (url.endsWith("/tools/search")) {
        calls.backup++;
        return (stub.backup ?? (() => json(KIMI_FOUND)))();
      }
      calls.point++;
      return (stub.point ?? (() => kimiSays(POINTED)))();
    }),
  );
  return calls;
}

describe("searchSongOnline", () => {
  beforeEach(() => {
    vi.stubEnv("MOONSHOT_API_KEY", "test");
    vi.stubEnv("SERPER_API_KEY", "test");
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("copies the lines Kimi points at from the page, skipping video sites", async () => {
    const calls = stubFetch({});
    expect(await searchSongOnline("kadosh by dunsi")).toEqual({ song: { title: "Kadosh", author: "Dunsi", lyrics: "Verse 1\nHoly holy\nKadosh" } });
    expect(calls).toEqual({ google: 1, direct: 1, page: 1, point: 1, backup: 0 });
  });

  it("opens a page directly when it can, without Kimi's fetch", async () => {
    const html = `<html><head><title>Kadosh</title></head><body>${"<p>Site text</p>".repeat(8)}<p>Verse 1<br>Holy holy</p></body></html>`;
    const calls = stubFetch({ direct: () => new Response(html, { status: 200, headers: { "content-type": "text/html" } }), point: () => kimiSays({ ...POINTED, ranges: [[9, 10]] }) });
    expect(await searchSongOnline("kadosh")).toMatchObject({ song: { lyrics: "Verse 1\nHoly holy" } });
    expect(calls).toMatchObject({ direct: 1, page: 0 });
  });

  it("uses Kimi's fetch when the page opened directly is too short to be the song", async () => {
    const calls = stubFetch({ direct: () => new Response("<p>Please wait</p>", { status: 200, headers: { "content-type": "text/html" } }) });
    expect(await searchSongOnline("kadosh")).toMatchObject({ song: { lyrics: "Verse 1\nHoly holy\nKadosh" } });
    expect(calls.page).toBe(1);
  });

  it("doesn't follow a redirect off the open web", async () => {
    const calls = stubFetch({ direct: () => new Response(null, { status: 302, headers: { location: "http://169.254.169.254/latest" } }) });
    await searchSongOnline("kadosh");
    expect(calls.direct).toBe(1);
    expect(calls.page).toBe(1);
  });

  it("says it isn't found when Kimi reads the pages and it isn't there, without the slow backup", async () => {
    const calls = stubFetch({ point: () => kimiSays({ found: false }) });
    expect(await searchSongOnline("kadosh")).toEqual({ problem: expect.stringContaining("Couldn't find") });
    expect(calls.backup).toBe(0);
  });

  it("records each step and Kimi's reason for whoever asked to read them", async () => {
    stubFetch({ point: () => kimiSays({ found: false, reason: "Not this song" }) });
    const steps: string[] = [];
    await searchSongOnline("kadosh", steps);
    expect(steps[0]).toContain("Opening: lyrics.example");
    expect(steps.at(-1)).toContain('reason "Not this song"');
    expect(steps.at(-1)).toContain("lyrics.example 5 lines");
  });

  it("says it isn't found when Kimi's numbers lead nowhere", async () => {
    stubFetch({ point: () => kimiSays({ ...POINTED, ranges: [[50, 60]] }) });
    expect(await searchSongOnline("kadosh")).toEqual({ problem: expect.stringContaining("Couldn't find") });
  });

  it("uses the backup when Google's results can't be had", async () => {
    const calls = stubFetch({ google: () => json({ message: "no credits" }, 403) });
    expect(await searchSongOnline("kadosh")).toMatchObject({ song: { title: "Kadosh", lyrics: "Verse 1\nHoly holy\nKadosh" } });
    expect(calls).toMatchObject({ page: 1, backup: 1 });
  });

  it("tries just what they typed when the lyrics search gives nothing to open", async () => {
    let searches = 0;
    const calls = stubFetch({ google: () => json(++searches === 1 ? { organic: [] } : GOOGLE) });
    expect(await searchSongOnline("kadosh")).toMatchObject({ song: { title: "Kadosh" } });
    expect(calls).toMatchObject({ google: 2, backup: 0 });
  });

  it("uses the backup when Google gives nothing to open, not 'couldn't find'", async () => {
    const calls = stubFetch({ google: () => json({ searchParameters: {} }) });
    expect(await searchSongOnline("kadosh")).toMatchObject({ song: { title: "Kadosh", lyrics: "Verse 1\nHoly holy\nKadosh" } });
    expect(calls).toMatchObject({ google: 2, page: 1, backup: 1 });
  });

  it("uses the backup when no page can be read", async () => {
    let opened = 0;
    const calls = stubFetch({ page: () => (++opened === 1 ? json({ error: { type: "security_risk" } }, 403) : json(PAGE)) });
    expect(await searchSongOnline("kadosh")).toMatchObject({ song: { title: "Kadosh", lyrics: "Verse 1\nHoly holy\nKadosh" } });
    expect(calls).toMatchObject({ page: 2, point: 1, backup: 1 });
  });

  it("uses the backup when there's no Serper key", async () => {
    vi.stubEnv("SERPER_API_KEY", "");
    const calls = stubFetch({});
    expect(await searchSongOnline("kadosh")).toMatchObject({ song: { title: "Kadosh", lyrics: "Verse 1\nHoly holy\nKadosh" } });
    expect(calls.google).toBe(0);
  });

  it("finds the song by the page's shape when Kimi can't point at it", async () => {
    const calls = stubFetch({ page: () => json(HYMN), point: () => json({ error: { message: "Not found the model" } }, 404) });
    expect(await searchSongOnline("blessed assurance")).toEqual({ song: { title: "Blessed Assurance", author: "", lyrics: HYMN_WORDS } });
    expect(calls).toMatchObject({ point: 1, backup: 0 });
  });

  it("says search didn't work when both ways fail", async () => {
    stubFetch({ google: () => json({}, 500), backup: () => json({}, 500) });
    expect(await searchSongOnline("kadosh")).toEqual({ problem: expect.stringContaining("didn't work") });
  });
});

describe("lyricsByShape", () => {
  const page = (title: string, markdown: string): Page => ({ title, site: "x.example", lines: pageLines(markdown) });

  it("starts at the first part's label and stops at the site's own words", () => {
    expect(lyricsByShape([page(HYMN.title, HYMN.markdown)], "blessed assurance")?.lyrics).toBe(HYMN_WORDS);
  });

  it("without labels, takes the long run of short lines, not the menu", () => {
    const words = HYMN_WORDS.split("\n").filter((l) => !/^(?:Verse|Chorus)/.test(l)).join("\n").trim();
    const menu = ["Hymns", "Artists", "Top", "New", "Gospel", "Praise", "Worship", "About", "Contact"].join("\n");
    expect(lyricsByShape([page("Blessed Assurance - Hymns", `${menu}\n\nRead about the writer of this hymn, who wrote several thousand others in a long life of writing them.\n\n${words}\n\nShare: everywhere`)], "blessed assurance lyrics")?.lyrics).toBe(words);
  });

  it("leaves a page about another song, and one without the words", () => {
    expect(lyricsByShape([page("Amazing Grace", HYMN.markdown)], "blessed assurance")).toBeNull();
    expect(lyricsByShape([page("Blessed Assurance: the story", "It was written in 1873 by a writer who could not see, to a tune her friend had just played to her.\n\nRead more")], "blessed assurance")).toBeNull();
  });
});

describe("lyricsQuery", () => {
  it("asks for lyrics once", () => {
    expect(lyricsQuery("kadosh by dunsi")).toBe("kadosh by dunsi lyrics");
    expect(lyricsQuery("Kadosh Lyrics")).toBe("Kadosh Lyrics");
  });
});

describe("pagesToOpen", () => {
  it("leaves out video and social sites and stops at the most asked for", () => {
    const hits = ["https://m.youtube.com/a", "https://www.tiktok.com/b", "https://a.example/1", "not a link", "ftp://a.example/2", "https://b.example/3", "https://c.example/4"].map((link) => ({ link }));
    expect(pagesToOpen(hits, 2)).toEqual(["https://a.example/1", "https://b.example/3"]);
  });

  it("opens pages that say they have lyrics first", () => {
    const hits = [{ title: "News", link: "https://news.example/a" }, { title: "Song Lyrics", link: "https://b.example/song" }, { title: "Song", link: "https://lyricsite.example/c" }];
    expect(pagesToOpen(hits, 2)).toEqual(["https://b.example/song", "https://lyricsite.example/c"]);
  });

  it("doesn't mistake a site that only ends the same way", () => {
    expect(pagesToOpen([{ link: "https://netflix.com/a" }, { link: "https://mysoundcloud.com/b" }], 5)).toHaveLength(2);
  });
});

describe("htmlToPage", () => {
  it("keeps the song's lines and parts, and drops what isn't text", () => {
    const html = `<head><title>Song &amp; Co</title><style>p{}</style></head><nav>Menu</nav><script>var a = 1</script><!-- note -->
      <p>Line   one<br />Line&#8217;s two<br>
      Line three</p><p>Chorus</p><div>End</div>`;
    const { title, text } = htmlToPage(html);
    expect(title).toBe("Song & Co");
    expect(pageLines(text).filter(Boolean)).toEqual(["Line one", "Line\u2019s two", "Line three", "Chorus", "End"]);
    expect(pageLines(text)).toContain("");
  });
});

describe("isOpenWeb", () => {
  it("allows ordinary sites and nothing on a private network", () => {
    expect(isOpenWeb("https://africangospellyrics.com/a")).toBe(true);
    for (const link of ["http://169.254.169.254/x", "http://127.0.0.1/", "http://localhost/", "http://[::1]/", "http://db.internal/", "ftp://a.example/", "not a link"]) expect(isOpenWeb(link)).toBe(false);
  });
});

describe("pageLines", () => {
  it("takes out Markdown but keeps part labels and blank lines", () => {
    const markdown = "## Lyrics\n![image1](https://a.example/p.png)\n\n\n[Chorus]\n**Holy** [is the Lamb](https://a.example)\\\n- Worthy\n*Sing*";
    expect(pageLines(markdown)).toEqual(["Lyrics", "", "[Chorus]", "Holy is the Lamb", "Worthy", "Sing"]);
  });
});

const page = (lines: string[]): Page => ({ title: "T", site: "s.example", lines });

describe("numberPages", () => {
  it("numbers lines with words across pages", () => {
    const { text, numbered } = numberPages([page(["a", "", "b"]), page(["c"])]);
    expect(text).toBe("[Page 1] T (s.example)\n1: a\n2: b\n\n[Page 2] T (s.example)\n3: c");
    expect(numbered.get(2)).toEqual({ page: 0, at: 2 });
    expect(numbered.get(3)).toEqual({ page: 1, at: 0 });
  });

  it("shortens long lines for reading only, and stops at the size limit", () => {
    const long = "x".repeat(300);
    const { text, numbered } = numberPages([page(Array(100).fill(long))]);
    expect(text).toContain(`1: ${"x".repeat(200)}…`);
    expect(numbered.size).toBeLessThan(100);
    expect(cutLyrics([page(Array(100).fill(long))], numbered, [[1, 1]])).toBe(long);
  });
});

describe("cutLyrics", () => {
  const pages = [page(["Title", "", "Verse 1", "Line one", "", "Advert", "", "Chorus", "Line two", "Credits"]), page(["Elsewhere"])];
  const { numbered } = numberPages(pages);

  it("copies the lines with the song's parts", () => {
    expect(cutLyrics(pages, numbered, [[2, 3]])).toBe("Verse 1\nLine one");
    expect(cutLyrics(pages, numbered, [[2, 6]])).toBe("Verse 1\nLine one\n\nAdvert\n\nChorus\nLine two");
  });

  it("joins ranges around what isn't lyrics, in page order", () => {
    expect(cutLyrics(pages, numbered, [[5, 6], [2, 3]])).toBe("Verse 1\nLine one\n\nChorus\nLine two");
  });

  it("keeps to one page and ignores numbers that lead nowhere", () => {
    expect(cutLyrics(pages, numbered, [[2, 3], [8, 8], [40, 41], [5, 4]])).toBe("Verse 1\nLine one");
    expect(cutLyrics(pages, numbered, [[40, 41]])).toBe("");
  });

  it("drops the blank after every line that some pages come with", () => {
    const spaced = [page(["a", "", "b", "", "c", "", "d", "", "e", "", "f"])];
    const { numbered: lines } = numberPages(spaced);
    expect(cutLyrics(spaced, lines, [[1, 6]])).toBe("a\nb\nc\nd\ne\nf");
  });
});

// "No turning back" alone found nothing (2026-11-10); Google's titles name the artiste.
describe("artistFromHits", () => {
  const hits = (...titles: string[]) => titles.map((title) => ({ title, link: "https://example.com" }));

  it("finds the artiste the results name most", () => {
    expect(
      artistFromHits(
        "No turning back",
        hits("Gaise Baba - No Turning Back [I Have Decided] (Official Video)", "No Turning Back by Gaise Baba | Gospel songs", "No Turning Back - Gaise Baba Lyrics", "Some Choir - Turning Point"),
      ),
    ).toBe("Gaise Baba");
  });

  it("reads 'Song - Artiste' and drops a featured singer", () => {
    expect(artistFromHits("Way maker", hits("Way Maker - Sinach ft. Someone (Lyrics)", "Way Maker – Sinach"))).toBe("Sinach");
  });

  it("gives nothing when the artiste was typed already, or no title names one", () => {
    expect(artistFromHits("No turning back gaise", hits("Gaise Baba - No Turning Back"))).toBeNull();
    expect(artistFromHits("No turning back", hits("No Turning Back Lyrics", "Lyrics to No Turning Back"))).toBeNull();
  });
});


describe("pages read without waiting for the slowest", () => {
  const after = <T,>(ms: number, v: T) => new Promise<T>((r) => setTimeout(() => r(v), ms));

  it("goes on once two are in, in Google's order", async () => {
    const began = Date.now();
    const got = await enoughPages([after(40, "b"), after(10_000, "slow"), after(20, "a")], 2, 1_500);
    expect(got).toEqual(["b", "a"]);
    expect(Date.now() - began).toBeLessThan(1_000);
  });

  it("with only one, waits a little for another, then goes on", async () => {
    const began = Date.now();
    const got = await enoughPages([after(10, "a"), after(10_000, "slow"), after(5, null)], 2, 100);
    expect(got).toEqual(["a"]);
    expect(Date.now() - began).toBeLessThan(1_000);
  });

  it("none readable: all answered, nothing", async () => {
    expect(await enoughPages([after(5, null), Promise.reject(new Error("x"))], 2, 100)).toEqual([]);
  });
});
