"use client";

import { useEffect, useState } from "react";
import { SermonPointsNotes, SermonTitleNotes, type NotesItem } from "./sermon-title-notes";

// The sermon's title and its points on the full screen, in the notes look
// (sermon-title-notes.tsx), the same for every church. Nothing goes up until
// the type is ready, then all of it together.

/** The longest the screen waits for the type: a slow connection never holds the title back. */
const READY_WAIT_MS = 2500;

let ready: Promise<void> | null = null;
let isReady = false;

/**
 * The type the title and points are set in (and Montserrat Black, for the
 * points in the lower thirds), fetched once per page. The projector and
 * livestream pages call it soon after they open (screen/[token]/output.tsx),
 * so when the preacher announces the title, it's all there.
 */
export function preloadSermonTitle(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  ready ??= (async () => {
    // next/font gives each face a name of its own, read from the page.
    // The website's demos have a small Inter of their own, and no lower thirds in Montserrat (landing/demo-font.ts).
    const demo = document.querySelector(".demo-font");
    const face = (v: string) => getComputedStyle(demo ?? document.body).getPropertyValue(v).trim();
    const bold = demo ? "" : face("--font-bold-face");
    const inter = face("--font-inter-face");
    if (document.fonts)
      await Promise.all([
        ...(bold ? [document.fonts.load(`900 64px ${bold}`)] : []),
        ...(inter ? [document.fonts.load(`800 64px ${inter}`), document.fonts.load(`700 64px ${inter}`)] : []),
      ]).catch(() => {});
    isReady = true;
  })();
  return ready;
}

export function SermonTitleView({
  title,
  passages = [],
  visible = true,
  chroma,
  still = false,
  kicker,
  list,
  alive = false,
}: {
  /** The projector or livestream (not a preview): the background moves. */
  alive?: boolean;
  title: string;
  passages?: string[];
  visible?: boolean;
  chroma?: string;
  still?: boolean;
  /** A sermon point's label ("Point 2"), over its words. */
  kicker?: string;
  /** Sermon points as a list (Show all, points said together): `title` unused. */
  list?: { heading?: string; items: NotesItem[] };
}) {
  const moving = !still;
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
  return (
    <div className="relative h-full w-full overflow-hidden" style={{ background: chroma ?? "#0b0b0c", containerType: "inline-size" }}>
      {loaded && (
        <div className={`absolute inset-0 transition-opacity duration-300 ${visible ? "opacity-100" : "opacity-0"}`}>
          {list ? (
            <SermonPointsNotes heading={list.heading} items={list.items} chroma={chroma} moving={moving} alive={alive && moving} />
          ) : (
            <SermonTitleNotes title={title} passages={passages} kicker={kicker} chroma={chroma} moving={moving} alive={alive && moving} />
          )}
        </div>
      )}
    </div>
  );
}
