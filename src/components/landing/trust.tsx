"use client";

import { ArrowLeft, ArrowRight, Monitor, Timer } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Reveal, Words } from "./reveal";

// "Trusted by" with quotes from churches, laid out after parloa.com's trust
// slider: the round previous and next buttons on the left, the headline and
// a row of badges on the right, then a row of tall dark cards (281 x 400,
// 20 px apart, 6 px corners) that scrolls sideways, each with the quote at
// the top and who said it at the foot.
//
// Only real words from real churches, given with their permission, go on
// the live site. Until there are some, the sample cards below show on
// localhost only, so the section can be reviewed, and the section is left
// out of the live site.

interface Quote {
  text: string;
  name: string;
  /** Their department or role. */
  role: string;
  church: string;
  /** The church's logo, small above the name (public/landing/churches, 56 px tall for sharp screens). */
  logo?: { src: string; width: number };
  /** The card's background, in the church's own colours; otherwise one of the dark tints. */
  tint?: string;
  /**
   * Not cleared for the live site: shown on localhost only. "draft": real
   * people's words we've drafted, waiting for them to approve; "sample": a
   * placeholder for a church still to come.
   */
  pending?: "draft" | "sample";
}

// Only real words, approved by the person named, go live: remove `pending`
// from a quote once they've said yes.
const QUOTES: Quote[] = [
  {
    // Approved.
    text: "The verse is on the screen almost as soon as the pastor says it. Our team watches the service now instead of hunting for references.",
    name: "Ezekiel",
    role: "Media department",
    church: "The Hope Nation Church",
    logo: { src: "/landing/churches/hope-nation.webp", width: 123 },
    // Hope Nation's red into black.
    tint: "linear-gradient(160deg, #c0393b, #6a1719 50%, #0a0a0a)",
  },
  {
    // His own words (punctuation only).
    text: "Using ReedArk is mind-blowing. They have features we use every week, and migrating was seamless.",
    name: "Michael",
    role: "Media department",
    church: "The Habitat Church",
    logo: { src: "/landing/churches/habitat.webp", width: 97 },
    // Habitat's leaf brown, their sun's gold rising from the corner away from
    // the words (white on gold wouldn't read), and a touch of their red.
    tint: "radial-gradient(circle at 95% 105%, #f9ae22 0%, rgb(249 174 34 / 0.55) 22%, transparent 55%), radial-gradient(circle at 0% 100%, rgb(228 31 38 / 0.45), transparent 45%), linear-gradient(170deg, #5a1a14, #4a1512 55%, #2c0b09)",
  },
  {
    // Her own words (a full stop added).
    text: "ReedArk has made projecting Bible verses and worship lyrics so much easier. It saves time and helps me focus more on the word during service.",
    name: "Ife",
    role: "Media department",
    church: "CLC Maryland",
    logo: { src: "/landing/churches/clc-maryland.webp", width: 56 },
    // CLC's logo: bright orange at the top into deep red.
    tint: "linear-gradient(160deg, #f47a20, #e2461a 55%, #c81e10)",
  },
  {
    // His own words (a full stop added).
    text: "What I love about ReedArk is the flexibility it gives us with projection. We can manage different screen outputs for different needs, whether it's the main church screen or the livestream. It makes coordinating our visuals so much easier and helps us deliver a better experience during services.",
    name: "Daniel",
    role: "Media department",
    church: "RCCG",
    logo: { src: "/landing/churches/rccg.webp", width: 56 },
    // RCCG's deep blue, with their green coming in from the foot.
    tint: "radial-gradient(circle at 10% 110%, rgb(0 140 69 / 0.85), transparent 55%), linear-gradient(165deg, #0b2a6b, #0a1f52 55%, #061433)",
  },
]

/** Figures shown as badges under the headline (Parloa shows review ratings here). */
const BADGES: { source: ReactNode; value: ReactNode; label: string }[] = [
  { label: "Speech to screen: under 500ms", source: <Timer size={15} strokeWidth={1.5} aria-hidden />, value: "< 500ms" },
  {
    label: "Projection outputs: 6",
    source: "Projection outputs",
    value: (
      <span className="inline-flex items-center gap-1.5">
        <Monitor size={15} strokeWidth={1.5} aria-hidden /> 6
      </span>
    ),
  },
];

