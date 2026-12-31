"use client";

import { FolderOpen, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button, Chip, IconButton, Notice } from "@/components/ui";
import { Dropdown } from "@/components/dropdown";
import type { CopyState } from "@/lib/live/copy-sender";
import { canSend, hasBackup, hearBackup, type LinkViewer } from "@/lib/live/link-video";
import type { LocalVideoHost, VideoStatus } from "@/lib/live/local-video";
import { findFile } from "@/lib/slides/local-files";
import { formatDuration, VIDEO_ENDS, type LocalVideoSettings, type VideoEnd } from "@/lib/slides/local-video";

// Under the preview, for a video played from the computer: whether this
// computer has the file (or one click to open it again, or find it), and
// once it's on screen, play, pause, restart, sound and what happens at the
// end, with where the projector is up to.

/**
 * A new video slide: from this computer (nothing uploaded, best for big
 * files and poor internet) or uploaded (plays on every output, vMix too).
 */
/** No word from the projector for this long while live: it isn't open in this browser. */
const SILENT_MS = 3000;

/** The output links' sound, on this computer: off when the sound desk already feeds the livestream. */
const LINK_SOUND = "reedark.link-video-sound";
const soundChanged = new Set<() => void>();
const readLinkSound = () => {
  try {
    return localStorage.getItem(LINK_SOUND) !== "off";
  } catch {
    return true;
  }
};
const hearLinkSound = (f: () => void) => {
  soundChanged.add(f);
  return () => void soundChanged.delete(f);
};
const setLinkSound = (on: boolean) => {
  try {
    localStorage.setItem(LINK_SOUND, on ? "on" : "off");
  } catch {}
  for (const f of soundChanged) f();
};
const never = () => () => {};

/** Where an output is with this video's copy. */
function copySays(c: CopyState, id: string, onAir: boolean): string | null {
  if (onAir) return c.playing === id ? (c.ended ? "finished" : "playing") : null;
  if (c.have.includes(id)) return "ready";
  if (c.cant.includes(id)) return "will play live";
  if (c.going?.video === id) return `getting ready ${c.going.percent}%`;
  return "getting ready";
}

const VIEWER = { on: { tone: "ok", says: "playing" }, connecting: { tone: "neutral", says: "connecting" }, failed: { tone: "warn", says: "can't get the video" } } as const;

