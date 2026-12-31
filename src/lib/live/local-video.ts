"use client";

import { useSyncExternalStore } from "react";
import { CopySender, type CopyState } from "./copy-sender";
import { LEADER_MS, LinkVideoSender, type FromConsole, type FromOutput, type LinkViewer } from "./link-video";

// Videos played from the computer (lib/slides/local-video.ts): the console
// hands the file to the projector window in the same browser over a
// BroadcastChannel (a File crosses as a handle to the file on disk, not a
// copy), and the projector plays it from there: nothing is uploaded, and
// it doesn't need the internet. Play, pause, restart and sound go the same
// way; the projector answers with where it's up to.
//
// Outputs on other machines (vMix, OBS, another PC) aren't in this browser
// and never get the file this way: the console sends them a copy ahead of
// time (copy-sender.ts), or plays it to them (link-video.ts).

export type VideoAction = "play" | "pause" | "restart";

export interface VideoCommand {
  action?: VideoAction;
  muted?: boolean;
  /** Brought back in step with the others. */
  to?: { time: number; paused: boolean };
}

export interface VideoStatus {
  id: string;
  time: number;
  duration: number;
  paused: boolean;
  ended: boolean;
}

type Message =
  | { type: "file"; id: string; file: File }
  | { type: "need"; id: string }
  | ({ type: "control"; id: string } & VideoCommand)
  | { type: "status"; status: VideoStatus }
  | { type: "ended"; id: string };

const channelName = (token: string) => `reedark-local-video:${token}`;

// ---- The files this window can play, by slide id ----------------------------

const files = new Map<string, { url: string; file: File }>();
const changed = new Set<() => void>();

/** Makes a file playable in this window under its slide's id. */
export function provideFile(id: string, file: File) {
  const had = files.get(id);
  if (had?.file === file) return;
  if (had) URL.revokeObjectURL(had.url);
  files.set(id, { url: URL.createObjectURL(file), file });
  for (const f of changed) f();
}

export const hasFile = (id: string) => files.has(id);

/** A copy gone (copy-keeper.ts): the slide is played live again. */
export function withdrawFile(id: string) {
  const had = files.get(id);
  if (!had) return;
  files.delete(id);
  for (const f of changed) f();
  URL.revokeObjectURL(had.url);
}

/** Copies the output links should play without sound (the panel's switch for them). */
let quiet = new Set<string>();
export function setQuiet(ids: string[]) {
  quiet = new Set(ids);
  for (const f of changed) f();
}
export const useQuiet = (id: string) =>
  useSyncExternalStore(
    subscribe,
    () => quiet.has(id),
    () => false,
  );

const subscribe = (f: () => void) => {
  changed.add(f);
  return () => changed.delete(f);
};

/** The address this window plays a slide's video from, once it has the file. */
export function useLocalVideoUrl(id: string | undefined): string | null {
  return useSyncExternalStore(
    subscribe,
    () => (id ? (files.get(id)?.url ?? null) : null),
    () => null,
  );
}

// ---- The projector's side --------------------------------------------------------

let projector: BroadcastChannel | null = null;
const controls = new Set<(m: Extract<Message, { type: "control" }>) => void>();

/** The output page listens for files and commands from consoles in this browser. */
export function listenLocalVideos(token: string): () => void {
  if (typeof BroadcastChannel === "undefined") return () => {};
  const channel = new BroadcastChannel(channelName(token));
  channel.onmessage = (e: MessageEvent<Message>) => {
    const m = e.data;
    if (m?.type === "file" && typeof m.id === "string" && m.file instanceof Blob) provideFile(m.id, m.file);
    else if (m?.type === "control" && typeof m.id === "string") for (const f of controls) f(m);
  };
  projector = channel;
  return () => {
    channel.close();
    if (projector === channel) projector = null;
  };
}