// Each card gets one of the church looks' dark gradients behind its words.
const TINTS = [
  "linear-gradient(160deg, #0b3d24, #02060a)",
  "linear-gradient(160deg, #3b0f6b, #06020f)",
  "linear-gradient(160deg, #0b1a3a, #020617)",
  "linear-gradient(160deg, #7c2d12, #1c0a05)",
  "linear-gradient(160deg, #1d1d1d, #050505)",
];

const shown = QUOTES.filter((q) => !q.pending || process.env.NODE_ENV !== "production");

/**
 * The quotes one at a time, for the contact page (after parloa.com's): a
 * quote mark, the words, then who said it, the next sliding in every few
 * seconds. Hovering or focusing holds it; with reduced motion it still
 * moves on, without sliding.
 */
export function QuoteRotator() {
  const [i, setI] = useState(0);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held || shown.length < 2) return;
    const t = setTimeout(() => setI((n) => (n + 1) % shown.length), 7000);
    return () => clearTimeout(t);
  }, [i, held]);
  if (shown.length === 0) return null;
  const q = shown[i];
  return (
    <figure
      className="max-w-[26rem]"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      aria-live="polite"
    >
      <span aria-hidden className="block font-serif text-[40px] leading-none text-white/80">&ldquo;</span>
      {/* Keyed by the quote, so each one slides in afresh. */}
      <div key={i} className="animate-quote-in motion-reduce:animate-none">
        <blockquote className="mt-3 type-small text-white/90">{q.text}</blockquote>
        <figcaption className="mt-5 type-caption text-white/60">
          <span className="block text-white/85">{q.name}</span>
          {q.role}, {q.church}
        </figcaption>
      </div>
      {shown.length > 1 && (
        <div className="mt-6 flex gap-1.5">
          {shown.map((s, n) => (
            <button
              key={s.name}
              type="button"
              onClick={() => setI(n)}
              aria-label={`Quote from ${s.name}, ${s.church}`}
              aria-current={n === i}
              className={`h-1 rounded-full transition-all duration-[var(--speed-md)] ${n === i ? "w-6 bg-white" : "w-3 bg-white/30 hover:bg-white/50"}`}
            />
          ))}
        </div>
      )}
    </figure>
  );
}