export function LocalVideoPanel({
  slideId,
  settings,
  host,
  onAir,
  status,
  viewers,
  copies,
  onChange,
  onFind,
}: {
  slideId: string;
  settings: LocalVideoSettings;
  host: LocalVideoHost | null;
  /** It's on screen now. */
  onAir: boolean;
  /** The projector's latest word on it, with when it came. */
  status: { s: VideoStatus; at: number } | null;
  /** Output links on other machines (vMix, OBS) it's sent to. */
  viewers: LinkViewer[];
  /** The copies sent ahead to them. */
  copies: CopyState[];
  onChange: (patch: Partial<LocalVideoSettings>) => void;
  /** Pick the file on this computer (never picked here, or moved). */
  onFind: () => void;
}) {
  const [found, setState] = useState<"checking" | "ready" | "permission" | "pick">("checking");
  // Handed over already on this visit: ready without looking.
  const state = host?.has(slideId) ? "ready" : found;
  const [now, setNow] = useState(() => Date.now());

  const linkSound = useSyncExternalStore(hearLinkSound, readLinkSound, () => true);
  const backup = useSyncExternalStore(hearBackup, hasBackup, () => false);
  const sends = useSyncExternalStore(never, canSend, () => true);
  useEffect(() => {
    host?.setLinkSound(linkSound);
  }, [host, linkSound]);
  const cut = onAir ? viewers.filter((v) => v.state === "failed") : [];

  // Is the file here? Handed to the projector as soon as it is.
  useEffect(() => {
    if (!host || host.has(slideId)) return;
    let live = true;
    void findFile(slideId).then((f) => {
      if (!live) return;
      if ("file" in f) {
        host.offer(slideId, f.file);
        setState("ready");
      } else setState(f.needs);
    });
    return () => {
      live = false;
    };
  }, [slideId, host]);

  // The clock for "the projector hasn't answered".
  useEffect(() => {
    if (!onAir) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [onAir]);

  async function allow() {
    const f = await findFile(slideId, true);
    if ("file" in f) {
      host?.offer(slideId, f.file);
      setState("ready");
    } else setState(f.needs);
  }

  const mine = status && status.s.id === slideId ? status.s : null;
  const silent = onAir && state === "ready" && (!status || status.s.id !== slideId || now - status.at > SILENT_MS);
  const duration = mine?.duration || settings.duration;
  const time = mine?.time ?? 0;

  return (
    <div className="mt-3 space-y-2">
      {state === "permission" && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm">
          <span className="min-w-0 flex-1">The browser needs your OK to open {settings.file} again.</span>
          <Button size="sm" onClick={() => void allow()}>
            <FolderOpen size={14} /> Open it
          </Button>
        </div>
      )}
      {state === "pick" && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-warning/12 px-3 py-2 text-sm">
          <span className="min-w-0 flex-1">
            <b>{settings.file || "The video"}</b> isn&apos;t found on this computer. It may have been moved, or chosen on another computer.
          </span>
          <Button size="sm" variant="secondary" onClick={onFind}>
            <FolderOpen size={14} /> Find it
          </Button>
        </div>
      )}

      {state === "ready" && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex h-10 items-center rounded-full bg-surface-2 p-0.5">
            <IconButton label={mine && !mine.paused && !mine.ended ? "Pause" : "Play"} disabled={!onAir} onClick={() => host?.control(slideId, { action: mine && !mine.paused && !mine.ended ? "pause" : "play" })} className="h-9 w-9 text-ink hover:bg-surface-3">
              {mine && !mine.paused && !mine.ended ? <Pause size={16} className="fill-current" /> : <Play size={16} className="fill-current" />}
            </IconButton>
            <IconButton label="Play from the start" disabled={!onAir} onClick={() => host?.control(slideId, { action: "restart" })} className="h-9 w-9 text-ink hover:bg-surface-3">
              <RotateCcw size={15} />
            </IconButton>
            <IconButton label={settings.muted ? "Sound off: turn the video's sound on" : "Sound on: turn the video's sound off"} onClick={() => onChange({ muted: !settings.muted })} className="h-9 w-9 text-ink hover:bg-surface-3">
              {settings.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </IconButton>
          </div>
          {/* Where the projector is up to. */}
          <div className="flex min-w-40 flex-1 items-center gap-2 text-xs font-semibold text-muted tabular-nums">
            <span>{formatDuration(time)}</span>
            <span className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
              <span className="absolute inset-y-0 left-0 rounded-full bg-accent-fill" style={{ width: `${duration ? Math.min(100, (time / duration) * 100) : 0}%` }} />
            </span>
            <span>{duration ? `-${formatDuration(duration - time)}` : "--:--"}</span>
          </div>
          <Dropdown
            ariaLabel="When the video ends"
            value={settings.end}
            onChange={(v) => onChange({ end: v as VideoEnd })}
            options={VIDEO_ENDS.map((e) => ({ value: e.value, label: e.label }))}
            className="h-9 w-48 text-xs font-semibold"
            align="right"
          />
        </div>
      )}

      {/* The output links (vMix, OBS, another computer): who has it, and their own sound. */}
      {state === "ready" && sends && (
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted">
          <span>Output link</span>
          {/* Playing its own copy, or having it ready for when this goes up. */}
          {copies
            .filter((c) => !(onAir && viewers.some((v) => v.screen === c.screen)))
            .map((c) => {
              const says = copySays(c, slideId, onAir);
              return says ? (
                <Chip key={c.screen} tone={says.startsWith("getting ready") || says === "finished" ? "neutral" : "ok"}>
                  {c.label}: {says}
                </Chip>
              ) : null;
            })}
          {onAir && viewers.map((v) => (
            <Chip key={v.screen} tone={v.state === "on" && mine?.ended ? "neutral" : VIEWER[v.state].tone}>
              {v.label}: {v.state === "on" && mine?.ended ? "finished" : VIEWER[v.state].says}
              {v.state === "on" && v.far && !mine?.ended && " over the internet"}
            </Chip>
          ))}
          <button type="button" aria-pressed={linkSound} disabled={settings.muted} onClick={() => setLinkSound(!linkSound)} className="press inline-flex h-8 items-center gap-1.5 rounded-full bg-surface-2 px-3 text-ink hover:bg-surface-3 disabled:opacity-50">
            {linkSound && !settings.muted ? <Volume2 size={14} /> : <VolumeX size={14} />} {linkSound && !settings.muted ? "Sound on" : "Sound off"}
          </button>
        </div>
      )}
      {cut.length > 0 && (
        <Notice tone="error">
          {cut.map((v) => v.label).join(", ")} can&apos;t reach this computer, so the video isn&apos;t showing there. Put both on the same network (not a guest one){backup && ", or check both have internet"}, or play the file in vMix or OBS itself.
        </Notice>
      )}

      {silent && <Notice tone="info">Nothing is playing it yet. Open the projector with Project, or your main output link in vMix or OBS.</Notice>}
      {/* What a volunteer must know about a video slide, while it's the one open. */}
      <Notice tone="info">
        <ol className="list-decimal space-y-1 pl-4">
          <li>This video can only be projected from this computer, and the file must stay where it was added from. Moved or renamed, it won&apos;t play until you find it again.</li>
          {sends ? (
            <li>It plays on your main output link too (vMix, OBS or another computer), sent straight from this computer: nothing is uploaded. Keep both on the same network, with a cable if you can.{backup && " On different networks it goes over the internet instead, using about 20 MB of data a minute."} Open this presentation a little early: once the link says ready, it plays its own copy and the Wi-Fi can&apos;t make it skip. If your sound desk already feeds the livestream, turn the output link&apos;s sound off.</li>
          ) : (
            <li>This browser can&apos;t send it to your output link. Use Chrome or Edge, or add the file in vMix or OBS itself.</li>
          )}
        </ol>
      </Notice>
    </div>
  );
}
