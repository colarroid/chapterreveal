// A video played from the computer (migration 0044): the file stays on the
// media desk's computer and is never uploaded. The slide keeps what's needed
// to find it again and how it plays, in slides.body as JSON.

/** When the video ends: stay on its last frame, go to black, or move on to the next slide. */
export type VideoEnd = "hold" | "black" | "next";

export interface LocalVideoSettings {
  /** The file's name, to find it again ("Easter promo.mp4"). */
  file: string;
  /** Its size in bytes, to tell it from another file of the same name. */
  size: number;
  /** Its length in seconds, when known. */
  duration: number;
  /** The video's own sound off (the band or the desk covers it). */
  muted: boolean;
  end: VideoEnd;
}

export const VIDEO_ENDS: { value: VideoEnd; label: string }[] = [
  { value: "hold", label: "Stay on the last frame" },
  { value: "black", label: "Go to black" },
  { value: "next", label: "Go to the next slide" },
];

export const DEFAULT_LOCAL_VIDEO: LocalVideoSettings = { file: "", size: 0, duration: 0, muted: false, end: "hold" };

export function parseLocalVideo(body: string): LocalVideoSettings {
  let v: Record<string, unknown> = {};
  try {
    v = JSON.parse(body) as Record<string, unknown>;
  } catch {}
  const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : 0);
  return {
    file: typeof v.file === "string" ? v.file.slice(0, 255) : "",
    size: num(v.size),
    duration: num(v.duration),
    muted: v.muted === true,
    end: VIDEO_ENDS.some((e) => e.value === v.end) ? (v.end as VideoEnd) : "hold",
  };
}

export const serializeLocalVideo = (s: LocalVideoSettings): string => JSON.stringify(s);

/** "3:07", "1:02:15". */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** Whether a picked file is the one a slide was made from. */
export const sameFile = (s: LocalVideoSettings, file: { name: string; size: number }) => file.name === s.file && (!s.size || file.size === s.size);
