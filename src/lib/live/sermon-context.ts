// What the sermon is doing as it's preached: an outline kept up to date line by
// line, from what the console already hears (finished lines, the points the
// tracker finds, the scriptures named, read, quoted or put in other words).
// It doesn't decide what goes on the screen by itself; it gives the console
// and the summary the connection between things: which point is being
// preached, which scriptures go with it and why, when the preacher is telling
// a story, recapping, returning to an earlier point, or closing.
//
// Built from 30 sermons replayed and labelled by hand (2026-11-29): preachers
// open a point, then explain it, read and quote scripture for it, tell a
// story, recap, and move on. A scripture named a few seconds after a point is
// that point's text; one named in a story is part of the story; one already
// preached under an earlier point is a return to it.
//
// Plain data in, plain data out (no browser, no network), so it runs the same
// in the console, in tests, and over a recorded service.

/** What the preacher is doing now. */
export type Activity = "introduction" | "teaching" | "reading" | "illustration" | "recap" | "prayer" | "conclusion";

/** How a scripture came into the sermon. */
export type ScriptureHow = "named" | "read" | "quoted" | "paraphrased";

/**
 * What a scripture is doing in the sermon:
 * - introduces: the text of a point, named as (or just after) it's opened;
 * - supports: brought in while a point is being explained;
 * - reading: read aloud verse by verse, the passage being preached;
 * - illustration: part of a story the preacher is telling;
 * - revisit: a passage already preached under an earlier point, come back to;
 * - listed: one of several named in one breath (a list being announced).
 */
export type ScriptureRole = "introduces" | "supports" | "reading" | "illustration" | "revisit" | "listed";

export interface ScriptureUse {
  /** "Philippians 2:3". */
  label: string;
  book: number;
  chapter: number;
  verse?: number;
  at: number;
  how: ScriptureHow;
  role: ScriptureRole;
  /** The point it went with (index into points), or null in the introduction or conclusion. */
  point: number | null;
}

export interface ContextPoint {
  /** "Point 2". */
  label: string;
  number: number;
  /** The title once the AI (or the operator) gave one. */
  title?: string;
  startedAt: number;
  /** Until the next point began. */
  endedAt?: number;
  status: "active" | "done";
  /** Items of a list inside it ("there are three things that…"). */
  subPoints: { text: string; at: number }[];
  /** When the preacher came back to it after moving on. */
  revisitedAt: number[];
  /** Stories told while it was active. */
  illustrations: number;
}

export interface SermonEvent {
  at: number;
  kind: "point" | "sub_point" | "recap" | "revisit" | "illustration" | "reading" | "conclusion" | "new_set";
  /** The point it concerns (index), if any. */
  point?: number;
  text?: string;
}

/** The sermon as understood so far: a plain object, safe to store and send. */
export interface SermonState {
  /** The words the sermon keeps coming back to (most first), as a stand-in for its theme. */
  theme: string[];
  activity: Activity;
  /** The point being preached (index into points), or null before the first and after the close. */
  active: number | null;
  points: ContextPoint[];
  scriptures: ScriptureUse[];
  events: SermonEvent[];
  /** When the preacher began to close, if he has. */
  conclusionAt: number | null;
}

// ---------------------------------------------------------------------------
// Signals, from the phrase dictionary built over the 30 sermons. Each is a
// family of wordings, not one phrase, and none decides anything alone.

