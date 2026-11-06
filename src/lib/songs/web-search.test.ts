import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { searchSongOnline } from "./web-search";
import { cutLyrics, lyricsQuery, numberPages, pageLines, pagesToOpen, type Page } from "./web-search-results";

vi.mock("server-only", () => ({}));

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}
function kimiSays(answer: unknown) {
  return json({ choices: [{ finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(answer) } }] });
}

const GOOGLE = { organic: [{ title: "Video", link: "https://www.youtube.com/watch?v=1" }, { title: "Kadosh lyrics", link: "https://lyrics.example/kadosh" }] };
const PAGE = { title: "Kadosh - Dunsi", markdown: "# Kadosh lyrics\n\nVerse 1\nHoly holy\nKadosh\n\nShare this song" };
// Numbered lines: 1 "Kadosh lyrics", 2 "Verse 1", 3 "Holy holy", 4 "Kadosh", 5 "Share this song".
const POINTED = { found: true, title: "Kadosh", author: "Dunsi", ranges: [[2, 4]] };

type Stub = { google?: () => Response; page?: () => Response; point?: () => Response; backup?: () => Response };

/** Answers each service separately, and counts the calls. */
function stubFetch(stub: Stub) {
  const calls = { google: 0, page: 0, point: 0, backup: 0 };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: { body: string }) => {
      if (url.includes("serper.dev")) {
        calls.google++;
        return (stub.google ?? (() => json(GOOGLE)))();
      }
      if (url.endsWith("/tools/fetch")) {
        calls.page++;
        return (stub.page ?? (() => json(PAGE)))();
      }
      if ((JSON.parse(init.body) as { tools?: unknown }).tools) {
        calls.backup++;
        return (stub.backup ?? (() => kimiSays({ found: true, title: "From backup", author: "", lyrics: "Backup words" })))();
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
    expect(calls).toEqual({ google: 1, page: 1, point: 1, backup: 0 });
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
    expect(steps[1]).toContain('reason "Not this song"');
    expect(steps[1]).toContain("lyrics.example 5 lines");
  });

  it("says it isn't found when Kimi's numbers lead nowhere", async () => {
    stubFetch({ point: () => kimiSays({ ...POINTED, ranges: [[50, 60]] }) });
    expect(await searchSongOnline("kadosh")).toEqual({ problem: expect.stringContaining("Couldn't find") });
  });

  it("uses the backup when Google's results can't be had", async () => {
    const calls = stubFetch({ google: () => json({ message: "no credits" }, 403) });
    expect(await searchSongOnline("kadosh")).toMatchObject({ song: { title: "From backup" } });
    expect(calls).toMatchObject({ page: 0, backup: 1 });
  });

  it("tries just what they typed when the lyrics search gives nothing to open", async () => {
    let searches = 0;
    const calls = stubFetch({ google: () => json(++searches === 1 ? { organic: [] } : GOOGLE) });
    expect(await searchSongOnline("kadosh")).toMatchObject({ song: { title: "Kadosh" } });
    expect(calls).toMatchObject({ google: 2, backup: 0 });
  });

  it("uses the backup when Google gives nothing to open, not 'couldn't find'", async () => {
    const calls = stubFetch({ google: () => json({ searchParameters: {} }) });
    expect(await searchSongOnline("kadosh")).toMatchObject({ song: { title: "From backup" } });
    expect(calls).toMatchObject({ google: 2, page: 0, backup: 1 });
  });

  it("uses the backup when no page can be read", async () => {
    const calls = stubFetch({ page: () => json({ error: { type: "security_risk" } }, 403) });
    expect(await searchSongOnline("kadosh")).toMatchObject({ song: { title: "From backup" } });
    expect(calls).toMatchObject({ point: 0, backup: 1 });
  });

  it("uses the backup when there's no Serper key", async () => {
    vi.stubEnv("SERPER_API_KEY", "");
    const calls = stubFetch({});
    expect(await searchSongOnline("kadosh")).toMatchObject({ song: { title: "From backup" } });
    expect(calls.google).toBe(0);
  });

  it("says search didn't work when both ways fail", async () => {
    stubFetch({ google: () => json({}, 500), backup: () => json({}, 500) });
    expect(await searchSongOnline("kadosh")).toEqual({ problem: expect.stringContaining("didn't work") });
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
