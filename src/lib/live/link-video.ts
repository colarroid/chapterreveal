"use client";

import type { VideoEnd } from "@/lib/slides/local-video";
import type { VideoAction, VideoStatus } from "./local-video";
import { cleanStun, NO_ROUTE, ROUTE_TTL_S, type VideoRoute } from "./video-route";

// A video played from the computer (local-video.ts), on the output links too:
// vMix, OBS or a browser on another computer, which can't have the file.
// The Slides console plays it once more, silent and unseen, and sends its
// picture and sound straight to each of them over the church's own network
// (WebRTC, with no server in between), or over the internet when they're on
// different ones (video-route.ts): nothing is uploaded or stored.
//
// They find each other over the channels they already share: an output with
// a video to show and no file asks on the receipts channel (the only place
// an output may send, migration 0049); the console with the file answers on
// the screen's channel (only the church's members may send there).

export const VIDEO_EVENT = "video";

/** From an output, on the receipts channel. */
export type FromOutput =
  | { type: "ask"; screen: string; label: string; video: string }
  | { type: "answer"; screen: string; call: string; sdp: string }
  | { type: "ice"; screen: string; call: string; candidate: RTCIceCandidateInit }
  | { type: "bye"; screen: string; call: string }
  // Copies sent ahead (copy-keeper.ts): it's open; it wants a line to that console; a copy played to its end.
  | { type: "hello"; screen: string }
  | { type: "line"; screen: string; label: string; desk: string }
  | { type: "ended"; screen: string; video: string };
/** From the console, on the screen's channel. */
interface Offer {
  type: "offer";
  to: string;
  video: string;
  call: string;
  sdp: string;
  /** Where the output can find its own address on the internet (video-route.ts). */
  stun?: string[];
}
/** A video for the outputs to have ready (copy-sender.ts). */
export interface VideoCopy {
  video: string;
  /** Tells its file from another one put on the same slide. */
  key: string;
  size: number;
  mime: string;
}
export type FromConsole =
  | Offer
  | { type: "ice"; to: string; call: string; candidate: RTCIceCandidateInit }
  | { type: "copies"; desk: string; files: VideoCopy[]; sound: boolean }
  | { type: "line-offer"; to: string; call: string; sdp: string }
  | { type: "control"; video: string; action: VideoAction };
/** Down the connection itself, once it's up: the video ended and the slide goes to black. */
interface Cue {
  black: boolean;
}

/** An output that asked for the video, for the console's panel. */
export interface LinkViewer {
  screen: string;
  label: string;
  state: "connecting" | "on" | "failed";
  /** It's on another network: sent over the internet. */
  far: boolean;
}

/** Outputs sent to at once: each is its own work for this computer. */
export const MAX_VIEWERS = 3;
/** Sent no bigger than this: HD, and light enough for a media desk's laptop. */
const MAX_WIDTH = 1280;
const MAX_HEIGHT = 720;
const VIDEO_BITS = 5_000_000;
/** Over the internet: kinder to the church's data and a slow line. */
const FAR_BITS = 2_500_000;
/** How often each connection's way is looked at: it can move from one to the other. */
const LOOK_MS = 4_000;
/** The way over the internet is waited for this long, if it isn't known yet. */
const ROUTE_MS = 1_500;
/** An output not connected after this long can't reach this computer. */
const CONNECT_MS = 10_000;
/** Without a projector, the video waits this long at its start for the first output, so none of it is missed. */
const WAIT_MS = 2_500;
/** The projector has spoken this recently: it leads, and this follows. */
const LEADER_MS = 1_500;
/** This far from the projector: put right (rarely, as each time is a small jump). */
const DRIFT_S = 0.4;
/** A connection broken for this long isn't coming back by itself (a page closed, a cable out). */
const BROKEN_MS = 3_000;
/** An output that failed and has stopped asking is gone. */
const GONE_MS = 10_000;
/** How long an output waits for the file in its own browser before asking the network. */
const FILE_FIRST_MS = 300;
const ASK_MS = 2_000;
/** A slide's fade out, before the connection goes. */
const FADE_MS = 300;

