"use client";

import type { KeeperSays, SenderSays } from "./copy-sender";
import { addresses, playingLive, whole, type FromConsole, type FromOutput, type VideoCopy } from "./link-video";
import { hasFile, onFileReport, provideFile, requestFile, runControl, setQuiet, withdrawFile } from "./local-video";

// Videos sent ahead to this output, its own side (the console's, and why:
// copy-sender.ts). A copy, once whole and seen to play here, is handed to the
// page's own player (local-video.ts), as a projector's is by its console.
// Kept in this page only: closed or reloaded, it's gone.

/** All copies together: more, and the oldest not wanted now go. One bigger than this plays live. */
export const KEEP_BYTES = 1024 * 1024 * 1024;
/** Parts this big are put away together, out of the page's own memory. */
const PUT_AWAY = 8 * 1024 * 1024;
/** How long a console in this same browser has to hand the file over itself. */
const HERE_MS = 1_000;
/** Between tries for a line: another network never answers, so less and less often. */
const TRIES = [3_000, 5_000, 15_000, 60_000, 300_000];
/** A line cut for this long is opened again. */
const CUT_MS = 4_000;
/** A video this browser hasn't shown a picture of by then can't be played from a copy. */
const PROOF_MS = 8_000;
/** A copy that reported itself this recently is on screen, and isn't cleared for room. */
const UP_MS = 5_000;
/** An ending the console may have missed is said again for this long. */
const OVER_MS = 20_000;

interface Part {
  key: string;
  got: number;
  blobs: Blob[];
  loose: ArrayBuffer[];
  looseBytes: number;
}

/** What to let go so another copy fits: the oldest that aren't wanted now. */
export function makeRoom(kept: { video: string; size: number }[], wanted: string[], size: number, most = KEEP_BYTES): string[] | null {
  let total = kept.reduce((n, k) => n + k.size, 0) + size;
  const go: string[] = [];
  for (const k of kept) {
    if (total <= most) break;
    if (wanted.includes(k.video)) continue;
    go.push(k.video);
    total -= k.size;
  }
  return total <= most ? go : null;
}

/** Whether this browser plays the file: one picture of it drawn. */
function plays(file: File): Promise<boolean> {
  return new Promise((done) => {
    const v = document.createElement("video");
    const url = URL.createObjectURL(file);
    const end = (ok: boolean) => {
      clearTimeout(t);
      v.removeAttribute("src");
      v.load();
      URL.revokeObjectURL(url);
      done(ok);
    };
    const t = setTimeout(() => end(false), PROOF_MS);
    v.muted = true;
    v.preload = "auto";
    v.onloadeddata = () => end(v.videoWidth > 0);
    v.onerror = () => end(false);
    v.src = url;
  });
}

export class CopyKeeper {
  private desk = "";
  private files: VideoCopy[] = [];
  private kept = new Map<string, { key: string; size: number }>();
  /** By video and file: one it couldn't play, or too big. */
  private cant = new Set<string>();
  private part: (Part & { video: string }) | null = null;
  /** The bytes coming in are the ones asked for last, not left over from before. */
  private flowing = false;
  private sound = true;
  /** The copy on screen now, and when it last said so. */
  private up = { video: "", at: 0 };
  /** One that played to its end, until something else plays. */
  private over: { video: string; at: number } | null = null;
  private pc: RTCPeerConnection | null = null;
  private ch: RTCDataChannel | null = null;
  private theirs: ReturnType<typeof addresses> | null = null;
  private call = "";
  private tries = 0;
  private next: ReturnType<typeof setTimeout> | null = null;
  private here: ReturnType<typeof setTimeout> | null = null;
  private closed = false;
  private quietReports: () => void;

  constructor(
    private screen: string,
    private label: string,
    private send: (m: FromOutput) => void,
  ) {
    this.quietReports = onFileReport((r) => {
      if ("failed" in r) return this.refuse(r.failed);
      const id = "ended" in r ? r.ended : r.at.id;
      if (!this.kept.has(id)) return;
      this.up = { video: id, at: Date.now() };
      if (!("ended" in r)) {
        this.say({ at: r.at, sent: Date.now() });
        if (!r.at.ended) this.over = null;
        return;
      }
      this.say(r);
      // That it ended may bring up the next slide: said the other way as well,
      // and once more if the line was cut just then. The console minds it once.
      this.over = { video: id, at: Date.now() };
      this.send({ type: "ended", screen: this.screen, video: id });
    });
  }

