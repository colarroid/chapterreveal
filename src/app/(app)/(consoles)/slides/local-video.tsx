"use client";

import { FolderOpen, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, IconButton, Notice } from "@/components/ui";
import { Dropdown } from "@/components/dropdown";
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
export function VideoSource({ onLocal, onUpload, onCancel }: { onLocal: () => void; onUpload: () => void; onCancel: () => void }) {
  const option = "flex w-full flex-col items-start gap-0.5 rounded-lg bg-bg px-3 py-2.5 text-left transition hover:bg-surface-3 active:scale-[0.99]";
  return (
    <div className="space-y-2 rounded-lg bg-surface-2 p-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-bold">New video slide</p>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
      <button type="button" onClick={onLocal} className={option}>
        <span className="text-sm font-bold">From this computer</span>
        <span className="text-xs text-muted">Plays straight from the file: nothing uploaded, no internet needed. Best for big videos. Shows on the projector opened with Present.</span>
      </button>
      <button type="button" onClick={onUpload} className={option}>
        <span className="text-sm font-bold">Upload</span>
        <span className="text-xs text-muted">Up to 80 MB. Plays on every output, vMix and OBS too, from any computer.</span>
      </button>
    </div>
  );
}

/** No word from the projector for this long while live: it isn't open in this browser. */
const SILENT_MS = 3000;

export function LocalVideoPanel({
  slideId,
  settings,
  host,
  onAir,
  status,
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
  onChange: (patch: Partial<LocalVideoSettings>) => void;
  /** Pick the file on this computer (never picked here, or moved). */
  onFind: () => void;
}) {
  const [found, setState] = useState<"checking" | "ready" | "permission" | "pick">("checking");
  // Handed over already on this visit: ready without looking.
  const state = host?.has(slideId) ? "ready" : found;
  const [now, setNow] = useState(() => Date.now());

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

      {silent && <Notice tone="info">Nothing is playing it yet. Open the projector with Present: the video plays there, from this computer.</Notice>}
      <p className="text-xs text-muted">
        Plays from this computer, nothing uploaded: on the projector window opened with Present. vMix, OBS and other computers show black while it plays.
      </p>
    </div>
  );
}
