"use client";

import { Clock, FolderOpen, Info, Network, Pause, Play, RotateCcw, ScreenShare, Volume2, VolumeX, X, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button, Chip, IconButton, Notice } from "@/components/ui";
import { Dropdown } from "@/components/dropdown";
import { SwitchTrack } from "@/components/motion";
import type { CopyState } from "@/lib/live/copy-sender";
import { canSend, hasBackup, hearBackup, type LinkViewer } from "@/lib/live/link-video";
import type { LocalVideoHost, VideoStatus } from "@/lib/live/local-video";
import { findFile } from "@/lib/slides/local-files";
import { formatDuration, VIDEO_ENDS, type LocalVideoSettings, type VideoEnd } from "@/lib/slides/local-video";

// Under the preview, for a video played from the computer: whether this
// computer has the file (or one click to open it again, or find it), and
// once it's on screen, play, pause, restart, sound and what happens at the
// end, with where the projector is up to. What a volunteer should know, and
// the output link's own sound (set once, then left), are behind the "i".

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
  const mine = status && status.s.id === slideId ? status.s : null;
  const [about, setAbout] = useState(false);
  // Who has it, or is getting it ready, for the output links; and their sound, when it's off.
  const chips = [
    // Playing its own copy, or having it ready for when this goes up.
    ...copies
      .filter((c) => !(onAir && viewers.some((v) => v.screen === c.screen)))
      .flatMap((c) => {
        const says = copySays(c, slideId, onAir);
        return says ? [{ key: c.screen, tone: says.startsWith("getting ready") || says === "finished" ? ("neutral" as const) : ("ok" as const), text: `${c.label}: ${says}` }] : [];
      }),
    ...(onAir ? viewers : []).map((v) => {
      const over = v.state === "on" && !!mine?.ended;
      return { key: v.screen, tone: over ? ("neutral" as const) : VIEWER[v.state].tone, text: `${v.label}: ${over ? "finished" : VIEWER[v.state].says}${v.state === "on" && v.far && !over ? " over the internet" : ""}` };
    }),
    ...(linkSound || settings.muted ? [] : [{ key: "sound", tone: "neutral" as const, text: "Output link: sound off" }]),
  ];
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
            className="h-10 w-60 text-xs font-semibold"
            align="right"
          />
          <IconButton label="About this video, and the output link's sound" onClick={() => setAbout(true)} className="h-10 w-10 bg-surface-2 text-ink hover:bg-surface-3">
            <Info size={16} />
          </IconButton>
        </div>
      )}

      {/* The output links (vMix, OBS, another computer): only once there's something to say. */}
      {state === "ready" && sends && chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {chips.map((c) => (
            <Chip key={c.key} tone={c.tone}>
              {c.text}
            </Chip>
          ))}
        </div>
      )}
      {cut.length > 0 && (
        <Notice tone="error">
          {cut.map((v) => v.label).join(", ")} can&apos;t reach this computer, so the video isn&apos;t showing there. Put both on the same network (not a guest one){backup && ", or check both have internet"}, or play the file in vMix or OBS itself.
        </Notice>
      )}

      {silent && <Notice tone="info">Nothing is playing it yet. Open the projector with Project, or your main output link in vMix or OBS.</Notice>}
      {about && <AboutVideo sends={sends} backup={backup} sound={linkSound} muted={!!settings.muted} onSound={setLinkSound} onClose={() => setAbout(false)} />}
    </div>
  );
}

/** What a volunteer should know about a video slide, and the output link's own sound. */
function AboutVideo({ sends, backup, sound, muted, onSound, onClose }: { sends: boolean; backup: boolean; sound: boolean; muted: boolean; onSound: (on: boolean) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  const notes: { icon: LucideIcon; title: string; text: string }[] = [
    { icon: FolderOpen, title: "Keep the file where it is", text: "It plays from this computer only. Moved or renamed, it won't play until you find it again." },
    ...(sends
      ? [
          { icon: ScreenShare, title: "It plays on your main output link too", text: "In vMix, OBS or on another computer. Nothing is uploaded." },
          { icon: Network, title: "Use the same network", text: `Connect both computers to it, with a cable if you can.${backup ? " On different networks it goes over the internet, about 20 MB a minute." : ""}` },
          { icon: Clock, title: "Open this presentation early", text: "Once the output link says ready, the Wi-Fi can't make the video skip." },
        ]
      : [{ icon: ScreenShare, title: "Not on your output link", text: "This browser can't send it. Use Chrome or Edge, or add the file in vMix or OBS itself." }]),
  ];
  return (
    <dialog
      ref={dialog}
      aria-labelledby="about-video"
      onClose={onClose}
      // Keys are the pop-up's only, never the page behind it (Esc there blanks the projector).
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget) dialog.current?.close();
      }}
      className="dialog-in modal-surface m-auto w-[min(440px,calc(100vw-32px))] overflow-hidden p-0"
    >
      <div className="p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 id="about-video" className="text-base font-bold">
            About this video
          </h2>
          <IconButton label="Close" onClick={() => dialog.current?.close()} className="-mr-1.5 h-8 w-8">
            <X size={16} />
          </IconButton>
        </div>
        <ul className="mt-4 space-y-4">
          {notes.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-3 text-sm">
              <Icon size={17} className="mt-0.5 shrink-0 text-muted" aria-hidden />
              <span>
                <span className="block font-semibold">{title}</span>
                <span className="mt-0.5 block text-muted">{text}</span>
              </span>
            </li>
          ))}
        </ul>
        {sends && (
          <button
            type="button"
            role="switch"
            aria-checked={sound && !muted}
            disabled={muted}
            onClick={() => onSound(!sound)}
            className="mt-5 flex w-full items-center gap-4 rounded-lg bg-surface-2 px-3.5 py-3 text-left text-sm transition hover:bg-surface-3 disabled:opacity-60"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Sound on the output link</span>
              <span className="mt-0.5 block text-muted">{muted ? "This video's sound is off." : "Turn it off if your sound desk already feeds the livestream, or the video is heard twice."}</span>
            </span>
            <SwitchTrack on={sound && !muted} />
          </button>
        )}
      </div>
    </dialog>
  );
}
