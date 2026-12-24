// The Song Lyrics console's decisions, in one place: from the words being
// sung, what goes on screen, what's offered to the operator, and what's
// logged. The console runs it live; the service check on the History page
// replays a service's log through it, so both always decide the same way.

import { Follower } from "./follow";
import type { SongIndex } from "./matcher";

/**
 * Before a new song goes up on its own: finished lines in a row pointing at
 * it, and different phrases of it heard in order (more than one line's
 * worth; a line sung again counts once). Songs often share a line (a
 * chorus, "hallelujah, you are worthy"); two different lines of one song
 * rarely belong to another.
 */
export const NEW_SONG = { lines: 2, reach: 6 };
/**
 * A song from the chosen playlist needs less: one finished line, with a few
 * phrases of it in order. The operator planned those few songs, so a line
 * they share with one of the thousands in the library doesn't count against
 * them, and the first slide goes up a line sooner.
 */
export const NEW_SONG_PLANNED = { lines: 1, reach: 4 };
/**
 * One of the church's own songs this far ahead of every other song (and
 * scoring at least SUGGEST_MIN) is as good as planned: it needs only what a
 * playlist song needs. Churches rarely choose a playlist, and a praise
 * sheet made for the day ("Praise 15th November") had the right slide at
 * 3.5 against 0.2 for anything else, line after line, and never went up
 * on its own (2026-11-15).
 */
export const OWN_CLEAR_LEAD = 3;
/** A song the operator said was wrong isn't put up or suggested again for this long. */
export const REJECT_MS = 2 * 60_000;
/**
 * After the operator picks a slide, following doesn't move the song at all
 * for this long (each slide picked by hand starts it again): the operator
 * is driving. A verse's first line is often sung again ("Take my life"
 * opens five slides): at a real service Auto and the operator took turns
 * putting up slide 12 and slide 0, seven changes in six seconds. It used to
 * be 10 s and still let the next slide go up: at Hope Nation (2026-12-06) 30
 * of following's 40 moves came within 30 s of the operator's own, 17 of
 * them the next slide 6 s after (racing the operator to it), and the
 * operator moved it back 20 times.
 */
export const HAND_HOLD_MS = 30_000;
/** Opening a song isn't correcting a slide: following starts sooner, or the first verse is over before it does. */
export const OPEN_HOLD_MS = 8_000;
/**
 * The slide picked by hand heard being sung, this long after: the operator
 * and the ear agree, so following carries on from there. (Waiting out the
 * whole hold, the singer was two slides on, and following never goes further
 * than the next one: it never moved again.)
 */
export const AGREED_AFTER_MS = 5_000;
/**
 * The least a line must score to move the song to the next slide. In
 * services up to 2026-12-24, lines pointing at the next slide that scored
 * under 2 were where the operator went within 20 s 3 times in 21; over it,
 * 52 in 109.
 */
export const MOVE_MIN = 2;
/** The operator putting another slide up this soon after following moved: following was wrong… */
export const UNDO_MS = 10_000;
/** …so the operator drives the song, following only suggesting, for this long. */
export const DRIVING_MS = 2 * 60_000;
/**
 * A song is offered to the operator only when it scores at least this (or
 * is clearly the one): below it, it's talk, prayer or a reading that shares
 * a few words with some song. Over every service so far, of 1,436 lines
 * that offered songs, the operator used 22; this keeps 13 of those and
 * drops nine in ten of the rest (2026-11-19).
 */
export const SUGGEST_MIN = 3;
/**
 * Another song is offered as a card only from this score. Over two weeks of
 * services (2026-11-15 to 29), of 2,532 offers scoring under 3 the operator
 * used 17, and of 169 from 3 to 4, 7; from 4 to 6 it was one in five, from 6
 * one in three. Under it, it was mostly the sermon: at Harvesting Faith
 * (2026-11-29) 11 to 16 cards a minute while the pastor spoke, each a song
 * "clearly ahead" of the others at 2 against nothing. The song that's up
 * still offers its lines at any score (following it by hand).
 */
export const OFFER_MIN = 4;
/** A song from beyond the church's library must score this much more than its best own song to be taken instead. */
export const OWN_LEAD = 1.25;