  /** Open and listening: any console with videos says which. */
  hello() {
    if (!this.closed && typeof RTCPeerConnection !== "undefined") this.send({ type: "hello", screen: this.screen });
  }

  heard(m: FromConsole) {
    if (this.closed || !m) return;
    if (m.type === "copies") return this.told(m);
    if (m.type === "control") return void (this.kept.has(m.video) && runControl(m.video, { action: m.action }));
    if (m.type === "ice") return void (m.to === this.screen && m.call === this.call && this.theirs?.take(m.candidate));
    if (m.type === "line-offer" && m.to === this.screen) void this.answer(m);
  }

  close() {
    this.closed = true;
    this.quietReports();
    if (this.next) clearTimeout(this.next);
    if (this.here) clearTimeout(this.here);
    this.hangUp();
    for (const id of this.kept.keys()) withdrawFile(id);
    this.kept.clear();
  }

  private told(m: Extract<FromConsole, { type: "copies" }>) {
    if (!Array.isArray(m.files) || typeof m.desk !== "string") return;
    const files = m.files.filter((f) => typeof f?.video === "string" && typeof f.key === "string" && f.size > 0).slice(0, 30);
    this.sound = m.sound !== false;
    this.hush();
    if (this.desk !== m.desk) this.hangUp();
    this.desk = m.desk;
    this.files = files;
    // A slide's file was changed: its old copy goes.
    for (const f of files) if (this.kept.get(f.video) && this.kept.get(f.video)!.key !== f.key) this.forget(f.video);
    this.tries = 0;
    if (this.ch?.readyState === "open") {
      this.report();
      return this.want();
    }
    // The console may be in this very browser (the projector on its second
    // screen): then it hands the file over itself, and there's nothing to copy.
    if (this.here) clearTimeout(this.here);
    for (const f of files) if (!hasFile(f.video)) requestFile(f.video);
    this.here = setTimeout(() => {
      this.here = null;
      if (files.some((f) => hasFile(f.video) && !this.kept.has(f.video))) return;
      this.dial();
    }, HERE_MS);
  }

  private dial() {
    if (this.closed || this.ch?.readyState === "open" || !this.files.length) return;
    this.hangUp();
    this.send({ type: "line", screen: this.screen, label: this.label, desk: this.desk });
    if (this.next) clearTimeout(this.next);
    this.next = setTimeout(() => this.dial(), 5_000 + TRIES[Math.min(this.tries++, TRIES.length - 1)]);
  }

  private hangUp() {
    this.flowing = false;
    this.call = "";
    this.theirs = null;
    this.ch = null;
    this.pc?.close();
    this.pc = null;
  }

  private async answer(m: Extract<FromConsole, { type: "line-offer" }>) {
    this.hangUp();
    const pc = new RTCPeerConnection({ iceServers: [] });
    this.pc = pc;
    this.call = m.call;
    this.theirs = addresses(pc);
    const mine = () => this.pc === pc;
    const cut = () => {
      if (!mine()) return;
      this.hangUp();
      this.tries = 0;
      if (this.next) clearTimeout(this.next);
      this.next = setTimeout(() => this.dial(), 1_000);
    };
    pc.ondatachannel = ({ channel }) => {
      channel.binaryType = "arraybuffer";
      channel.onopen = () => {
        if (!mine()) return;
        this.ch = channel;
        this.tries = 0;
        if (this.next) clearTimeout(this.next);
        this.report();
        if (this.over && Date.now() - this.over.at < OVER_MS) this.say({ ended: this.over.video });
        this.want();
      };
      channel.onmessage = (e) => mine() && this.got(e.data as ArrayBuffer | string);
      channel.onclose = cut;
      if (channel.readyState === "open") channel.onopen(new Event("open"));
    };
    let slow: ReturnType<typeof setTimeout> | undefined;
    pc.onconnectionstatechange = () => {
      clearTimeout(slow);
      if (pc.connectionState === "failed") cut();
      else if (pc.connectionState === "disconnected") slow = setTimeout(cut, CUT_MS);
    };
    try {
      await pc.setRemoteDescription({ type: "offer", sdp: m.sdp });
      this.theirs?.ready();
      await pc.setLocalDescription();
      const sdp = await whole(pc, (candidate) => mine() && this.send({ type: "ice", screen: this.screen, call: m.call, candidate }));
      if (mine()) this.send({ type: "answer", screen: this.screen, call: m.call, sdp });
    } catch {
      if (mine()) this.hangUp();
    }
  }

