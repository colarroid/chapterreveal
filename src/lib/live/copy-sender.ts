"use client";

import { addresses, whole, type FromConsole, type FromOutput, type VideoCopy } from "./link-video";
import type { VideoAction, VideoStatus } from "./local-video";

// Videos sent ahead to the output links (vMix, OBS, another computer), the
// console's side. Played live (link-video.ts), a hiccup on the Wi-Fi shows;
// played from a copy the output already has, it doesn't. So while a
// presentation is open, its videos' files go to each output on the same
// network, straight from this computer, and the output plays its own copy,
// with this console's buttons. Not there yet, too big, or a kind the output
// can't play: it plays live, as before. The output's side: copy-keeper.ts.

/** What an output says down the line between the two. */
export type KeeperSays =
  /** The next file it wants, from where it got to if the line was cut. */
  | { get: string; key: string; from: number }
  /** The videos it has whole, and those it can't play from a copy. */
  | { have: string[]; cant: string[] }
  /** Where its copy is up to, and when it said so by its own clock. */
  | { at: VideoStatus; sent: number }
  | { ended: string };
/** What the console says down it, besides the file's bytes. */
export type SenderSays = { start: string; key: string; from: number } | { done: string } | { control: string; action: VideoAction } | { seek: string; time: number; paused: boolean };

/** How far a video is on its way to an output, for the console's panel. */
export interface CopyState {
  screen: string;
  label: string;
  /** Videos there whole, by slide. */
  have: string[];
  /** Ones it can't take: they play live. */
  cant: string[];
  /** The one going now, and how much of it is there (0 to 100). */
  going: { video: string; percent: number } | null;
  /** The one it's playing from its copy now. */
  playing: string | null;
  /** That one is over there. */
  ended: boolean;
}

/** Outputs sent to at once. */
const MAX_LINES = 3;
const PIECE = 64 * 1024;
const BLOCK = 1024 * 1024;
/** Waiting to leave this computer at most: more only fills its memory. */
const QUEUE = 2 * 1024 * 1024;
/** No faster than this for all of them together (30 Mbps), so the livestream on the same Wi-Fi keeps its share. */
export const COPY_BYTES_PER_S = 3_750_000;
/** Said again this long after the last change, so several at once go in one message. */
const SAY_MS = 300;
/** An output that said nothing about the video for this long isn't playing it. */
const QUIET_MS = 2_500;
/** Word this much later than usual was held up on the way (the network was gone): where it is by now is anyone's guess. */
const HELD_UP_MS = 400;
/** Later than usual for this long isn't a hold-up: its clock was changed. */
const NEW_CLOCK_MS = 5_000;
/** Word this fresh still says where it is. */
const FRESH_MS = 1_500;
/** Out of step by this much, for this long: brought back. A jump is seen, so not for less. */
const STEP_S = 1;
const OFF_MS = 1_500;

/** A file, told from another of the same slide: changed, it's sent again. */
export const fileKey = (f: { size: number; lastModified: number; name: string }) => `${f.size}-${f.lastModified}-${f.name.length}`;

/** When the next block may go, after one of this size: time not used isn't saved up. */
export const nextTurn = (free: number, now: number, bytes: number) => Math.max(free, now) + (bytes / COPY_BYTES_PER_S) * 1000;

interface Line extends CopyState {
  call: string;
  pc: RTCPeerConnection;
  ch: RTCDataChannel;
  theirs: ReturnType<typeof addresses>;
  /** Which request is being answered: a new one stops the last. */
  turn: number;
  heardAt: number;
  last: { s: VideoStatus; at: number } | null;
  /** The quickest its word has come, by the two clocks. */
  quickest: number;
  heldSince: number;
  offSince: number;
}

const moving = (s: VideoStatus) => !s.paused && !s.ended;

/** Whether an output is somewhere else in the video than the one the others go by. */
export function outOfStep(mine: VideoStatus, lead: VideoStatus): boolean {
  if (mine.ended || lead.ended) return mine.ended !== lead.ended;
  return mine.paused !== lead.paused || Math.abs(mine.time - lead.time) > STEP_S;
}

export class CopySender {
  onChange?: (s: CopyState[]) => void;
  /** From the output the others go by, when there's no projector: the first playing its copy. */
  onStatus?: (s: VideoStatus, screen: string) => void;
  onEnded?: (id: string) => void;
  private lines = new Map<string, Line>();
  private wanted: string[] = [];
  private sound = true;
  /** When the network is free for the next block, whichever output it's for. */
  private free = 0;
  private said: ReturnType<typeof setTimeout> | null = null;
  private lastSaid = "[]";
  private told: ReturnType<typeof setTimeout> | null = null;
  private tick: ReturnType<typeof setInterval> | null = null;

