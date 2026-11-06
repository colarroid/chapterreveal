import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { searchSongOnline } from "./web-search";
import { lyricsQuery, songMaterial } from "./web-search-results";

vi.mock("server-only", () => ({}));

const SONG = { found: true, complete: true, title: "Kadosh", author: "Dunsi", lyrics: "Verse 1\nHoly" };

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}
function kimiSays(answer: unknown) {
  return json({ choices: [{ finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(answer) } }] });
}
const RESULTS = { search_results: [{ title: "Kadosh lyrics", site_name: "Lyrics", chunks: [{ text: "Holy" }] }] };

/** Answers the search service and Kimi separately, and counts each call. */
function stubFetch(search: () => Response, kimi: (body: { tools?: unknown }) => Response) {
  const calls = { search: 0, read: 0, builtIn: 0 };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: { body: string }) => {
      if (url.endsWith("/tools/search_pro")) {
        calls.search++;
        return search();
      }
      const body = JSON.parse(init.body) as { tools?: unknown };
      if (body.tools) calls.builtIn++;
      else calls.read++;
      return kimi(body);
    }),
  );
  return calls;
}

describe("searchSongOnline", () => {
  beforeEach(() => {
    vi.stubEnv("MOONSHOT_API_KEY", "test");
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("takes the whole song from one search and one read", async () => {
    const calls = stubFetch(() => json(RESULTS), () => kimiSays(SONG));
    expect(await searchSongOnline("kadosh by dunsi")).toEqual({ song: { title: "Kadosh", author: "Dunsi", lyrics: "Verse 1\nHoly" } });
    expect(calls).toEqual({ search: 1, read: 1, builtIn: 0 });
  });

  it("doesn't accept part of a song: Kimi searches for itself", async () => {
    const calls = stubFetch(() => json(RESULTS), (body) => kimiSays(body.tools ? { ...SONG, lyrics: "Whole song" } : { ...SONG, complete: false, lyrics: "Part" }));
    expect(await searchSongOnline("kadosh")).toMatchObject({ song: { lyrics: "Whole song" } });
    expect(calls.builtIn).toBe(1);
  });

  it("goes on to Kimi's own search when the search service fails", async () => {
    const calls = stubFetch(() => json({ error: "no" }, 500), () => kimiSays(SONG));
    expect(await searchSongOnline("kadosh")).toMatchObject({ song: { title: "Kadosh" } });
    expect(calls).toEqual({ search: 1, read: 0, builtIn: 1 });
  });

  it("goes on to Kimi's own search when there are no results", async () => {
    const calls = stubFetch(() => json({ search_results: [] }), () => kimiSays(SONG));
    expect(await searchSongOnline("kadosh")).toMatchObject({ song: { title: "Kadosh" } });
    expect(calls).toEqual({ search: 1, read: 0, builtIn: 1 });
  });

  it("says it couldn't find the song when the quick way missed and the built-in search has gone", async () => {
    stubFetch(() => json(RESULTS), (body) => (body.tools ? json({ error: "gone" }, 410) : kimiSays({ found: false })));
    expect(await searchSongOnline("kadosh")).toEqual({ problem: expect.stringContaining("Couldn't find") });
  });

  it("says search didn't work when both ways fail", async () => {
    stubFetch(() => json({ error: "no" }, 500), () => json({ error: "no" }, 500));
    expect(await searchSongOnline("kadosh")).toEqual({ problem: expect.stringContaining("didn't work") });
  });
});

describe("lyricsQuery", () => {
  it("asks for lyrics once", () => {
    expect(lyricsQuery("kadosh by dunsi")).toBe("kadosh by dunsi lyrics");
    expect(lyricsQuery("Kadosh Lyrics")).toBe("Kadosh Lyrics");
  });
});

describe("songMaterial", () => {
  it("names each page and joins its passages", () => {
    const text = songMaterial([{ title: "Kadosh", site_name: "Lyrics", chunks: [{ text: "Line one" }, { text: "Line two" }] }]);
    expect(text).toBe("[Page 1] Kadosh (Lyrics)\nLine one\n\nLine two");
  });

  it("uses the snippet when a page has no passages, and skips pages with no words", () => {
    const text = songMaterial([{ title: "Empty", chunks: [] }, { title: "Short", url: "https://a.example", snippet: "Words", chunks: null }]);
    expect(text).toBe("[Page 1] Short (https://a.example)\nWords");
  });

  it("cuts long results to size", () => {
    const page = { title: "Long", chunks: [{ text: "x".repeat(20_000) }] };
    expect(songMaterial([page, page]).length).toBeLessThanOrEqual(16_002);
  });
});