/** How much smaller to send a picture this size (1: as it is). */
export const shrink = (width: number, height: number) => Math.max(1, width / MAX_WIDTH, height / MAX_HEIGHT);

/**
 * An answer asking for music-quality stereo sound (WebRTC's own default is
 * for speech, in mono) and a clear picture from the first second, rather
 * than one that starts blurred and sharpens.
 */
export function tuneSdp(sdp: string): string {
  const lines = sdp.split("\r\n");
  const add = (codec: RegExp, extra: string) => {
    for (const line of [...lines]) {
      const id = line.match(/^a=rtpmap:(\d+) (\S+)/);
      if (!id || !codec.test(id[2])) continue;
      const at = lines.findIndex((l) => l.startsWith(`a=fmtp:${id[1]} `));
      if (at >= 0) lines[at] += `;${extra}`;
      else lines.splice(lines.indexOf(line) + 1, 0, `a=fmtp:${id[1]} ${extra}`);
    }
  };
  add(/^opus\//i, "stereo=1;sprop-stereo=1;maxaveragebitrate=160000");
  add(/^(VP8|VP9|H264|AV1)\//i, "x-google-start-bitrate=2500");
  return lines.join("\r\n");
}

/**
 * Whether a connection goes over the internet: through a relay, or by an
 * address found out there. Null: not settled yet. A screen on the same
 * network behind a VPN shows as "prflx" from this side: that's still direct.
 */
export function isFar(stats: { id: string; type: string; [k: string]: unknown }[]): boolean | null {
  const chosen = stats.find((s) => s.type === "transport")?.selectedCandidatePairId;
  const pair = stats.find((s) => s.id === chosen);
  if (!pair) return null;
  return [pair.localCandidateId, pair.remoteCandidateId].some((id) => ["relay", "srflx"].includes(String(stats.find((s) => s.id === id)?.candidateType)));
}

/** Whether to jump to where the projector is: far enough off, and not just after another jump. */
export const shouldJump = (mine: number, projector: number, sinceJump: number) => Math.abs(mine - projector) > DRIFT_S && sinceJump > 2_000;

/**
 * The description with this computer's own addresses in it, found in moments.
 * Those that take longer (the way over the internet) follow one by one,
 * through `late`, so a screen on the same network never waits for them.
 */
export function whole(pc: RTCPeerConnection, late: (c: RTCIceCandidateInit) => void): Promise<string> {
  return new Promise((done) => {
    let sent = false;
    let quiet: ReturnType<typeof setTimeout> | undefined;
    const go = () => {
      if (sent) return;
      sent = true;
      clearTimeout(most);
      clearTimeout(quiet);
      done(pc.localDescription?.sdp ?? "");
    };
    const most = setTimeout(go, 1500);
    const settle = (ms: number) => {
      clearTimeout(quiet);
      quiet = setTimeout(go, ms);
    };
    pc.addEventListener("icecandidate", (e) => {
      if (!sent) settle(e.candidate ? 100 : 0);
      else if (e.candidate) late(e.candidate.toJSON());
    });
    if (pc.iceGatheringState === "complete") go();
    else if (/^a=candidate:/m.test(pc.localDescription?.sdp ?? "")) settle(100);
  });
}

/** Takes the other end's later addresses, holding any that come before its description. */
export function addresses(pc: RTCPeerConnection) {
  const early: RTCIceCandidateInit[] = [];
  const add = (c: RTCIceCandidateInit) => void pc.addIceCandidate(c).catch(() => {});
  return {
    take: (c: RTCIceCandidateInit) => {
      if (!c || typeof c.candidate !== "string") return;
      if (pc.remoteDescription) add(c);
      else if (early.length < 30) early.push(c);
    },
    ready: () => early.splice(0).forEach(add),
  };
}

// ---- The way over the internet ----

let route: { got: VideoRoute; until: number } | null = null;
let asking: Promise<VideoRoute> | null = null;
const routeChanged = new Set<() => void>();
/** Whether an output on another network can be reached at all, for the panel. */
export const hasBackup = () => !!route?.got.servers.length;
export const hearBackup = (f: () => void) => {
  routeChanged.add(f);
  return () => void routeChanged.delete(f);
};

/** The relay's short-lived password, kept until an hour before it ends. */
function findRoute(): Promise<VideoRoute> {
  if (route && Date.now() < route.until) return Promise.resolve(route.got);
  asking ??= fetch("/api/video-route", { method: "POST" })
    .then((r) => (r.ok ? (r.json() as Promise<VideoRoute>) : null))
    .catch(() => null)
    .then((got) => {
      asking = null;
      // None: asked again in a while, not before every video.
      const some = !!got?.servers?.length;
      route = { got: some ? got! : NO_ROUTE, until: Date.now() + (some ? (ROUTE_TTL_S - 3600) * 1000 : 60_000) };
      for (const f of routeChanged) f();
      return route.got;
    });
  return asking;
}

/** Chrome and Edge can send a video they play; Safari can't. */
export const canSend = () => typeof RTCPeerConnection !== "undefined" && typeof HTMLVideoElement !== "undefined" && "captureStream" in HTMLVideoElement.prototype;

// ---- The console's side ------------------------------------------------------------

interface OnAir {
  id: string;
  muted: boolean;
  end: VideoEnd;
}

interface Viewer extends LinkViewer {
  call: string;
  pc: RTCPeerConnection;
  cues: RTCDataChannel;
  senders: RTCRtpSender[];
  timer: ReturnType<typeof setTimeout>;
  /** Being connected now (a second try still shows as failed until it works). */
  busy: boolean;
  askedAt: number;
  theirs: ReturnType<typeof addresses>;
}

export class LinkVideoSender {
  onViewers?: (v: LinkViewer[]) => void;
  /** Where it's up to and that it ended, when no projector is there to say so. */
  onStatus?: (s: VideoStatus) => void;
  onEnded?: (id: string) => void;
  private air: OnAir | null = null;
  private video: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private ready: Promise<void> = Promise.resolve();
  private viewers = new Map<string, Viewer>();
  private leader: { s: VideoStatus; at: number } | null = null;
  private jumpedAt = 0;
  private commandAt = 0;
  private sound = true;
  private tick: ReturnType<typeof setInterval> | null = null;

  constructor(
    private file: (id: string) => File | undefined,
    private send: (m: FromConsole) => void,
  ) {}

  /** Finds the way over the internet ahead of the video, so nothing waits for it. */
  prepare() {
    if (canSend()) void findRoute();
  }

  /** The video slide on screen now, or none. */
  show(next: OnAir | null) {
    if (next && this.air?.id === next.id) {
      this.air = next;
      this.applySound();
      return;
    }
    this.stop();
    this.air = next;
  }

  /** The links' sound, apart from the projector's (a desk may already feed the stream). */
  setSound(on: boolean) {
    this.sound = on;
    this.applySound();
  }

  control(id: string, action?: VideoAction) {
    const v = this.video;
    if (!v || !action || this.air?.id !== id) return;
    this.commandAt = Date.now();
    if (action === "pause") return v.pause();
    if (action === "restart" || v.ended) v.currentTime = 0;
    this.cue(false);
    void v.play().catch(() => {});
  }

  /** The projector's word on where it's up to: this keeps with it. */
  follow(s: VideoStatus) {
    if (this.air?.id !== s.id) return;
    this.leader = { s, at: Date.now() };
    const v = this.video;
    // Just told to play or pause: the projector's last word may be from before that.
    if (!v || !v.duration || s.ended || v.ended || Date.now() - this.commandAt < 700) return;
    if (s.paused !== v.paused) {
      if (s.paused) v.pause();
      else void v.play().catch(() => {});
    }
    if (shouldJump(v.currentTime, s.time, Date.now() - this.jumpedAt)) {
      this.jumpedAt = Date.now();
      v.currentTime = s.time;
    }
  }

  async heard(m: FromOutput) {
    if (!m || typeof m.screen !== "string") return;
    // Only the connection it means: it may have asked for the next video already.
    if (m.type === "bye") return void (this.viewers.get(m.screen)?.call === m.call && this.drop(m.screen));
    if (m.type === "answer") {
      const viewer = this.viewers.get(m.screen);
      if (!viewer || viewer.call !== m.call || viewer.pc.signalingState !== "have-local-offer") return;
      await viewer.pc.setRemoteDescription({ type: "answer", sdp: m.sdp }).then(viewer.theirs.ready, () => this.failed(viewer));
      return;
    }
    if (m.type === "ice") {
      const viewer = this.viewers.get(m.screen);
      if (viewer?.call === m.call) viewer.theirs.take(m.candidate);
      return;
    }
    if (m.type !== "ask" || !this.air || m.video !== this.air.id || !canSend()) return;
    const file = this.file(m.video);
    if (!file) return;
    const was = this.viewers.get(m.screen);
    // Already being connected: its next question crossed with the answer.
    if (was) was.askedAt = Date.now();
    if (was?.busy) return;
    if (!was && this.viewers.size >= MAX_VIEWERS) {
      // One that can't be reached makes room.
      const lost = [...this.viewers.values()].find((x) => x.state === "failed");
      if (!lost) return;
      this.drop(lost.screen);
    }
    await this.connect(m.screen, String(m.label || "Screen").slice(0, 60), m.video, file);
  }

  close() {
    this.stop();
    this.air = null;
  }

  // ---- One player for every output ----

  private play(file: File) {
    if (this.video) return;
    const v = document.createElement("video");
    // Silent here only: what's sent is taken before the volume.
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.src = URL.createObjectURL(file);
    this.video = v;
    this.ready = new Promise<void>((done) => {
      v.addEventListener("loadeddata", () => done(), { once: true });
      v.addEventListener("error", () => done(), { once: true });
    }).then(() => {
      if (this.video !== v || v.error) return;
      const stream = (v as HTMLVideoElement & { captureStream(): MediaStream }).captureStream();
      this.stream = stream;
      // Played again after its end, the browser gives new tracks: every output moves over to them.
      stream.addEventListener("addtrack", (e) => {
        for (const viewer of this.viewers.values()) void viewer.senders.find((s) => s.track?.kind === e.track.kind)?.replaceTrack(e.track);
        this.applySound();
      });
      this.begin(v);
    });
    v.addEventListener("ended", () => {
      const air = this.air;
      if (this.video !== v || !air) return;
      if (air.end === "black") this.cue(true);
      else if (air.end === "next" && !this.led()) this.onEnded?.(air.id);
    });
    let looked = Date.now();
    this.tick = setInterval(() => {
      if (Date.now() - looked > LOOK_MS) {
        looked = Date.now();
        for (const x of this.viewers.values()) void this.look(x);
      }
      for (const x of [...this.viewers.values()]) if (x.state === "failed" && !x.busy && Date.now() - x.askedAt > GONE_MS) this.drop(x.screen);
      if (this.air && !this.led()) this.onStatus?.({ id: this.air.id, time: v.currentTime, duration: Number.isFinite(v.duration) ? v.duration : 0, paused: v.paused, ended: v.ended });
    }, 250);
  }

  /** With the projector going, from where it is; on its own, from the start once the first output is there to see it. */
  private begin(v: HTMLVideoElement) {
    if (this.led()) {
      const { s, at } = this.leader!;
      v.currentTime = s.time + (s.paused ? 0 : (Date.now() - at) / 1000);
      if (!s.paused) void v.play().catch(() => {});
      return;
    }
    const told = this.commandAt;
    const start = () => {
      clearTimeout(t);
      this.started = null;
      if (this.video === v && this.commandAt === told) void v.play().catch(() => {});
    };
    const t = setTimeout(start, WAIT_MS);
    this.started = start;
  }
  private started: (() => void) | null = null;

  /** An output is being sent a video, or about to be. */
  busy() {
    return [...this.viewers.values()].some((v) => v.state !== "failed");
  }

  /** Something here already says where the video is up to: the projector, or this one's own player. */
  speaks() {
    return this.led() || !!this.video;
  }

  private led() {
    return !!this.leader && this.leader.s.id === this.air?.id && Date.now() - this.leader.at < LEADER_MS;
  }

  private applySound() {
    const on = this.sound && !this.air?.muted;
    for (const t of this.stream?.getAudioTracks() ?? []) t.enabled = on;
  }

  private black = false;
  private cue(black: boolean) {
    this.black = black;
    for (const v of this.viewers.values()) if (v.cues.readyState === "open") v.cues.send(JSON.stringify({ black } satisfies Cue));
  }

  private async connect(screen: string, label: string, video: string, file: File) {
    const again = this.viewers.get(screen)?.state === "failed";
    this.drop(screen, false);
    const way = await Promise.race([findRoute(), new Promise<VideoRoute>((r) => setTimeout(() => r(NO_ROUTE), ROUTE_MS))]);
    // Meanwhile: the slide changed, or it asked again.
    if (this.air?.id !== video || this.viewers.has(screen)) return;
    const pc = new RTCPeerConnection({ iceServers: way.servers });
    const viewer: Viewer = { screen, label, state: again ? "failed" : "connecting", far: false, busy: true, askedAt: Date.now(), theirs: addresses(pc), call: crypto.randomUUID(), pc, cues: pc.createDataChannel("cues"), senders: [], timer: setTimeout(() => this.failed(viewer), CONNECT_MS) };
    this.viewers.set(screen, viewer);
    this.tell();
    this.play(file);
    await this.ready;
    const v = this.video;
    const current = () => this.viewers.get(screen) === viewer;
    if (!current() || !v || !this.stream) return void (current() && this.failed(viewer));
    // Over already (it stays on its last frame): a last moment played again, for this output to have it.
    if (v.ended) {
      v.currentTime = Math.max(0, v.duration - 0.2);
      await v.play().catch(() => {});
      if (!current()) return;
    }
    viewer.cues.onopen = () => this.cue(this.black);
    // Closed at its end (reloaded, or shut).
    viewer.cues.onclose = () => current() && viewer.state === "on" && this.drop(screen);
    pc.onconnectionstatechange = () => {
      if (!current()) return;
      clearTimeout(viewer.timer);
      if (pc.connectionState === "connected") {
        viewer.state = "on";
        viewer.busy = false;
        this.tell();
        void this.look(viewer);
        this.started?.();
        // Paused: no new frames come by themselves, so the one it's on is drawn again.
        if (v.paused) v.currentTime = v.currentTime;
      } else if (viewer.busy) {
        if (pc.connectionState === "failed") this.failed(viewer);
        else viewer.timer = setTimeout(() => this.failed(viewer), CONNECT_MS);
      } else {
        // It was playing there: gone, unless it's back in a moment. A page still open asks again.
        viewer.timer = setTimeout(() => this.drop(screen), BROKEN_MS);
      }
    };
    this.applySound();
    try {
      for (const track of this.stream.getTracks()) {
        if (track.kind === "video") track.contentHint = "motion";
        const sender = pc.addTrack(track, this.stream);
        viewer.senders.push(sender);
      }
      await pc.setLocalDescription();
      for (const s of viewer.senders) {
        if (s.track?.kind !== "video") continue;
        const p = s.getParameters();
        for (const e of p.encodings) Object.assign(e, { maxBitrate: way.servers.length ? FAR_BITS : VIDEO_BITS, maxFramerate: 30, scaleResolutionDownBy: shrink(v.videoWidth, v.videoHeight) });
        await s.setParameters(p).catch(() => {});
      }
      const sdp = await whole(pc, (candidate) => current() && this.send({ type: "ice", to: screen, call: viewer.call, candidate }));
      if (current() && this.air) this.send({ type: "offer", to: screen, video: this.air.id, call: viewer.call, sdp, stun: way.stun });
    } catch {
      this.failed(viewer);
    }
  }

  /** Which way it goes: over the internet it's sent lighter, and said in the panel. */
  private async look(viewer: Viewer) {
    if (viewer.state !== "on") return;
    const stats = await viewer.pc.getStats().catch(() => null);
    if (!stats || this.viewers.get(viewer.screen) !== viewer) return;
    const far = isFar([...stats.values()]);
    if (far === null) return;
    for (const s of viewer.senders) {
      const p = s.track?.kind === "video" ? s.getParameters() : null;
      const bits = far ? FAR_BITS : VIDEO_BITS;
      if (!p?.encodings?.length || p.encodings[0].maxBitrate === bits) continue;
      p.encodings[0].maxBitrate = bits;
      await s.setParameters(p).catch(() => {});
    }
    if (viewer.far === far) return;
    viewer.far = far;
    this.tell();
  }

  /** It couldn't be reached: said in the panel, and tried again when it asks again. */
  private failed(viewer: Viewer) {
    if (this.viewers.get(viewer.screen) !== viewer) return;
    clearTimeout(viewer.timer);
    viewer.pc.close();
    viewer.state = "failed";
    viewer.busy = false;
    // It asks again within a moment if it's still there: counted from now.
    viewer.askedAt = Date.now();
    // Nothing to wait for: it plays for whoever else is there.
    this.started?.();
    this.tell();
  }

  private drop(screen: string, tell = true) {
    const viewer = this.viewers.get(screen);
    if (!viewer) return;
    clearTimeout(viewer.timer);
    viewer.pc.close();
    this.viewers.delete(screen);
    if (tell) this.tell();
  }

  private tell() {
    this.onViewers?.([...this.viewers.values()].map(({ screen, label, state, far }) => ({ screen, label, state, far })));
  }

  private stop() {
    if (this.tick) clearInterval(this.tick);
    this.tick = null;
    this.started = null;
    this.leader = null;
    this.black = false;
    this.commandAt = 0;
    const { video, viewers } = this;
    this.video = null;
    this.stream = null;
    this.viewers = new Map();
    video?.pause();
    if (viewers.size) this.tell();
    // A moment later: the outputs are still fading it out.
    setTimeout(() => {
      for (const v of viewers.values()) {
        clearTimeout(v.timer);
        v.pc.close();
      }
      if (video) {
        URL.revokeObjectURL(video.src);
        video.removeAttribute("src");
        video.load();
      }
    }, 400);
  }
}

// ---- The output's side --------------------------------------------------------------

interface Way {
  screen: string;
  label: string;
  send: (m: FromOutput) => void;
}
let way: Way | null = null;
const waiting = new Set<(m: FromConsole) => void>();

/** The output page's way to the consoles, while it's open. */
export function openLinkVideo(w: Way): () => void {
  way = w;
  return () => {
    if (way === w) way = null;
  };
}

/** A console's word on the screen's channel. */
export function hearLinkVideo(m: FromConsole) {
  if ((m?.type === "offer" || m?.type === "ice") && m.to === way?.screen) for (const f of waiting) f(m);
}

/** The videos playing live here now, and what waits for each to be over. */
const live = new Map<string, number>();
const after = new Map<string, () => void>();
/** Does it now, or once the video isn't playing live here any more. */
export function playingLive(video: string, then: () => void) {
  if (live.has(video)) after.set(video, then);
  else then();
}

/**
 * Asks the consoles for a video this window has no file for, until it comes,
 * and again if it's lost. `on` gets its picture and sound (null: gone), and
 * whether the slide has gone to black at its end. Stopping, the last picture
 * stays while the slide fades out.
 */
export function watchLinkVideo(video: string, on: (s: { stream: MediaStream | null; black: boolean }) => void): () => void {
  if (typeof RTCPeerConnection === "undefined") return () => {};
  live.set(video, (live.get(video) ?? 0) + 1);
  let pc: RTCPeerConnection | null = null;
  let call = "";
  let since = 0;
  let stream: MediaStream | null = null;
  let stopped = false;
  const hangUp = () => {
    pc?.close();
    pc = null;
  };
  let theirs: ReturnType<typeof addresses> | null = null;
  const answer = async (m: Offer) => {
    if (stopped || m.video !== video) return;
    hangUp();
    const mine = new RTCPeerConnection({ iceServers: cleanStun(m.stun).map((urls) => ({ urls })) });
    pc = mine;
    theirs = addresses(mine);
    call = m.call;
    since = Date.now();
    mine.ontrack = (e) => {
      // A fifth of a second in hand, so a hiccup on the Wi-Fi isn't seen.
      if ("jitterBufferTarget" in e.receiver) (e.receiver as RTCRtpReceiver & { jitterBufferTarget: number }).jitterBufferTarget = 200;
      if (pc !== mine || stream === e.streams[0]) return;
      stream = e.streams[0] ?? null;
      on({ stream, black: false });
    };
    mine.ondatachannel = (e) => {
      e.channel.onmessage = (x) => {
        try {
          if (pc === mine) on({ stream, black: (JSON.parse(String(x.data)) as Cue).black === true });
        } catch {}
      };
    };
    mine.onconnectionstatechange = () => {
      // The last picture stays while it's asked for again.
      if (pc === mine && mine.connectionState === "failed") hangUp();
    };
    try {
      await mine.setRemoteDescription({ type: "offer", sdp: m.sdp });
      theirs?.ready();
      const a = await mine.createAnswer();
      await mine.setLocalDescription({ type: "answer", sdp: tuneSdp(a.sdp ?? "") });
      const sdp = await whole(mine, (candidate) => pc === mine && way?.send({ type: "ice", screen: way.screen, call: m.call, candidate }));
      if (pc === mine) way?.send({ type: "answer", screen: way.screen, call: m.call, sdp });
    } catch {
      if (pc === mine) hangUp();
    }
  };
  const ask = () => {
    if (pc?.connectionState === "connected") return;
    if (pc && Date.now() - since < CONNECT_MS) return;
    hangUp();
    way?.send({ type: "ask", screen: way.screen, label: way.label, video });
  };
  const bye = () => {
    hangUp();
    if (call) way?.send({ type: "bye", screen: way.screen, call });
  };
  const hear = (m: FromConsole) => {
    if (m.type === "offer") void answer(m);
    else if (m.type === "ice" && m.call === call) theirs?.take(m.candidate);
  };
  waiting.add(hear);
  // Closed or reloaded: the console stops sending at once.
  window.addEventListener("pagehide", bye);
  const first = setTimeout(ask, FILE_FIRST_MS);
  const again = setInterval(ask, ASK_MS);
  return () => {
    stopped = true;
    waiting.delete(hear);
    clearTimeout(first);
    clearInterval(again);
    window.removeEventListener("pagehide", bye);
    setTimeout(() => {
      bye();
      on({ stream: null, black: false });
      const left = (live.get(video) ?? 1) - 1;
      if (left > 0) return void live.set(video, left);
      live.delete(video);
      const then = after.get(video);
      after.delete(video);
      then?.();
    }, FADE_MS);
  };
}