  constructor(
    /** This console, told from another one of the church's. */
    private desk: string,
    private file: (id: string) => File | undefined,
    private send: (m: FromConsole) => void,
    /** A video is going out live: the copies wait, and leave it the network. */
    private busy: () => boolean,
  ) {}

  /** The open presentation's videos, the next one first. */
  want(ids: string[]) {
    this.wanted = ids;
    this.sayLater();
  }

  /** The links' own sound (the panel's switch). */
  setSound(on: boolean) {
    if (this.sound === on) return;
    this.sound = on;
    this.sayLater();
  }

  /** A file found or changed. */
  changed() {
    this.sayLater();
  }

  /** Tells the outputs which videos to have ready. */
  private sayLater() {
    if (this.said) return;
    this.said = setTimeout(() => {
      this.said = null;
      this.say();
    }, SAY_MS);
  }

  private list(): VideoCopy[] {
    return this.wanted.flatMap((video) => {
      const f = this.file(video);
      return f ? [{ video, key: fileKey(f), size: f.size, mime: f.type }] : [];
    });
  }

  private say(anyway = false) {
    const files = this.list();
    const now = JSON.stringify(files) + this.sound;
    // Nothing to have ready, or nothing new.
    if ((!files.length && !this.lines.size) || (now === this.lastSaid && !anyway)) return;
    this.lastSaid = now;
    this.send({ type: "copies", desk: this.desk, files, sound: this.sound });
  }

  heard(m: FromOutput) {
    if (!m || typeof m.screen !== "string") return;
    if (m.type === "hello") return this.say(true);
    if (m.type === "line") return void (m.desk === this.desk && this.open(m.screen, String(m.label || "Screen").slice(0, 60)));
    if (m.type === "ended") return this.over(m.video, m.screen);
    if (m.type !== "answer" && m.type !== "ice") return;
    const line = this.lines.get(m.screen);
    if (!line || line.call !== m.call) return;
    if (m.type === "ice") line.theirs.take(m.candidate);
    else if (line.pc.signalingState === "have-local-offer") void line.pc.setRemoteDescription({ type: "answer", sdp: m.sdp }).then(line.theirs.ready, () => this.drop(line));
  }

  /** Play, pause or restart, for outputs playing their copy. */
  control(id: string, action: VideoAction) {
    let all = true;
    for (const l of this.lines.values()) {
      if (l.ch.readyState === "open") l.ch.send(JSON.stringify({ control: id, action } satisfies SenderSays));
      else all = false;
    }
    // An output whose line was cut may still be playing its copy: told the other way.
    if (!all || !this.lines.size) this.send({ type: "control", video: id, action });
  }

  /** Where the video is up to (the projector's word, or one output's): the others are kept with it. */
  follow(s: VideoStatus, from?: string) {
    const now = Date.now();
    for (const l of this.lines.values()) {
      if (l.screen === from || !l.last || l.last.s.id !== s.id || now - l.last.at > FRESH_MS || l.ch.readyState !== "open") continue;
      const mine = l.last.s;
      if (!outOfStep(moving(mine) ? { ...mine, time: mine.time + (now - l.last.at) / 1000 } : mine, s)) {
        l.offSince = 0;
        continue;
      }
      l.offSince ||= now;
      if (now - l.offSince < OFF_MS) continue;
      l.offSince = 0;
      // Over for the others: its last moment, so it ends here too.
      l.ch.send(JSON.stringify({ seek: s.id, time: s.ended ? Math.max(0, s.duration - 0.1) : s.time, paused: !s.ended && s.paused } satisfies SenderSays));
    }
  }

  private lead(id: string): Line | undefined {
    return [...this.lines.values()].find((l) => l.last?.s.id === id && Date.now() - l.last.at < FRESH_MS);
  }

  private over(id: string, screen: string) {
    const lead = this.lead(id);
    if (!lead || lead.screen === screen) this.onEnded?.(id);
  }

  close() {
    if (this.said) clearTimeout(this.said);
    if (this.told) clearTimeout(this.told);
    if (this.tick) clearInterval(this.tick);
    this.said = this.told = this.tick = null;
    for (const l of [...this.lines.values()]) l.pc.close();
    this.lines.clear();
  }

