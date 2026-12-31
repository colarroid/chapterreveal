"use client";

import { useSyncExternalStore } from "react";
import { LinkVideoSender, type FromConsole, type LinkViewer } from "./link-video";

// Videos played from the computer (lib/slides/local-video.ts): the console
// hands the file to the projector window in the same browser over a
// BroadcastChannel (a File crosses as a handle to the file on disk, not a
// copy), and the projector plays it from there: nothing is uploaded, and
// it doesn't need the internet. Play, pause, restart and sound go the same
// way; the projector answers with where it's up to.
//
// Outputs on other machines (vMix, OBS, another PC) aren't in this browser
// and never get the file: the console plays it to them (link-video.ts).

export type VideoAction = "play" | "pause" | "restart";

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
  | { type: "control"; id: string; action?: VideoAction; muted?: boolean }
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
export const reportStatus = (status: VideoStatus) => projector?.postMessage({ type: "status", status } satisfies Message);
export const reportEnded = (id: string) => projector?.postMessage({ type: "ended", id } satisfies Message);

/** Calls `f` with each command for this video. */
export function onControl(id: string, f: (m: { action?: VideoAction; muted?: boolean }) => void): () => void {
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

  /** `send`: to the output links, on the screen's channel. */
  constructor(token: string, send: (m: FromConsole) => void = () => {}) {
    this.link = new LinkVideoSender((id) => this.files.get(id), send);
    this.link.onStatus = (s) => this.onStatus?.(s);
    this.link.onEnded = (id) => this.onEnded?.(id);
    this.link.onViewers = (v) => this.onViewers?.(v);
    this.channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(channelName(token));
    if (this.channel)
      this.channel.onmessage = (e: MessageEvent<Message>) => {
        const m = e.data;
        if (m?.type === "need") {
          const file = this.files.get(m.id);
          if (file) this.channel?.postMessage({ type: "file", id: m.id, file } satisfies Message);
        } else if (m?.type === "status") {
          this.link.follow(m.status);
          this.onStatus?.(m.status);
        } else if (m?.type === "ended") this.onEnded?.(m.id);
      };
  }

  /** Hands a slide's file to the projector windows in this browser (and to this window's preview). */
  offer(id: string, file: File) {
    this.files.set(id, file);
    this.link.prepare();
    provideFile(id, file);
    this.channel?.postMessage({ type: "file", id, file } satisfies Message);
  }

  has(id: string): boolean {
    return this.files.has(id);
  }

  control(id: string, command: { action?: VideoAction; muted?: boolean }) {
    this.channel?.postMessage({ type: "control", id, ...command } satisfies Message);
    this.link.control(id, command.action);
  }

  close() {
    this.link.close();
    this.channel?.close();
    this.channel = null;
  }
}
