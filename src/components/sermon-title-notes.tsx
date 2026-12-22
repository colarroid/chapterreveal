"use client";

import { useLayoutEffect, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

// The sermon's title, and its points, on the full screen, for every church
// (sermon-title-view.tsx): a see-through phone, no body or outline,
// its notes app straight up in the middle of a dark, blurred, scratched background,
// its keyboard half off the bottom of the screen, and the title typed in
// over it, wider than the phone, with the passages under it in yellow. All
// drawn here, nothing to fetch but the type (Inter, the screens' own face).

const YELLOW = "#f5b80b";
const FACE = "var(--font-inter-face), system-ui, sans-serif";

/** The same numbers every time: the background is drawn the same on every screen. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const svgUrl = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

/**
 * The background's soft light, as of a photograph out of focus: grey shapes,
 * blurred. Two layers of it (two seeds), drifting slowly against each other.
 */
function light(seed: number, count: number) {
  const r = seeded(seed);
  const blobs = Array.from({ length: count }, () => {
    const g = Math.round(55 + r() * 75);
    return `<ellipse cx="${Math.round(r() * 1920)}" cy="${Math.round(r() * 1080)}" rx="${Math.round(120 + r() * 300)}" ry="${Math.round(160 + r() * 340)}" fill="rgb(${g},${g},${g})" opacity="${(0.3 + r() * 0.4).toFixed(2)}"/>`;
  }).join("");
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice"><defs><filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="70"/></filter></defs><g filter="url(#b)">${blobs}</g></svg>`);
}

/** A frame of dust and a few short scratches. Two of them, shown in turn, make the film flicker. */
function dust(seed: number) {
  const r = seeded(seed);
  const scratches = Array.from({ length: 7 }, () => {
    const x = r() * 1920;
    const y = r() * 1080;
    const len = 50 + r() * 260;
    const a = (-60 + r() * 50) * (Math.PI / 180);
    const x2 = x + Math.cos(a) * len;
    const y2 = y + Math.sin(a) * len;
    const bend = (r() - 0.5) * 40;
    return `<path d="M${x.toFixed(0)} ${y.toFixed(0)} Q${((x + x2) / 2 + bend).toFixed(0)} ${((y + y2) / 2 - bend).toFixed(0)} ${x2.toFixed(0)} ${y2.toFixed(0)}" stroke="#fff" stroke-width="${(0.6 + r() * 1.2).toFixed(1)}" opacity="${(0.1 + r() * 0.3).toFixed(2)}" fill="none"/>`;
  }).join("");
  const specks = Array.from({ length: 90 }, () => `<circle cx="${Math.round(r() * 1920)}" cy="${Math.round(r() * 1080)}" r="${(0.5 + r() * 2).toFixed(1)}" fill="#fff" opacity="${(0.15 + r() * 0.5).toFixed(2)}"/>`).join("");
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice">${scratches}${specks}</svg>`);
}

// Drawn once per page, the same on every screen.
const LIGHT_A = light(20261214, 7);
const LIGHT_B = light(1225, 5);
const DUST_A = dust(7);
const VIGNETTE = "radial-gradient(ellipse at center, transparent 45%, rgba(0,0,0,0.85) 100%)";

/** Film grain over everything, the words included. */
const GRAIN = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 1.3 -0.15"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>')}")`;

/** Its size by its length: a few words large, a long title smaller. */
function titleSize(chars: number): number {
  if (chars <= 14) return 8.2;
  if (chars <= 26) return 7.4;
  if (chars <= 38) return 6.3;
  if (chars <= 52) return 5.3;
  return 4.4;
}

/** How fast the title is typed in, a letter at a time. */
const TYPE_MS = 32;

function Icon({ d, size = 1.5 }: { d: string; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" style={{ width: `${size}cqw`, height: `${size}cqw` }} aria-hidden>
      <path d={d} />
    </svg>
  );
}

const KEY_ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];

/**
 * The notes look's setting: the background, the see-through phone in the
 * middle with its top bar, and (while typing) its keyboard; what's written
 * goes over it (children), and the grain over everything.
 */
function NotesFrame({ chroma, moving, alive, keyboard, topBar, children }: { chroma?: string; moving: boolean; alive: boolean; keyboard: boolean; topBar: boolean; children: ReactNode }) {
  return (
    <div className="corners-plain absolute inset-0 overflow-hidden" style={{ background: chroma ?? "#0b0b0c" }}>
      {/* The background, moving like a film loop on the projector and livestream (`alive`; still in the
          console's previews, so the operator's computer isn't drawing several): its light drifting, its dust
          and scratches flickering frame to frame, its grain dancing. Movement only, no redrawing. */}
      {!chroma && (
        <div aria-hidden className="absolute inset-0 overflow-hidden">
          {/* Two layers of light: one still, one drifting over it (two drifting cost a slow computer three times the frames). */}
          <div className="absolute -inset-[8%]" style={{ backgroundImage: LIGHT_B, backgroundSize: "cover", backgroundPosition: "center", opacity: 0.8 }} />
          <div className={`absolute -inset-[8%] ${alive ? "sermon-notes-drift" : ""}`} style={{ backgroundImage: LIGHT_A, backgroundSize: "cover", backgroundPosition: "center", willChange: alive ? "transform" : undefined }} />
          {/* Film dust: one frame of it, shaken and flickering. */}
          <div className={`absolute inset-0 ${alive ? "sermon-notes-dust-a" : ""}`} style={{ backgroundImage: DUST_A, backgroundSize: "cover" }} />
          <div className="absolute inset-0" style={{ background: VIGNETTE }} />
        </div>
      )}
      {/* The phone: straight, in the middle, running off the bottom of the screen. It never moves. */}
      <div
        aria-hidden
        className={`absolute left-[calc(50%-15cqw)] top-[3.4cqw] h-[70cqw] w-[30cqw] overflow-hidden rounded-[3cqw] ${moving ? "sermon-notes-phone" : ""}`}
        style={{ background: "transparent" }}
      >
        {/* Its top bar: back to Notes, and share, more and Done. Not over a list of points. */}
        {topBar && (
        <div className="flex items-center justify-between px-[1.6cqw] pt-[2.3cqw]" style={{ fontFamily: FACE, fontWeight: 600, fontSize: "1.3cqw", color: YELLOW }}>
          <span className="flex items-center gap-[0.3cqw]">
            <Icon d="M15 5l-7 7 7 7" size={1.6} />
            Notes
          </span>
          <span className="flex items-center gap-[1.3cqw]">
            <span style={{ color: "rgba(255,255,255,0.38)" }}>
              <Icon d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7" />
            </span>
            <span className="flex h-[1.9cqw] w-[1.9cqw] items-center justify-center rounded-full" style={{ border: `0.13cqw solid ${YELLOW}` }}>
              <svg viewBox="0 0 24 8" style={{ width: "1.1cqw" }} aria-hidden>
                <circle cx="4" cy="4" r="2.4" fill={YELLOW} />
                <circle cx="12" cy="4" r="2.4" fill={YELLOW} />
                <circle cx="20" cy="4" r="2.4" fill={YELLOW} />
              </svg>
            </span>
            <span style={{ fontWeight: 700 }}>Done</span>
          </span>
        </div>
        )}
        {/* The keyboard, its top rows showing above the bottom of the screen: while typing only. */}
        {keyboard && (
        <div className="absolute inset-x-[0.6cqw] top-[37.5cqw] rounded-[1.4cqw] px-[0.8cqw] pt-[0.9cqw]" style={{ background: "rgba(70,70,76,0.4)", border: "0.08cqw solid rgba(255,255,255,0.08)", fontFamily: FACE, color: "#fff" }}>
          <div className="flex items-center justify-between px-[0.8cqw] pb-[0.9cqw]" style={{ color: "rgba(255,255,255,0.75)", fontSize: "1.4cqw" }}>
            <span style={{ fontWeight: 500 }}>Aa</span>
            <Icon d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />
            <Icon d="M4 5h16v14H4zM4 10h16M4 15h16M10 5v14" />
            <Icon d="M21 11l-8.5 8.5a5 5 0 01-7-7L14 4a3.3 3.3 0 014.7 4.7l-8.6 8.6a1.7 1.7 0 01-2.4-2.4L15.5 7" />
            <Icon d="M12 3a9 9 0 100 18 9 9 0 000-18zM9 15l3-7 3 7M10 13h4" />
            <Icon d="M6 6l12 12M18 6L6 18" />
          </div>
          <div className="flex items-center justify-around border-t pb-[0.7cqw] pt-[0.6cqw]" style={{ borderColor: "rgba(255,255,255,0.08)", fontSize: "1.3cqw", color: "rgba(255,255,255,0.85)" }}>
            <span>I</span>
            <span className="h-[1.6cqw] w-px bg-white/15" />
            <span>The</span>
            <span className="h-[1.6cqw] w-px bg-white/15" />
            <span>I’m</span>
          </div>
          {KEY_ROWS.map((row, i) => (
            <div key={row} className="flex justify-center gap-[0.45cqw] pb-[0.6cqw]" style={{ paddingInline: `${i * 1.3}cqw` }}>
              {[...row].map((k) => (
                <span key={k} className="flex h-[3.4cqw] flex-1 items-center justify-center rounded-[0.45cqw]" style={{ background: "rgba(150,150,158,0.38)", fontSize: "1.5cqw", boxShadow: "0 0.12cqw 0 rgba(0,0,0,0.3)" }}>
                  {k}
                </span>
              ))}
            </div>
          ))}
        </div>
        )}
      </div>
      {children}
      {!chroma && (
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          {/* Plain see-through grain, not blended: blending the whole screen each frame is what a slow computer feels. */}
          <div className={`absolute -inset-[6%] ${alive ? "sermon-notes-grain" : ""}`} style={{ backgroundImage: GRAIN, backgroundSize: "200px 200px", opacity: 0.16 }} />
        </div>
      )}
    </div>
  );
}

export function SermonTitleNotes({ title, passages, kicker, chroma, moving, alive }: { title: string; passages: string[]; kicker?: string; chroma?: string; moving: boolean; alive: boolean }) {
  // Typed in, a letter at a time, as into the notes; all at once in a thumbnail or with less motion.
  const [typed, setTyped] = useState(() => (moving && !(typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) ? 0 : title.length));
  useEffect(() => {
    if (typed >= title.length) return;
    const t = setTimeout(() => setTyped((n) => n + 1), typed === 0 ? 450 : TYPE_MS);
    return () => clearTimeout(t);
  }, [typed, title.length]);
  const done = typed >= title.length;
  const size = titleSize(title.length);
  const words: CSSProperties = { fontFamily: FACE, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 0.98, color: "#fff", fontSize: `${size}cqw`, textShadow: "0 0.04em 0.4em rgba(0,0,0,0.45)" };
  return (
    <NotesFrame chroma={chroma} moving={moving} alive={alive} keyboard topBar>
      {/* The title, typed over the phone and wider than it, and the passages under it. */}
      {/* Between the phone's top bar and its keyboard, a little wider than the phone on both sides. */}
      <div className="absolute inset-x-0 top-[7.5cqw] bottom-[17cqw] flex items-center justify-center">
        <div className="max-w-[46cqw] text-center">
          {/* A sermon point's label ("Point 2"), small in yellow over its words. */}
          {kicker && (
            <p className={`mb-[1.4cqw] ${moving ? "sermon-title-sub" : ""}`} style={{ fontFamily: FACE, fontWeight: 700, color: YELLOW, fontSize: "2.1cqw", letterSpacing: "0.02em", animationDelay: "0ms" }}>
              {kicker}
            </p>
          )}
          <p className="text-balance" style={words}>
            {/* The whole title holds the space; the part not yet typed is there, unseen, so nothing reflows as it types. */}
            <span>{title.slice(0, typed)}</span>
            <span aria-hidden className={done ? "sermon-notes-caret" : ""} style={{ display: "inline-block", width: "0.06em", height: "0.85em", marginLeft: "0.04em", marginRight: "-0.1em", verticalAlign: "-0.06em", background: YELLOW }} />
            <span style={{ visibility: "hidden" }}>{title.slice(typed)}</span>
          </p>
          {passages.length > 0 && (
            <div className={`mt-[1.6cqw] flex flex-col items-center gap-[0.3cqw] ${done ? "sermon-title-sub" : "invisible"}`} style={{ fontFamily: FACE, fontWeight: 700, color: YELLOW, fontSize: `${passages.length === 1 ? 2.3 : passages.length === 2 ? 2 : 1.75}cqw`, letterSpacing: "-0.01em", lineHeight: 1.15 }}>
              {passages.map((p) => (
                <p key={p}>- {p}</p>
              ))}
            </div>
          )}
        </div>
      </div>
    </NotesFrame>
  );
}

/** A sermon point on the notes list: its label ("Point 2"), its words, and the verse it came with, if any. */
export interface NotesItem {
  label: string;
  text: string;
  scripture?: string;
}

/**
 * Sermon points as a list in the notes look (Show all, and points said
 * together): the same setting with no keyboard, the list's name small in
 * yellow, each point's number in yellow and its words in white, wider than
 * the phone like the title, coming in one after another (on screen already,
 * only a point added comes in). No top bar over a list. A long list
 * shrinks to fit the screen.
 */
export function SermonPointsNotes({ heading, items, chroma, moving, alive }: { heading?: string; items: NotesItem[]; chroma?: string; moving: boolean; alive: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  // The largest size (0.4 to 1 of the set one) at which the whole list fits.
  const [fit, setFit] = useState(1);
  const key = JSON.stringify(items);
  useLayoutEffect(() => {
    const outer = box.current;
    const inner = list.current;
    if (!outer || !inner) return;
    const measure = () => {
      let lo = 0.4;
      let hi = 1;
      inner.style.setProperty("--fit", "1");
      if (inner.scrollHeight <= outer.clientHeight) return setFit(1);
      for (let i = 0; i < 8; i++) {
        const mid = (lo + hi) / 2;
        inner.style.setProperty("--fit", String(mid));
        if (inner.scrollHeight <= outer.clientHeight) lo = mid;
        else hi = mid;
      }
      inner.style.setProperty("--fit", String(lo));
      setFit(lo);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(outer);
    void document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [key]);
  const n = items.length;
  // The first points come in one after another; once they're all in, one added comes in at once.
  const [settled, setSettled] = useState(!moving);
  useEffect(() => {
    if (settled) return;
    const t = setTimeout(() => setSettled(true), 150 + n * 140 + 700);
    return () => clearTimeout(t);
    // Once, from the first list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Fewer points, larger words.
  const base = n <= 2 ? 4.4 : n <= 3 ? 3.8 : n <= 5 ? 3.1 : 2.5;
  const numberOf = (label: string, i: number) => label.match(/(\d+)\s*$/)?.[1] ?? String(i + 1);
  return (
    <NotesFrame chroma={chroma} moving={moving} alive={alive} keyboard={false} topBar={false}>
      <div ref={box} className="absolute inset-x-0 top-[3.5cqw] bottom-[3cqw] flex items-center justify-center">
        <div ref={list} className="w-fit max-w-[60cqw]" style={{ "--fit": String(fit), fontFamily: FACE } as CSSProperties}>
          {heading && (
            <p className={`mb-[calc(1.6cqw*var(--fit))] ${moving ? "sermon-title-sub" : ""}`} style={{ fontWeight: 700, color: YELLOW, fontSize: "calc(2cqw * max(var(--fit), 0.7))", letterSpacing: "0.02em" }}>
              {heading}
            </p>
          )}
          <ol className="flex flex-col" style={{ gap: `calc(${(base * 0.42).toFixed(2)}cqw * var(--fit))` }}>
            {items.map((it, i) => {
              const verse = it.scripture && it.scripture !== items[i - 1]?.scripture ? it.scripture : "";
              return (
                <li key={`${it.label}|${it.text}`} className={`grid grid-cols-[auto_1fr] items-baseline gap-x-[0.5em] ${moving ? "sermon-title-sub" : ""}`} style={{ fontSize: `calc(${base}cqw * var(--fit))`, animationDelay: moving && !settled ? `${150 + i * 140}ms` : undefined }}>
                  <span className="tabular-nums" style={{ fontWeight: 800, color: YELLOW, letterSpacing: "-0.02em" }}>
                    {numberOf(it.label, i)}.
                  </span>
                  <span className="text-pretty" style={{ fontWeight: 800, color: "#fff", letterSpacing: "-0.03em", lineHeight: 1.04, textShadow: "0 0.04em 0.4em rgba(0,0,0,0.45)" }}>
                    {it.text}
                    {verse && (
                      <span className="mt-[0.2em] block" style={{ fontWeight: 600, fontSize: "0.42em", letterSpacing: 0, color: "rgba(255,255,255,0.55)" }}>
                        {verse}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </NotesFrame>
  );
}