/** Asks the consoles in this browser for a video's file (a projector opened after it was offered). */
export const requestFile = (id: string) => projector?.postMessage({ type: "need", id } satisfies Message);
/** The same, for the console on another machine that sent this output its copy (copy-keeper.ts). */
type FileReport = { at: VideoStatus } | { ended: string } | { failed: string };
let reports: ((r: FileReport) => void) | null = null;
export function onFileReport(f: (r: FileReport) => void): () => void {
  reports = f;
  return () => {
    if (reports === f) reports = null;
  };
}
export const reportStatus = (status: VideoStatus) => {
  projector?.postMessage({ type: "status", status } satisfies Message);
  reports?.({ at: status });
};
export const reportEnded = (id: string) => {
  projector?.postMessage({ type: "ended", id } satisfies Message);
  reports?.({ ended: id });
};
/** The browser gave up on a video's file. */
export const reportFailed = (id: string) => reports?.({ failed: id });
/** A command for a video here, from a console on another machine. */
export const runControl = (id: string, command: VideoCommand) => {
  for (const f of controls) f({ type: "control", id, ...command });
};

/** Calls `f` with each command for this video. */
export function onControl(id: string, f: (m: VideoCommand) => void): () => void {
  const handler = (m: Extract<Message, { type: "control" }>) => m.id === id && f(m);
  controls.add(handler);
  return () => controls.delete(handler);
}

// ---- The console's side ----------------------------------------------------------

export class LocalVideoHost {
  private channel: BroadcastChannel | null;
  private files = new Map<string, File>();
  onStatus?: (s: VideoStatus) => void;
  onEnded?: (id: string) => void;
  /** The outputs it's sent to on other machines, as they come and go. */
  onViewers?: (v: LinkViewer[]) => void;
  readonly link: LinkVideoSender;
  /** The videos sent ahead to those outputs, and how far each is. */
  readonly copies: CopySender;
  onCopies?: (s: CopyState[]) => void;

  /** `send`: to the output links, on the screen's channel. */
  constructor(token: string, send: (m: FromConsole) => void = () => {}) {
    this.link = new LinkVideoSender((id) => this.files.get(id), send);
    this.link.onStatus = (s) => this.onStatus?.(s);
    this.link.onEnded = (id) => this.onEnded?.(id);
    this.link.onViewers = (v) => this.onViewers?.(v);
    this.copies = new CopySender(
      crypto.randomUUID(),
      (id) => this.files.get(id),
      send,
      () => this.link.busy(),
    );
    this.copies.onChange = (s) => this.onCopies?.(s);
    // One clock for every output: the projector's, or else the first one
    // playing its copy. One opened partway joins it there, not from the start.
    this.copies.onStatus = (s, screen) => !this.projecting() && this.keepWith(s, screen);
    this.copies.onEnded = (id) => !this.projecting() && this.onEnded?.(id);
    this.channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(channelName(token));
    if (this.channel)
      this.channel.onmessage = (e: MessageEvent<Message>) => {
        const m = e.data;
        if (m?.type === "need") {
          const file = this.files.get(m.id);
          if (file) this.channel?.postMessage({ type: "file", id: m.id, file } satisfies Message);
        } else if (m?.type === "status") {
          this.projectorAt = Date.now();
          this.keepWith(m.status);
        } else if (m?.type === "ended") this.onEnded?.(m.id);
      };
  }

  private projectorAt = 0;
  /** The projector is saying where it's up to. */
  private projecting() {
    return Date.now() - this.projectorAt < LEADER_MS;
  }

  private keepWith(s: VideoStatus, screen?: string) {
    this.link.follow(s);
    this.copies.follow(s, screen);
    this.onStatus?.(s);
  }

  /** Hands a slide's file to the projector windows in this browser (and to this window's preview). */
  offer(id: string, file: File) {
    this.files.set(id, file);
    this.link.prepare();
    this.copies.changed();
    provideFile(id, file);
    this.channel?.postMessage({ type: "file", id, file } satisfies Message);
  }

  /** From an output on another machine. */
  heard(m: FromOutput) {
    void this.link.heard(m);
    this.copies.heard(m);
  }

  /** The output links' sound, apart from the projector's. */
  setLinkSound(on: boolean) {
    this.link.setSound(on);
    this.copies.setSound(on);
  }

  has(id: string): boolean {
    return this.files.has(id);
  }

  control(id: string, command: VideoCommand) {
    this.channel?.postMessage({ type: "control", id, ...command } satisfies Message);
    this.link.control(id, command.action);
    if (command.action) this.copies.control(id, command.action);
  }

  close() {
    this.link.close();
    this.copies.close();
    this.channel?.close();
    this.channel = null;
  }
}