/** A song detection thinks it could be, at the slide it's up to. */
export interface Suggested {
  id: string;
  slide: number;
  score: number;
}

export interface Heard {
  /** The latest couple of lines heard. */
  recent: string;
  /** A finished line (the transcriber won't change it). */
  final: boolean;
  /** What's on screen now. */
  current: { id: string; slide: number; next?: number } | null;
  /** Follow is on: confident matches go up without the operator. */
  follow: boolean;
  /** Only within the song that's up: another song is suggested, never put up (the console's Follow switch). */
  sameSong?: boolean;
  now: number;
}

export type Decision = "auto" | "early" | "suggest" | "hold" | "stay" | "none";

export interface Outcome {
  /** Put this up: a new slide (auto), or the next one ahead of the singer (early). */
  show: { id: string; slide: number; how: "auto" | "early" } | null;
  /** For the operator to pick from, best first; empty to clear. */
  suggestions: Suggested[];
  decision: Decision;
  /** For the detection log. */
  candidates: Suggested[];
  chosen: { id: string; slide: number } | null;
  /** The song on screen is clearly what's being sung. */
  sung: boolean;
  /** How well the line matched it (0 when it didn't). */
  score: number;
  /** Follow is off: the move it would have made within the song, for measuring it (never shown). */
  would: { slide: number; how: "auto" | "early" } | null;
  locked: boolean;
  playlist: boolean;
}

export class FollowEngine {
  readonly follower = new Follower();
  /** Every song the church can see. */
  library: SongIndex | null = null;
  /** The chosen playlist's songs, listened for first. */
  playlist: SongIndex | null = null;
  /**
   * The church's own library. With no playlist chosen it's listened for
   * before the rest of ReedArk's library, which a song from beyond it must
   * clearly beat (OWN_LEAD). Every song can still go up on its own. (At a
   * real service every song projected was the church's own, and songs from
   * the wider library split the lead on almost every line, so nothing went
   * up on its own.)
   */
  own: SongIndex | null = null;
  /** Song id to a small lift (1 to 1.35) for songs sung widely or recently here. */
  usage = new Map<string, number>();
  private lastKey = "";
  private newSong = { id: "", lines: 0 };
  /** Songs the operator said were wrong, until when. */
  private rejected = new Map<string, number>();
  /** The slide the operator put up last, and when. */
  private byHand: { id: string; slide: number; at: number; hold: number } | null = null;
  /** When following last moved the screen by itself. */
  private movedAt = -Infinity;
  /** Following only suggests until then: the operator undid its move (UNDO_MS). */
  private drivingUntil = -Infinity;
  private positions = new WeakMap<SongIndex, Map<string, number>>();

  private pos(idx: SongIndex, id: string): number {
    let m = this.positions.get(idx);
    if (!m) this.positions.set(idx, (m = new Map(idx.songs.map((s, i) => [s.id, i]))));
    return m.get(id) ?? -1;
  }

  /**
   * The operator says the song on screen is the wrong one: stop following
   * it, and don't put it up or suggest it again for a while (unless they
   * pick it themselves).
   */
  reject(id: string, now = Date.now()) {
    this.rejected.set(id, now + REJECT_MS);
    if (this.follower.lock?.id === id) this.follower.unlock();
    this.newSong = { id: "", lines: 0 };
  }

  /**
   * A slide went on screen (by any route): a new song is followed from now
   * on. `byHand`: the operator put it there, so following holds that slide
   * for a while (HAND_HOLD_MS) rather than moving it straight back.
   * `opening`: the song's first slide up, though it was open in the console already.
   */
  shown(id: string, before: { id: string } | null, now = Date.now(), byHand = false, slide?: number, opening = before?.id !== id) {
    // Picked by hand after all: the operator knows best.
    this.rejected.delete(id);
    if (before?.id !== id) this.follower.lockTo(id, false, now);
    // Following's move put back by hand straight away: the operator drives for a while.
    if (byHand && now - this.movedAt < UNDO_MS) this.drivingUntil = now + DRIVING_MS;
    this.byHand = byHand && slide !== undefined ? { id, slide, at: now, hold: opening ? OPEN_HOLD_MS : HAND_HOLD_MS } : null;
  }