  private async open(screen: string, label: string) {
    if (typeof RTCPeerConnection === "undefined") return;
    const was = this.lines.get(screen);
    if (was) this.drop(was);
    if (this.lines.size >= MAX_LINES) return;
    // Same network only: a copy over the internet would use up the church's data.
    const pc = new RTCPeerConnection({ iceServers: [] });
    const ch = pc.createDataChannel("copies");
    ch.binaryType = "arraybuffer";
    ch.bufferedAmountLowThreshold = QUEUE / 2;
    const line: Line = { screen, label, have: [], cant: [], going: null, playing: null, ended: false, call: crypto.randomUUID(), pc, ch, theirs: addresses(pc), turn: 0, heardAt: 0, last: null, quickest: Infinity, heldSince: 0, offSince: 0 };
    this.lines.set(screen, line);
    const mine = () => this.lines.get(screen) === line;
    ch.onmessage = (e) => {
      if (!mine() || typeof e.data !== "string") return;
      try {
        this.told_(line, JSON.parse(e.data) as KeeperSays);
      } catch {}
    };
    ch.onopen = () => this.tell();
    ch.onclose = () => mine() && this.drop(line);
    pc.onconnectionstatechange = () => pc.connectionState === "failed" && mine() && this.drop(line);
    this.tick ??= setInterval(() => {
      for (const l of this.lines.values())
        if (l.playing && Date.now() - l.heardAt > QUIET_MS) {
          l.playing = null;
          this.tell();
        }
    }, 1000);
    try {
      await pc.setLocalDescription();
      const sdp = await whole(pc, (candidate) => mine() && this.send({ type: "ice", to: screen, call: line.call, candidate }));
      if (mine()) this.send({ type: "line-offer", to: screen, call: line.call, sdp });
    } catch {
      if (mine()) this.drop(line);
    }
  }

  private told_(line: Line, m: KeeperSays) {
    if ("get" in m) return void this.copy(line, m.get, m.key, Number(m.from) || 0);
    if ("have" in m) {
      line.have = m.have;
      line.cant = m.cant;
      return this.tell();
    }
    if ("ended" in m) return this.over(m.ended, line.screen);
    if (!("at" in m)) return;
    const now = Date.now();
    line.heardAt = now;
    if (line.playing !== m.at.id || line.ended !== m.at.ended) {
      line.playing = m.at.id;
      line.ended = m.at.ended;
      this.tell();
    }
    // A page opened before it said when: taken as just now.
    const took = now - (Number(m.sent) || now);
    line.quickest = Math.min(line.quickest, took);
    const late = took - line.quickest;
    if (late > HELD_UP_MS) {
      line.heldSince ||= now;
      if (now - line.heldSince < NEW_CLOCK_MS) return;
      line.quickest = took;
    }
    line.heldSince = 0;
    const s = moving(m.at) && late <= HELD_UP_MS ? { ...m.at, time: m.at.time + late / 1000 } : m.at;
    line.last = { s, at: now };
    if (this.lead(s.id) === line) this.onStatus?.(s, line.screen);
  }

  private async copy(line: Line, video: string, key: string, from: number) {
    const turn = ++line.turn;
    const file = this.file(video);
    const on = () => line.turn === turn && line.ch.readyState === "open";
    // Not that file any more: what there is now is said again.
    if (!file || fileKey(file) !== key || from > file.size) return this.say(true);
    line.going = { video, percent: 0 };
    try {
      // Whatever was still on its way from the last request isn't part of this one.
      line.ch.send(JSON.stringify({ start: video, key, from } satisfies SenderSays));
      for (let at = from; at < file.size && on(); ) {
        while (this.busy() && on()) await new Promise((r) => setTimeout(r, 500));
        const wait = this.free - performance.now();
        if (wait > 0) {
          await new Promise((r) => setTimeout(r, wait));
          continue;
        }
        const block = await file.slice(at, at + BLOCK).arrayBuffer();
        for (let i = 0; i < block.byteLength && on(); i += PIECE) {
          if (line.ch.bufferedAmount > QUEUE) await this.room(line.ch);
          if (on()) line.ch.send(block.slice(i, i + PIECE));
        }
        at += block.byteLength;
        this.free = nextTurn(this.free, performance.now(), block.byteLength);
        const percent = Math.min(99, Math.floor((at / file.size) * 100));
        if (on() && line.going.percent !== percent) {
          line.going = { video, percent };
          this.tell();
        }
      }
      if (on()) line.ch.send(JSON.stringify({ done: video } satisfies SenderSays));
    } catch {
      // The file was moved, or the line went: it plays live, or is asked for again.
    }
    if (line.turn === turn) line.going = null;
    this.tell();
  }

  /** Room in the queue, or the line gone. */
  private room(ch: RTCDataChannel) {
    return new Promise<void>((done) => {
      const end = () => {
        ch.removeEventListener("bufferedamountlow", end);
        ch.removeEventListener("close", end);
        done();
      };
      ch.addEventListener("bufferedamountlow", end);
      ch.addEventListener("close", end);
    });
  }

  private drop(line: Line) {
    line.turn++;
    line.pc.close();
    if (this.lines.get(line.screen) === line) this.lines.delete(line.screen);
    this.tell();
  }

  /** To the panel, a few times a second at most. */
  private tell() {
    this.told ??= setTimeout(() => {
      this.told = null;
      // Not one still being reached: on another network it never is.
      this.onChange?.([...this.lines.values()].filter((l) => l.ch.readyState === "open").map(({ screen, label, have, cant, going, playing, ended }) => ({ screen, label, have, cant, going, playing, ended })));
    }, 250);
  }
}