  private say(m: KeeperSays) {
    if (this.ch?.readyState === "open") this.ch.send(JSON.stringify(m));
  }

  private report() {
    this.say({ have: [...this.kept.keys()], cant: this.files.filter((f) => this.cant.has(f.video + f.key)).map((f) => f.video) });
  }

  /** Asks for the next one that's missing, where it left off if the line was cut. */
  private want() {
    // One still coming in that's still wanted is finished first.
    if (this.part && this.flowing && this.files.some((f) => f.video === this.part!.video && f.key === this.part!.key)) return;
    this.flowing = false;
    const up = Date.now() - this.up.at < UP_MS ? [this.up.video] : [];
    for (const f of this.files) {
      if (this.kept.has(f.video) || this.cant.has(f.video + f.key)) continue;
      const kept = [...this.kept].map(([video, k]) => ({ video, size: k.size }));
      const go = makeRoom(kept, [...this.files.map((x) => x.video), ...up], f.size);
      if (!go) {
        this.cant.add(f.video + f.key);
        this.report();
        continue;
      }
      go.forEach((id) => this.forget(id));
      const resume = this.part?.video === f.video && this.part.key === f.key;
      if (!resume) this.part = { video: f.video, key: f.key, got: 0, blobs: [], loose: [], looseBytes: 0 };
      return this.say({ get: f.video, key: f.key, from: this.part!.got });
    }
    this.part = null;
  }

  private got(data: ArrayBuffer | string) {
    const p = this.part;
    if (typeof data !== "string") {
      if (!p || !this.flowing) return;
      p.loose.push(data);
      p.looseBytes += data.byteLength;
      p.got += data.byteLength;
      if (p.looseBytes >= PUT_AWAY) this.putAway(p);
      return;
    }
    let m: SenderSays;
    try {
      m = JSON.parse(data) as SenderSays;
    } catch {
      return;
    }
    if ("control" in m) return void (this.kept.has(m.control) && runControl(m.control, { action: m.action }));
    if ("seek" in m) return void (this.kept.has(m.seek) && runControl(m.seek, { to: { time: m.time, paused: m.paused } }));
    if ("start" in m) {
      this.flowing = p?.video === m.start && p.key === m.key && p.got === m.from;
      return;
    }
    if ("done" in m && this.flowing && p?.video === m.done) void this.finish(p);
  }

  private putAway(p: Part) {
    if (!p.loose.length) return;
    p.blobs.push(new Blob(p.loose));
    p.loose = [];
    p.looseBytes = 0;
  }

  private async finish(p: Part & { video: string }) {
    const f = this.files.find((x) => x.video === p.video && x.key === p.key);
    this.part = null;
    this.flowing = false;
    if (f && p.got === f.size) {
      this.putAway(p);
      const file = new File(p.blobs, "video", { type: f.mime });
      if (await plays(file)) {
        if (this.closed) return;
        this.kept.set(f.video, { key: f.key, size: f.size });
        this.hush();
        // Playing live at this moment: it isn't started again from the top, the copy is for next time.
        playingLive(f.video, () => !this.closed && this.kept.get(f.video)?.key === f.key && provideFile(f.video, file));
      } else this.cant.add(f.video + f.key);
      this.report();
    }
    this.want();
  }

  /** The links' sound switch: copies only. A file handed over in this browser is the projector's, and the hall hears it. */
  private hush() {
    setQuiet(this.sound ? [] : [...this.kept.keys()]);
  }

  private forget(video: string) {
    if (this.kept.delete(video)) withdrawFile(video);
  }

  /** A copy that stopped playing: it goes, and the slide is played live. */
  private refuse(video: string) {
    const k = this.kept.get(video);
    if (!k) return;
    this.cant.add(video + k.key);
    this.forget(video);
    this.report();
  }
}