export function TrustSlider() {
  const track = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(0);
  const [offset, setOffset] = useState(0);
  const [last, setLast] = useState(0);
  const swipe = useRef<number | null>(null);

  // Slides one card (and its gap) at a time; the last stop leaves the final
  // card level with the content's right edge.
  const place = useCallback((i: number) => {
    const el = track.current;
    const card = el?.firstElementChild as HTMLElement | null;
    if (!el || !card) return;
    const step = card.offsetWidth + 20;
    // (The width the row overflows to leaves out the last card's margin.)
    const max = Math.max(0, el.scrollWidth - el.clientWidth);
    const lastIndex = Math.ceil(max / step);
    const next = Math.max(0, Math.min(i, lastIndex));
    setIndex(next);
    setLast(lastIndex);
    setOffset(Math.min(next * step, max));
  }, []);
  useEffect(() => {
    place(0);
    const on = () => place(0);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, [place]);

  if (shown.length === 0) return null;

  const atStart = index === 0;
  const atEnd = index >= last;
  const control = (on: boolean) =>
    `grid h-[42px] w-[42px] place-items-center rounded-full border-[0.8px] transition-colors duration-[var(--speed-md)] ${
      on ? "border-ink/60 text-ink hover:bg-ink hover:text-bg" : "border-line-strong text-faint"
    }`;

  return (
    // The row runs on past the content to the window's edge; the section clips it.
    <Reveal as="section" className="overflow-x-clip bg-bg py-16">
      <div className="mx-auto max-w-[80rem] px-5 sm:px-12">
        <div className="grid gap-8 lg:grid-cols-2 lg:gap-5">
          {/* The controls sit at the foot of the left half, level with the badges. */}
          <div className="order-2 flex items-end gap-1 lg:order-1">
            <button type="button" aria-label="Previous quotes" disabled={atStart} onClick={() => place(index - 1)} className={control(!atStart)}>
              <ArrowLeft size={16} />
            </button>
            <button type="button" aria-label="Next quotes" disabled={atEnd} onClick={() => place(index + 1)} className={control(!atEnd)}>
              <ArrowRight size={16} />
            </button>
          </div>
          <div className="order-1 lg:order-2">
            <h2 className="type-display lg:mt-3">
              <Words text="Trusted by church media teams." />
            </h2>
            <ul className="reveal-fade mt-12 -ml-5 flex flex-wrap gap-2" style={{ "--delay": "0.5s" } as CSSProperties}>
              {BADGES.map((b, i) => (
                // A thin divider between badges, as on Parloa's.
                <li key={b.label} aria-label={b.label} className="relative flex items-center gap-2.5 px-5 py-[5px]">
                  {i > 0 && <span aria-hidden className="absolute top-1/2 left-0 h-6 w-px -translate-y-1/2 bg-line-strong" />}
                  <span aria-hidden className="type-small flex items-center">{b.source}</span>
                  <span aria-hidden className="text-sm leading-[1.4] font-medium [text-box:cap_alphabetic]">{b.value}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="reveal-fade mt-[90px]" style={{ "--delay": "0.4s" } as CSSProperties}>
          <ul
            ref={track}
            className="flex touch-pan-y transition-transform motion-reduce:transition-none"
            style={{ transform: `translateX(${-offset}px)`, transitionDuration: "var(--speed-xl)", transitionTimingFunction: "var(--ease-soft)" }}
            // A swipe moves it a card along, as the arrows do.
            onPointerDown={(e) => {
              swipe.current = e.clientX;
            }}
            onPointerUp={(e) => {
              if (swipe.current === null) return;
              const dx = e.clientX - swipe.current;
              swipe.current = null;
              if (Math.abs(dx) > 40) place(index + (dx < 0 ? 1 : -1));
            }}
          >
            {shown.map((q, i) => (
              // Four to the content's width on a desktop, 20 px apart, 281 x 400 in proportion.
              <li
                key={i}
                className="relative mr-5 flex aspect-[281/400] w-[78%] shrink-0 flex-col rounded-md p-6 text-white sm:w-[calc((100%-20px)/2)] lg:w-[calc((100%-60px)/4)]"
              >
                {/* Parloa's 281 x 400 at least; taller when a long quote needs it (the row matches the tallest). */}
                <div aria-hidden className="absolute inset-0 rounded-md" style={{ background: q.tint ?? TINTS[i % TINTS.length] }} />
                <div aria-hidden className="absolute inset-0 rounded-md bg-[radial-gradient(circle_at_80%_10%,rgba(255,255,255,0.12),transparent_55%)]" />
                {/* Localhost only: what still needs approving before it can go live. */}
                {q.pending && (
                  <span className="relative mb-3 w-fit rounded-sm bg-white/20 px-1.5 py-0.5 font-mono text-[9px] tracking-wide uppercase">
                    {q.pending === "draft" ? "Draft · needs approval" : "Sample"}
                  </span>
                )}
                <blockquote className="relative type-small">“{q.text}”</blockquote>
                <footer className="relative mt-auto pt-[42px]">
                  {q.logo && (
                    // eslint-disable-next-line @next/next/no-img-element -- a few-KB WebP, already sized
                    <img
                      src={q.logo.src}
                      // The church's name is written just below, so the logo itself is decorative.
                      alt=""
                      width={q.logo.width / 2}
                      height={28}
                      loading="lazy"
                      decoding="async"
                      className="mb-3 h-7 w-auto drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]"
                    />
                  )}
                  <p className="type-caption">
                    {q.name}, {q.role}
                  </p>
                  <p className="mt-2 type-caption opacity-50">{q.church}</p>
                </footer>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Reveal>
  );
}
