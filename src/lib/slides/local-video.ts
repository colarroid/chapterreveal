// A video played from the computer (migration 0044): the file stays on the
// media desk's computer and is never uploaded. The slide keeps what's needed
// to find it again and how it plays, in slides.body as JSON.

/**
 * When the video ends. Always "hold", its last frame: the choice was taken
 * away (the owner, 2027-01-01: no church had picked another). The outputs
 * still know the others.
 */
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
    end: "hold",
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

