"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { SermonPointsNotes, SermonTitleNotes, type NotesItem } from "./sermon-title-notes";

/** The title's two looks, one picked at random for each title: the paper and Bible page, or the notes app. */
export type SermonTitleLook = "paper" | "notes";

// The sermon's title on the full screen (lib/live/sermon-title.ts): the title
// in heavy capitals in the middle, a pale copy of it set behind, a short
// accent rule under it, and the passages it comes from stacked at the bottom left
// ("GENESIS 12:1-3//"), over a grained paper background with an old Bible
// page at the right. The same for every church.

export const SERMON_TITLE_BACKGROUND =
  "/templates/sermon-title/background.webp";
/** The same at 4K (3840 × 2160), for big screens: the browser picks it only where the screen has the pixels for it. */
export const SERMON_TITLE_BACKGROUND_4K =
  "/templates/sermon-title/background-4k.webp";

const SRCSET = `${SERMON_TITLE_BACKGROUND} 1920w, ${SERMON_TITLE_BACKGROUND_4K} 3840w`;

/** The longest a title waits for its background and type: a slow connection never holds the title back. */
const READY_WAIT_MS = 2500;

let ready: Promise<void> | null = null;
let isReady = false;
/** The background, held once decoded, so the browser keeps it ready to draw. */
let kept: HTMLImageElement | null = null;

/**
 * The background (at the size this screen picks) and the title's heavy type,
 * fetched and decoded once per page. The projector and livestream pages call
 * it soon after they open (screen/[token]/output.tsx), so when the preacher
 * announces the title, all of it is already there and goes up together.
 */
export function preloadSermonTitle(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  ready ??= (async () => {
    const picture = new Promise<void>((done) => {
      const img = new Image();
      img.sizes = "100vw";
      img.srcset = SRCSET;
      img.src = SERMON_TITLE_BACKGROUND;
      kept = img;
      img.decode().then(done, done);
    });
    // The type, both looks': next/font gives each face a name of its own, read from the page.
    const face = (v: string) => getComputedStyle(document.body).getPropertyValue(v).trim();
    const bold = face("--font-bold-face");
    const inter = face("--font-inter-face");
    const type = document.fonts
      ? Promise.all([
          ...(bold ? [document.fonts.load(`900 64px ${bold}`), document.fonts.load(`800 64px ${bold}`)] : []),
          ...(inter ? [document.fonts.load(`800 64px ${inter}`), document.fonts.load(`700 64px ${inter}`)] : []),
        ]).catch(() => {})
      : Promise.resolve();
    await Promise.all([picture, type]);
    void kept;
    isReady = true;
  })();
  return ready;
}