  hear({ recent, final, current, follow, sameSong = false, now }: Heard): Outcome {
    const f = this.follower;
    const pick = (idx: SongIndex | null, only?: string) => {
      if (!idx) return null;
      const at = current ? this.pos(idx, current.id) : -1;
      const onlyAt = only ? this.pos(idx, only) : undefined;
      if (onlyAt === -1) return null;
      const r = idx.match(recent, current && at >= 0 ? { song: at, slide: current.slide, next: current.next } : null, {
        only: onlyAt,
        prior: (song) => this.usage.get(idx.songs[song].id) ?? 1,
      });
      return r ? { ...r, id: idx.songs[r.song].id, candidates: r.candidates.map((c) => ({ id: idx.songs[c.song].id, slide: c.slide, score: c.score })) } : null;
    };

    // The locked song alone: which line, not which song.
    const locked = f.lock ? pick(this.library, f.lock.id) : null;
    // The playlist first. The whole library only suggests while a playlist
    // is chosen: a song nobody planned never jumps onto the screen.
    const inSet = this.playlist;
    let m = pick(inSet);
    // Clearly one of the playlist's songs (not just the library's best guess).
    const planned = !!m?.confident;
    // No playlist: the church's own songs next, then everything, where a
    // song from beyond its library has to clearly beat its own best.
    const own = inSet ? null : this.own;
    let mine: typeof m = null;
    if (!m?.confident && own) {
      mine = pick(own);
      if (mine && (!m || mine.score > m.score)) m = mine;
    }
    if (!m?.confident) {
      const all = pick(this.library);
      const beats = all && (!m || all.score > m.score * (mine && m === mine ? OWN_LEAD : 1));
      if (all && beats) m = inSet ? { ...all, confident: false } : all;
    }
    // One of the church's own songs, far ahead of anything else: as good as planned.
    const ownClear = !!m && m === mine && m.confident && m.score >= SUGGEST_MIN && m.score >= (m.candidates.find((c) => c.id !== m!.id)?.score ?? 0) * OWN_CLEAR_LEAD;
    // Songs the operator turned down are out of the running for now.
    const turnedDown = (id: string) => (this.rejected.get(id) ?? 0) > now;
    if (m && turnedDown(m.id)) m = { ...m, confident: false };
    if (m) m = { ...m, candidates: m.candidates.filter((c) => !turnedDown(c.id)) };
    const chosen0 = f.choose(locked, m, now);
    const chosen = chosen0 && turnedDown(chosen0.id) ? null : chosen0;
    // Finished lines in a row that pointed at a song other than the one up,
    // counted from the first (even while it was only a suggestion).
    if (final) {
      const lead = m && m.id !== current?.id ? m.id : "";
      this.newSong = !lead ? { id: "", lines: 0 } : this.newSong.id === lead ? { id: lead, lines: this.newSong.lines + 1 } : { id: lead, lines: 1 };
    }
    const base = {
      candidates: m?.candidates ?? [],
      chosen: chosen ? { id: chosen.id, slide: chosen.slide } : null,
      sung: !!chosen?.confident && chosen.id === current?.id,
      score: chosen?.confident && chosen.id === current?.id ? chosen.score : 0,
      would: null as Outcome["would"],
      locked: !!f.lock,
      playlist: !!inSet,
    };
    const out = (decision: Decision, suggestions: Suggested[], show: Outcome["show"] = null): Outcome => ({ ...base, decision, suggestions, show });

    // Other songs it could be, for the operator to pick from: only those
    // that score like singing, not talk.
    const others = (m?.candidates ?? []).filter((c) => (c.id !== chosen?.id || !chosen?.confident) && c.score >= OFFER_MIN);
    const offer = (c: { id: string; slide: number; score: number; confident: boolean }) =>
      [...((c.confident && c.id === current?.id) || c.score >= OFFER_MIN ? [{ id: c.id, slide: c.slide, score: c.score }] : []), ...others.filter((o) => o.id !== c.id)].slice(0, 3);
    // Nothing clear. Following a locked song, nothing to suggest either.
    if (!chosen) return out("none", f.lock ? [] : others);
    // The next slide in the order the church sings it, else as written.
    const next = current ? (current.next ?? current.slide + 1) : -1;
    // On the slide being sung, at its last line, with one after it.
    const ending = () => {
      const at = this.library && current ? this.pos(this.library, current.id) : -1;
      return at >= 0 && !!current && chosen.id === current.id && chosen.slide === current.slide && next >= 0 && next < this.library!.songs[at].slides.length && this.library!.atLastLine(at, current.slide, recent);
    };
    if (!chosen.confident || !follow) {
      if (chosen.confident && chosen.id === current?.id) {
        if (final && chosen.slide === next && chosen.score >= MOVE_MIN) base.would = { slide: next, how: "auto" };
        else if (ending()) base.would = { slide: next, how: "early" };
      }
      return out("suggest", offer(chosen));
    }
    // Another song is the operator's to put up.
    if (sameSong && chosen.id !== current?.id) return out("suggest", offer(chosen));
    // Still finishing the line the screen already moved on from.
    if (f.holdsBack(chosen.id, chosen.slide, now)) return out("hold", []);
    // The operator is driving (put following's move back): its moves are only suggested.
    if (now < this.drivingUntil && current?.id === chosen.id) return out("suggest", offer(chosen));
    // The operator just put a slide of this song up: nothing moves it (the next slide included) for a while.
    const hand = this.byHand;
    if (hand && final && chosen.id === hand.id && chosen.slide === hand.slide && chosen.score >= MOVE_MIN && now - hand.at >= AGREED_AFTER_MS) this.byHand = null;
    const handHeld = !!this.byHand && !!current && this.byHand.id === current.id && now - this.byHand.at < this.byHand.hold;
    if (handHeld && chosen.id === current!.id && chosen.slide !== current!.slide) return out("hold", []);
    // Move only when the same slide wins twice in a row (or the line is
    // finished), so a half-heard phrase doesn't flick the screen.
    const key = `${chosen.id}:${chosen.slide}`;
    const settled = final || this.lastKey === key;
    this.lastKey = key;
    // A different song needs two finished lines in a row pointing at it,
    // covering more than one line of it, before it goes up on its own: a
    // line two songs share never decides, and a wrong song on the big
    // screen is worse than a line's wait.
    if (current?.id !== chosen.id) {
      const need = (planned || ownClear) && chosen.id === m?.id ? NEW_SONG_PLANNED : NEW_SONG;
      const sure = this.newSong.id === chosen.id && this.newSong.lines >= need.lines && (chosen.reach ?? 0) >= need.reach;
      if (!sure) {
        return out("suggest", offer(chosen));
      }
    }
    // Within the song, only on to the next slide by itself: in services replayed (2026-12-06), its
    // moves to the next slide were right 61 times of 90, its jumps (back a slide, or further either
    // way) 39 of 253. A jump is only suggested (and logged): the console doesn't offer the song
    // that's up back to the operator, who used 1 of 396 such offers.
    if (current?.id === chosen.id && chosen.slide !== current.slide && (chosen.slide !== next || chosen.score < MOVE_MIN)) return out(settled ? "suggest" : "hold", settled ? offer(chosen) : []);
    if (settled && (current?.id !== chosen.id || current.slide !== chosen.slide)) {
      this.newSong = { id: "", lines: 0 };
      this.movedAt = now;
      return out("auto", [], { id: chosen.id, slide: chosen.slide, how: "auto" });
    }
    // On the slide being sung, at its last line: the next slide goes up
    // now, so people read the line before they sing it.
    if (!handHeld && now >= this.drivingUntil && current && ending()) {
      f.wentEarly(current.id, current.slide, now);
      this.movedAt = now;
      return out("early", [], { id: current.id, slide: next, how: "early" });
    }
    return out(settled ? "stay" : "hold", []);
  }
}

/**
 * From song_usage() (migration 0027): a small lift per song, 1 to 1.35.
 * Sung by more churches this year counts a little, by this church in the
 * last three months a little more.
 */
export function usageLift(rows: { song_id: string; churches: number; here_recently: boolean }[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of rows) m.set(r.song_id, 1 + Math.min(0.25, 0.08 * Math.log2(1 + r.churches)) + (r.here_recently ? 0.1 : 0));
  return m;
}