/** A story starting: "Let me tell you a story", "I remember when…", "some years ago", "there was a man…". */
const STORY = /\b(?:let me tell you (?:a story|about|what happened)|a story (?:is told|about)|i remember (?:when|the day|one|some|that)|when i was (?:a|in|young|growing)|(?:some|many|a few|two|three|four|five|ten) years ago|one day,? (?:i|a|my|we)|there was a (?:man|woman|young|brother|sister|boy|girl|lady|pastor|certain))\b/i;
/** Back to teaching: the story's point drawn, or the text read again. */
const BACK_TO_TEACHING = /\b(?:the point (?:is|i'?m making)|what i'?m saying is|so (?:the lesson|what that means)|which means|that is why|the bible says|it says|look at (?:verse|the text)|in other words|listen to me)\b/i;
/** Recalling an earlier point: "Remember what I said about…", "like I said earlier", "as I said". */
const RECALL = /\b(?:remember (?:what i said|i said|when i said|the first|the second|the third|we said)|like i said|as i said|i said earlier|i mentioned earlier|going back to|let'?s go back to|back to (?:the|my|our) (?:first|second|third|fourth|fifth|point)|we talked about)\b/i;
/** Reading aloud: "it says", "the Bible says", "verse N says", "let's read". */
const READING = /\b(?:it says|the (?:bible|scripture|word) says|verses? \w+(?: to \w+)? says|let'?s read|let us read|read(?:ing)? (?:from|with me))\b/i;
/** The close: "in conclusion", "as I round off", an altar call, "let us pray" late in the sermon. */
// Said as the close, not about one: "to conclude our teaching on the parables" opened Mensa Otabil's sermon (2026-11).
const CLOSE = /(?:^|[.!?]\s+)(?:(?:so|and|now|finally),?\s+)?(?:in conclusion|as i (?:close|round off|conclude|wrap up)|let me (?:round off|close|conclude|wrap up)|to (?:round off|wrap up|conclude),)|\b(?:(?:give|given) (?:your|his|her) li(?:fe|ves) to (?:jesus|christ)|if you(?:'re| are) here (?:today )?and you (?:have not|haven'?t|don'?t) (?:given|accepted|received|surrendered))\b/i;
/** A salvation call: "If you want to give your life to Jesus Christ…", "come to the altar". */
const ALTAR_CALL = /\b(?:(?:give|given) (?:your|his|her) li(?:fe|ves) to (?:jesus|christ)|accept (?:jesus|christ) (?:as|into)|altar call)\b/i;
/** An altar call counts as the close only this far into the service. */
export const MIN_SERMON_MS = 10 * 60_000;
const PRAY = /\b(?:let us pray|let'?s pray|bow (?:your|our) heads?|(?:lift|raise) (?:up )?your (?:hands|voice)s? and pray|(?:everybody )?(?:stand|rise) (?:up )?and pray|pray (?:with me|this prayer))\b/i;

const STOP = new Set(
  "a an and are as at be but by for from has have he her him his i if in into is it its me my no not of on or our out she so that the their them then there these they this to up us was we were what when which who will with would you your yes amen okay alright hallelujah god lord jesus christ say said says see know because just like can do does did one two three get go going come came there's it's that's i'm you're don't let us all also very really now here".split(" "),
);

/** A story runs this long after it starts at most, unless teaching resumes sooner. */
export const STORY_MS = 90_000;
/** A scripture this soon after a point opened, before any other, is that point's text. */
export const INTRODUCES_MS = 25_000;
/** Verses of one chapter, read on (the same verse or up to a few further), this close together are a reading: preachers stop to explain (70% of readings). */
export const READING_GAP_MS = 120_000;
const READ_ON_VERSES = 3;
/** References in one line, or this close, are a list being named. */
export const LIST_MS = 4_000;
/** The close counts only this long after the last point opened (a closing prayer for one point isn't the end). */
export const CLOSE_AFTER_POINT_MS = 120_000;
/** What's kept, so a long service doesn't grow without end. */
export const MAX_EVENTS = 400;
export const MAX_SCRIPTURES = 400;
const THEME_WORDS = 3;

const wordsOf = (t: string) => t.toLowerCase().replace(/[’`]/g, "'").match(/[a-z']+/g) ?? [];

export class SermonContext {
  private s: SermonState = { theme: [], activity: "introduction", active: null, points: [], scriptures: [], events: [], conclusionAt: null };
  private storyAt = -Infinity;
  private prayingNow = false;
  private counts = new Map<string, number>();
  /** Where the current set of points starts in points: a new set ("Number one" again, a new list) can reuse the labels. */
  private setFrom = 0;
  private firstAt = Infinity;
  private closedBy: "altar" | "close" | null = null;

  /** A new service: nothing carried over. */
  reset() {
    this.s = { theme: [], activity: "introduction", active: null, points: [], scriptures: [], events: [], conclusionAt: null };
    this.storyAt = -Infinity;
    this.prayingNow = false;
    this.counts.clear();
    this.setFrom = 0;
    this.firstAt = Infinity;
    this.closedBy = null;
  }

  /** A new set of points begins (lib/live/sermon-points.ts onRestart): the points before are done, and their labels free again. */
  newSet(at: number) {
    this.endActive(at);
    this.s.active = null;
    this.setFrom = this.s.points.length;
    this.event({ at, kind: "new_set" });
  }

  /** The sermon so far (a copy: changing it changes nothing here). */
  state(): SermonState {
    return structuredClone(this.s);
  }

  /** The point being preached, if any. */
  active(): ContextPoint | null {
    return this.s.active === null ? null : this.s.points[this.s.active];
  }

  /** The service is in prayer (lib/live/prayer.ts), or not. */
  praying(on: boolean, at: number) {
    this.prayingNow = on;
    if (on && this.s.activity !== "conclusion") this.s.activity = "prayer";
    else if (!on && this.s.activity === "prayer") this.s.activity = this.s.active === null ? "introduction" : "teaching";
    void at;
  }

  /** A finished line of the transcript. */
  heard(text: string, at: number) {
    if (this.firstAt === Infinity) this.firstAt = at;
    // The words the sermon keeps returning to.
    for (const w of wordsOf(text)) if (w.length > 3 && !STOP.has(w)) this.counts.set(w, (this.counts.get(w) ?? 0) + 1);
    if (this.prayingNow) return;
    const active = this.active();
    // The close: late, after the points.
    // The close: late, after the points; an altar call closes a sermon that numbered none.
    const altarCall = ALTAR_CALL.test(text) && at - this.firstAt >= MIN_SERMON_MS;
    if (this.s.conclusionAt === null && ((active && at - active.startedAt >= CLOSE_AFTER_POINT_MS && (CLOSE.test(text) || (PRAY.test(text) && this.s.points.length >= 2))) || (!active && altarCall))) {
      this.s.conclusionAt = at;
      this.closedBy = altarCall ? "altar" : "close";
      this.endActive(at);
      this.s.active = null;
      this.s.activity = "conclusion";
      this.event({ at, kind: "conclusion", text });
      return;
    }
    if (this.s.activity === "conclusion") return;
    // Back to an earlier point ("Remember what I said about faith?"): the one whose words it shares.
    if (RECALL.test(text)) {
      const earlier = this.pointNamedIn(text);
      if (earlier !== null && earlier !== this.s.active) {
        this.s.points[earlier].revisitedAt.push(at);
        this.event({ at, kind: "revisit", point: earlier, text });
      } else this.event({ at, kind: "recap", point: this.s.active ?? undefined, text });
      this.s.activity = "recap";
      return;
    }
    if (STORY.test(text)) {
      if (at - this.storyAt > STORY_MS) {
        if (active) active.illustrations++;
        this.event({ at, kind: "illustration", point: this.s.active ?? undefined, text });
      }
      this.storyAt = at;
      this.s.activity = "illustration";
      return;
    }
    if (this.s.activity === "illustration" && (BACK_TO_TEACHING.test(text) || at - this.storyAt > STORY_MS)) this.s.activity = this.s.active === null ? "introduction" : "teaching";
    else if (this.s.activity === "recap" || this.s.activity === "reading") this.s.activity = this.s.active === null ? "introduction" : "teaching";
    if (READING.test(text) && this.s.activity !== "illustration") this.s.activity = "reading";
  }

  /** A point the tracker heard (lib/live/sermon-points.ts). A new set's first ends the points before as done. */
  point(p: { label: string; number: number; restart?: boolean }, at: number) {
    // A point after what sounded like the close: the sermon went on. After an
    // altar call what's numbered is mostly prayer ("Number one, you want to
    // thank the Almighty"), unless it carries on the sermon's own count: an
    // early "come forward" mustn't blank the rest of the sermon's points.
    if (this.s.conclusionAt !== null && this.closedBy === "altar") {
      const last = this.s.points.length > this.setFrom ? this.s.points[this.s.points.length - 1] : null;
      if (!last || p.restart || p.number !== last.number + 1) return;
    }
    if (this.s.conclusionAt !== null) {
      this.s.conclusionAt = null;
      this.s.events = this.s.events.filter((e) => e.kind !== "conclusion");
    }
    if (p.restart && this.setFrom < this.s.points.length) this.newSet(at);
    // The same point of this set said again (or titled again): no new point.
    const same = this.s.points.findIndex((x, i) => i >= this.setFrom && x.label === p.label);
    if (same >= 0) {
      if (same !== this.s.active) {
        this.endActive(at);
        this.s.active = same;
        this.s.points[same].status = "active";
        this.s.points[same].revisitedAt.push(at);
        this.event({ at, kind: "revisit", point: same });
      }
      return;
    }
    this.endActive(at);
    const was = this.s.active;
    this.s.points.push({ label: p.label, number: p.number, startedAt: at, status: "active", subPoints: [], revisitedAt: [], illustrations: 0 });
    this.s.active = this.s.points.length - 1;
    this.s.activity = "teaching";
    this.event({ at, kind: "point", point: this.s.active, text: p.label });
    // The point is heard out before it's known (8 to 20 seconds): scriptures named since its
    // signpost are its own, the first its text.
    const since = this.s.scriptures.filter((u) => u.at >= at && u.point === was && u.role !== "listed");
    since.forEach((u, k) => {
      u.point = this.s.active;
      if (k === 0 && u.role === "supports" && u.at - at <= INTRODUCES_MS) u.role = "introduces";
    });
  }

  /**
   * A short set taken back (lib/live/sermon-points.ts onResume): its points
   * become sub-points of the point before them, which is active again.
   */
  resume(labels: string[], at: number) {
    const take = this.s.points.map((p, i) => ({ p, i })).filter(({ p, i }) => i >= this.setFrom && labels.includes(p.label));
    if (!take.length) return;
    const first = take[0].i;
    const owner = first - 1 >= 0 ? first - 1 : null;
    for (const { p } of take) if (owner !== null) this.s.points[owner].subPoints.push({ text: p.title ?? p.label, at: p.startedAt });
    // Remove them, latest first, moving their scriptures to the owner.
    for (const { i } of [...take].reverse()) {
      for (const u of this.s.scriptures) if (u.point === i) u.point = owner;
      this.s.points.splice(i, 1);
      for (const u of this.s.scriptures) if (u.point !== null && u.point > i) u.point--;
      for (const e of this.s.events) if (e.point !== undefined && e.point > i) e.point--;
    }
    // The set before it is the set again.
    let from = owner ?? 0;
    while (from > 0 && this.s.events.some((e) => e.kind === "new_set" && e.at > (this.s.points[from - 1]?.startedAt ?? 0) && e.at <= this.s.points[from].startedAt) === false) from--;
    this.setFrom = Math.min(this.setFrom, from);
    this.s.events = this.s.events.filter((e) => !(e.kind === "new_set" && e.at >= (take[0].p.startedAt - 60_000) && e.at <= take[0].p.startedAt));
    if (owner !== null) {
      this.s.active = owner;
      this.s.points[owner].status = "active";
      delete this.s.points[owner].endedAt;
    }
    void at;
  }

  /** A point's title, from the AI or the operator; a label renamed carries over. */
  titled(label: string, title: string, newLabel?: string) {
    const x = this.s.points.find((p) => p.label === label);
    if (!x) return;
    x.title = title;
    if (newLabel) x.label = newLabel;
  }

  /** A point the operator dismissed: not part of the outline. Its scriptures stay with the sermon, unassigned. */
  dismissed(label: string) {
    const i = this.s.points.findIndex((p) => p.label === label);
    if (i < 0) return;
    this.s.points.splice(i, 1);
    for (const u of this.s.scriptures) if (u.point !== null) u.point = u.point === i ? null : u.point > i ? u.point - 1 : u.point;
    for (const e of this.s.events) if (e.point !== undefined) e.point = e.point === i ? undefined : e.point > i ? e.point - 1 : e.point;
    if (this.s.active !== null) this.s.active = this.s.active === i ? null : this.s.active > i ? this.s.active - 1 : this.s.active;
  }

  /** An item of a list the tracker passed over (lib/live/sermon-points.ts): a sub-point of the point being preached, or a recap. */
  side(kind: "sub" | "recap" | "other", text: string, at: number) {
    const active = this.active();
    if (kind === "sub" && active) {
      active.subPoints.push({ text: text.slice(0, 160), at });
      this.event({ at, kind: "sub_point", point: this.s.active ?? undefined, text });
    } else if (kind === "recap") {
      this.s.activity = "recap";
      this.event({ at, kind: "recap", point: this.s.active ?? undefined, text });
    }
  }

  /**
   * A scripture heard: named, read aloud, quoted, or put in other words. Its
   * role from where the sermon is: the text of a point just opened, part of a
   * story, read on in the passage being read, one of several named together,
   * a passage preached under an earlier point, or support for this one.
   */
  scripture(ref: { book: number; chapter: number; verse?: number }, label: string, how: ScriptureHow, at: number, sameLine = 1): ScriptureUse {
    // Turning to a passage by name ends a story: the preacher is teaching from it.
    if ((how === "named" || how === "read") && this.s.activity === "illustration") this.s.activity = this.s.active === null ? "introduction" : "teaching";
    const active = this.active();
    const prev = this.s.scriptures[this.s.scriptures.length - 1];
    const ownBefore = this.s.active === null ? [] : this.s.scriptures.filter((u) => u.point === this.s.active);
    // Preached before: under an earlier point, or as the sermon's text in the introduction ("Genesis 21 and verse 1 where we started off").
    const earlier = this.s.active !== null && this.s.scriptures.find((u) => u.book === ref.book && u.chapter === ref.chapter && u.point !== this.s.active && u.role !== "illustration" && u.role !== "listed");
    let role: ScriptureRole;
    if (sameLine > 1 || (prev && at - prev.at <= LIST_MS && how === "named" && prev.how === "named" && (prev.book !== ref.book || prev.chapter !== ref.chapter))) role = "listed";
    else if (
      prev && (how === "read" || how === "quoted") && prev.book === ref.book && prev.chapter === ref.chapter && at - prev.at <= READING_GAP_MS &&
      // Reading on from the verse before (or from a chapter named without one), not the same verse quoted again a while later.
      (prev.verse === undefined || ref.verse === undefined || (ref.verse >= prev.verse && ref.verse <= prev.verse + READ_ON_VERSES)) &&
      !(ref.verse !== undefined && ref.verse === prev.verse && prev.how !== "named" && at - prev.at > LIST_MS * 5)
    )
      role = "reading";
    else if (this.s.activity === "illustration" && at - this.storyAt <= STORY_MS && how !== "named" && how !== "read") role = "illustration";
    else if (active && !ownBefore.length && at - active.startedAt <= INTRODUCES_MS) role = "introduces";
    else if (earlier && !ownBefore.some((u) => u.book === ref.book && u.chapter === ref.chapter)) role = "revisit";
    else role = "supports";
    // A list's first gets the same role as the rest once the second comes.
    if (role === "listed" && prev && prev.role !== "listed" && at - prev.at <= LIST_MS && prev.how === "named") prev.role = "listed";
    const use: ScriptureUse = { label, book: ref.book, chapter: ref.chapter, ...(ref.verse !== undefined && { verse: ref.verse }), at, how, role, point: this.s.conclusionAt === null ? this.s.active : null };
    this.s.scriptures.push(use);
    if (this.s.scriptures.length > MAX_SCRIPTURES) this.s.scriptures.splice(0, this.s.scriptures.length - MAX_SCRIPTURES);
    if (role === "reading" && prev?.role !== "reading") this.event({ at, kind: "reading", point: use.point ?? undefined, text: label });
    return use;
  }

  /**
   * The passages in view for matching a line in the preacher's own words:
   * the point being preached's own scriptures first, then the sermon's main
   * passages (those read or introducing points), latest first. Not stories'.
   */
  passages(): { book: number; chapter: number }[] {
    const seen = new Set<string>();
    const out: { book: number; chapter: number }[] = [];
    const add = (u: ScriptureUse) => {
      const k = `${u.book}:${u.chapter}`;
      if (seen.has(k) || u.role === "illustration" || u.role === "listed") return;
      seen.add(k);
      out.push({ book: u.book, chapter: u.chapter });
    };
    for (let i = this.s.scriptures.length - 1; i >= 0; i--) if (this.s.scriptures[i].point === this.s.active && this.s.active !== null) add(this.s.scriptures[i]);
    for (let i = this.s.scriptures.length - 1; i >= 0 && out.length < 6; i--) if (this.s.scriptures[i].role === "reading" || this.s.scriptures[i].role === "introduces") add(this.s.scriptures[i]);
    return out.slice(0, 6);
  }

  /** The outline for keeping with the service and for the summary: the state, with the theme worked out. */
  outline(): SermonState {
    const s = this.state();
    s.theme = [...this.counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, THEME_WORDS).map(([w]) => w);
    return s;
  }

  private endActive(at: number) {
    const a = this.active();
    if (!a) return;
    a.status = "done";
    a.endedAt = at;
  }

  /** The earlier point a line recalls, by the words of its title (both of a short one's, two of a longer one's). */
  private pointNamedIn(text: string): number | null {
    const said = new Set(wordsOf(text));
    let best: number | null = null;
    let most = 0;
    this.s.points.forEach((p, i) => {
      const title = wordsOf(p.title ?? "").filter((w) => w.length > 3 && !STOP.has(w));
      if (!title.length) return;
      const n = title.filter((w) => said.has(w)).length;
      if (n >= Math.min(2, title.length) && n > most) {
        most = n;
        best = i;
      }
    });
    return best;
  }

  private event(e: SermonEvent) {
    this.s.events.push(e);
    if (this.s.events.length > MAX_EVENTS) this.s.events.splice(0, this.s.events.length - MAX_EVENTS);
  }
}

/**
 * The outline in a few lines, for the summary's writer: each point (its title
 * or label) with what it was preached from, its sub-points, how often it was
 * returned to, and the close. Scriptures in stories or lists aren't a point's.
 */
/**
 * The point a scripture is shown under: the latest point signposted at or
 * before it was heard. Simpler than the context's own `point`, and better on
 * sermons the rules weren't tuned on (30 transcripts, 2026-11-29: 86% against
 * 83% overall; 80% against 47% on the unseen ones), so the console and the
 * summary use this until the context's grouping beats it on new sermons.
 */
export function pointHeardAt(o: SermonState, at: number): number | null {
  let best: number | null = null;
  o.points.forEach((p, i) => {
    if (p.startedAt <= at && (best === null || p.startedAt >= o.points[best].startedAt)) best = i;
  });
  return best;
}

/** Scriptures heard from `from` until `to` (ms): not a story's, not one of several named together. */
export function scripturesBetween(o: SermonState, from: number, to = Infinity): ScriptureUse[] {
  return o.scriptures.filter((u) => u.role !== "illustration" && u.role !== "listed" && u.at >= from && u.at < to);
}

/** A point's scriptures, by pointHeardAt. */
export function scripturesUnder(o: SermonState, i: number): ScriptureUse[] {
  return scripturesBetween(o, -Infinity).filter((u) => pointHeardAt(o, u.at) === i);
}

export function outlineText(o: SermonState): string {
  const lines: string[] = [];
  const intro = o.scriptures.filter((u) => (u.role === "reading" || u.role === "supports" || u.role === "introduces") && pointHeardAt(o, u.at) === null);
  const chapters = (us: ScriptureUse[]) => [...new Set(us.map((u) => u.label))].slice(0, 6).join(", ");
  if (intro.length) lines.push(`Introduction: from ${chapters(intro)}`);
  o.points.forEach((p, i) => {
    const own = scripturesUnder(o, i);
    const parts = [`${p.label}${p.title ? `: ${p.title}` : ""}`];
    if (own.length) parts.push(`scriptures ${chapters(own)}`);
    if (p.subPoints.length) parts.push(`${p.subPoints.length} sub-point${p.subPoints.length === 1 ? "" : "s"}`);
    if (p.revisitedAt.length) parts.push(`returned to ${p.revisitedAt.length}×`);
    if (p.illustrations) parts.push(`${p.illustrations} stor${p.illustrations === 1 ? "y" : "ies"}`);
    lines.push(parts.join(" · "));
  });
  if (o.conclusionAt !== null) lines.push("Then the close (prayer or an altar call).");
  return lines.join("\n");
}

