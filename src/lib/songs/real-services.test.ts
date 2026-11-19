import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SongIndex, type IndexedSong } from "./matcher";
import { replay, replayAlongside, type LoggedEvent } from "./replay";
import { soundsBySong } from "./sounds";

// Every real worship service, sung again: each service's detection log
// played through today's song engine with the church's own library and the
// lines it has learned, two ways. Hands off (Follow on, nobody touching
// anything): how often the engine had the team's song and slide up, and
// how many songs it put up that weren't the team's. Alongside the
// operator (their clicks played in, as the console tells the engine): how
// often the engine was already on the slide they then clicked to, and how
// often it moved somewhere they undid straight away. A change that makes
// any service worse fails here, so a fix for one church can't quietly
// break another.
//
// Needs the database (SB_URL and SB_KEY, a service key): skipped without
// them. Run: npm run test:services (behind a proxy, NODE_USE_ENV_PROXY=1).
// A change made on purpose: run it again with UPDATE=1 to approve the new
// numbers. The approved file keeps only the numbers, never the words sung.

const URL_ = process.env.SB_URL;
const KEY = process.env.SB_KEY;
const APPROVED = path.join(__dirname, "real-services.approved.json");
const base = () => URL_!.replace(/\/+$/, "").replace(/\/rest\/v1$/, "");

async function rows<T>(query: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const res = await fetch(`${base()}/rest/v1/${query}`, { headers: { apikey: KEY!, Authorization: `Bearer ${KEY}`, Range: `${from}-${from + 999}`, "Range-Unit": "items" } });
    const page = (await res.json()) as T[];
    if (!Array.isArray(page)) throw new Error(`${query}: ${JSON.stringify(page).slice(0, 200)}`);
    out.push(...page);
    if (page.length < 1000) return out;
  }
}

interface Numbers {
  checked: number;
  sameSong: number;
  sameSlide: number;
  autoShows: number;
  wrongShows: number;
  offered: number;
  teamMoves: number;
  already: number;
  undone: number;
}
/** Higher is better for these; lower for the rest. */
const BETTER_HIGH: (keyof Numbers)[] = ["sameSong", "sameSlide", "already"];
const BETTER_LOW: (keyof Numbers)[] = ["wrongShows", "undone"];

describe.skipIf(!URL_ || !KEY)("every real worship service, sung again", () => {
  it("follows every service at least as well as approved", async () => {
    const [songs, tags, sounds, orders, services, logged] = await Promise.all([
      rows<IndexedSong>("songs?select=id,title,slides&order=id"),
      rows<{ church_id: string; song_id: string; title: string | null; slides: unknown }>("church_songs?select=church_id,song_id,title,slides"),
      rows<{ church_id: string; song_id: string; slide: number; line: string }>("song_sounds?select=church_id,song_id,slide,line"),
      rows<{ church_id: string; song_id: string; slides: number[] }>("song_orders?select=church_id,song_id,slides"),
      rows<{ id: string; church_id: string }>("services?select=id,church_id&order=started_at"),
      rows<LoggedEvent & { service_id: string }>("song_detections?select=service_id,at,kind,heard,decision,song_id,slide&order=at"),
    ]);
    const byService = new Map<string, LoggedEvent[]>();
    for (const d of logged) (byService.get(d.service_id) ?? byService.set(d.service_id, []).get(d.service_id)!).push(d);

    const now: Record<string, Numbers> = {};
    for (const s of services) {
      const events = byService.get(s.id);
      // Services where songs were sung and put up.
      if (!events || !events.some((e) => e.kind === "shown") || events.filter((e) => e.kind === "heard").length < 20) continue;
      const mine = new Map(tags.filter((t) => t.church_id === s.church_id).map((t) => [t.song_id, t]));
      const learned = soundsBySong(sounds.filter((x) => x.church_id === s.church_id));
      // Every song as this church sees it: its own version where it has one, with the lines learned here.
      const all: IndexedSong[] = songs.map((x) => {
        const t = mine.get(x.id);
        const song = { id: x.id, title: t?.title ?? x.title, slides: (t?.slides as IndexedSong["slides"] | null) ?? x.slides };
        return learned.has(x.id) ? { ...song, heard: learned.get(x.id) } : song;
      });
      const ownSongs = all.filter((x) => mine.has(x.id));
      const library = new SongIndex(all);
      const own = ownSongs.length ? new SongIndex(ownSongs) : null;
      const order = new Map(orders.filter((o) => o.church_id === s.church_id).map((o) => [o.song_id, o.slides]));
      const r = replay(library, events, undefined, own, order);
      const a = replayAlongside(library, events, undefined, own, order);
      now[s.id] = { checked: r.checked, sameSong: r.sameSong, sameSlide: r.sameSlide, autoShows: r.autoShows, wrongShows: r.wrongShows, offered: r.offered, teamMoves: a.teamMoves, already: a.already, undone: a.undone };
    }

    if (process.env.UPDATE === "1" || !fs.existsSync(APPROVED)) {
      fs.writeFileSync(APPROVED, `${JSON.stringify(Object.fromEntries(Object.entries(now).sort(([x], [y]) => x.localeCompare(y))), null, 1)}\n`);
      return;
    }
    const approved = JSON.parse(fs.readFileSync(APPROVED, "utf8")) as Record<string, Numbers>;
    const worse: string[] = [];
    // Services sung since the last approval aren't compared: approve them with UPDATE=1.
    for (const [id, was] of Object.entries(approved)) {
      const is = now[id];
      if (!is) continue;
      for (const k of BETTER_HIGH) if (is[k] < was[k]) worse.push(`${id.slice(0, 8)} ${k}: ${was[k]} → ${is[k]}`);
      for (const k of BETTER_LOW) if (is[k] > was[k]) worse.push(`${id.slice(0, 8)} ${k}: ${was[k]} → ${is[k]}`);
    }
    if (process.env.CHANGES) fs.writeFileSync(process.env.CHANGES, worse.join("\n"));
    expect(worse, `${worse.length} numbers got worse. If that's meant (better elsewhere), approve with UPDATE=1.`).toEqual([]);
  }, 900_000);
});