/** Film grain over everything, the words included, as the design has it: one still tile, drawn once. */
const GRAIN = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 1.4 -0.2"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>')}")`;

const INK = "#2b2b2b";
const ACCENT = "#e5532d";

/** Its size by its length: a few words large, a long title smaller (it wraps to three lines at most). */
function titleSize(chars: number): number {
  if (chars <= 12) return 7;
  if (chars <= 22) return 6.1;
  if (chars <= 34) return 5.1;
  if (chars <= 50) return 4.2;
  return 3.4;
}

/** "The mind of Christ: the winning mindset": the part after the colon goes under the rule, in spaced capitals. */
function splitTitle(title: string): { main: string; sub: string } {
  const at = title.indexOf(":");
  if (at > 2 && at < title.length - 3)
    return { main: title.slice(0, at).trim(), sub: title.slice(at + 1).trim() };
  return { main: title.trim(), sub: "" };
}

/** "&" and "and" between words in the accent colour, as the design has it. */
function Words({ text }: { text: string }) {
  const parts = text.split(/(\s&\s|\s&$|^&\s)/);
  return (
    <>
      {parts.map((p, i) =>
        p.trim() === "&" ? (
          <span key={i} style={{ color: ACCENT }}>
            {p}
          </span>
        ) : (
          p
        ),
      )}
    </>
  );
}

export function SermonTitleView({
  title,
  passages = [],
  visible = true,
  chroma,
  still = false,
  look = "paper",
  kicker,
  list,
}: {
  /** Sermon points as a list (Show all, points said together): in the notes look, `title` unused. */
  list?: { heading?: string; items: NotesItem[] };
  /** A sermon point's label ("Point 2"), over its words (the notes look only). */
  kicker?: string;
  title: string;
  passages?: string[];
  look?: SermonTitleLook;
  visible?: boolean;
  chroma?: string;
  still?: boolean;
}) {
  const { main, sub } = splitTitle(title);
  const size = titleSize(main.length);
  const moving = !still;
  // Nothing shows until the background and the type are ready (preloaded, normally): then all of it
  // comes up together, never the words over an empty screen with the picture filling in after.
  const [loaded, setLoaded] = useState(isReady || !!still);
  useEffect(() => {
    if (loaded) return;
    let on = true;
    const show = () => on && setLoaded(true);
    void preloadSermonTitle().then(show);
    const t = setTimeout(show, READY_WAIT_MS);
    return () => {
      on = false;
      clearTimeout(t);
    };
  }, [loaded]);
  const face: CSSProperties = {
    fontFamily: "var(--font-bold-face), system-ui, sans-serif",
    fontWeight: 900,
    textTransform: "uppercase",
    letterSpacing: "-0.035em",
    lineHeight: 0.86,
  };
  return (
    <div
      className="relative h-full w-full overflow-hidden"
      style={{ background: chroma ?? "#d9d9d9", containerType: "inline-size" }}
    >
      {loaded && list && (
        <div className={`absolute inset-0 transition-opacity duration-300 ${visible ? "opacity-100" : "opacity-0"}`}>
          <SermonPointsNotes heading={list.heading} items={list.items} chroma={chroma} moving={moving} />
        </div>
      )}
      {loaded && !list && look === "notes" && (
        <div className={`absolute inset-0 transition-opacity duration-300 ${visible ? "opacity-100" : "opacity-0"}`}>
          <SermonTitleNotes title={title} passages={passages} kicker={kicker} chroma={chroma} moving={moving} />
        </div>
      )}
      {loaded && !list && look !== "notes" && (
        <div
          className={`absolute inset-0 transition-opacity duration-300 ${visible ? "opacity-100" : "opacity-0"}`}
        >
          {!chroma && (
            // eslint-disable-next-line @next/next/no-img-element -- a fixed picture from this app, drawn as it is
            <img
              src={SERMON_TITLE_BACKGROUND}
              srcSet={SRCSET}
              sizes="100vw"
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
              draggable={false}
            />
          )}
          {/* Clear of the Bible page on the right: the middle of the free space. */}
          <div className="absolute inset-y-0 left-[10%] right-[18%] flex flex-col items-center justify-center text-center">
            <div className="relative">
              {/* The pale copy behind, a little up and to the right. */}
              {/* Not behind a long title: three lines of it over three lines is a jumble. */}
              {!chroma && main.length <= 34 && (
                <p
                  aria-hidden
                  className={`absolute inset-0 text-balance ${moving ? "sermon-title-ghost" : ""}`}
                  style={{
                    ...face,
                    fontSize: `${size}cqw`,
                    color: "#fff",
                    opacity: 0.9,
                    transform: "translate(0.3em, -0.42em)",
                  }}
                >
                  <span>{main}</span>
                </p>
              )}
              <p
                className={`relative max-w-[60cqw] text-balance ${moving ? "sermon-title-in" : ""}`}
                style={{ ...face, fontSize: `${size}cqw`, color: INK }}
              >
                <Words text={main} />
              </p>
            </div>
            {sub && (
              <p
                className={`mt-[1.6cqw] max-w-[56cqw] text-balance ${moving ? "sermon-title-sub" : ""}`}
                style={{
                  fontFamily: "var(--font-bold-face), system-ui, sans-serif",
                  fontWeight: 800,
                  textTransform: "uppercase",
                  letterSpacing: "0.45em",
                  fontSize: "1.9cqw",
                  color: INK,
                }}
              >
                {sub}
              </p>
            )}
            <span
              aria-hidden
              className={`mt-[1.1cqw] block h-[0.42cqw] w-[34cqw] origin-left ${moving ? "sermon-title-rule" : ""}`}
              style={{ background: ACCENT }}
            />
          </div>
          {passages.length > 0 && (
            // One passage, or several stacked ("our anchor scripture is… other references…"), the
            // last on the line the design has: a little smaller as they add up. One heard later comes in on its own.
            <div
              className="absolute bottom-[8.6%] left-[7.5%] flex flex-col gap-[0.35cqw]"
              style={{
                fontFamily: "var(--font-bold-face), system-ui, sans-serif",
                fontWeight: 800,
                textTransform: "uppercase",
                letterSpacing: "-0.01em",
                fontSize: `${passages.length === 1 ? 1.9 : passages.length === 2 ? 1.65 : 1.45}cqw`,
                lineHeight: 1.1,
                color: INK,
              }}
            >
              {passages.map((p) => (
                <p key={p} className={moving ? "sermon-title-sub" : ""}>
                  {p}
                  {"//"}
                </p>
              ))}
            </div>
          )}
          {!chroma && (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 mix-blend-overlay"
              style={{
                backgroundImage: GRAIN,
                backgroundSize: "220px 220px",
                opacity: 0.55,
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
