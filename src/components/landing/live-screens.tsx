"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SlideView } from "@/components/slide-view";
import { preloadSermonTitle } from "@/components/sermon-title-view";
import type { Slide } from "@/lib/scripture/bible";
import { useReducedMotion } from "./use-playback";

// The home page's sermon points, drawn by the same component as the projector
// (slide-view.tsx), so what a visitor sees is what a church gets: a point on
// the main screen, and as a livestream subtitle.

/** A sermon's three points, and how long each stays up. */
const POINTS: Slide[] = ["Faith hears before it speaks", "Faith speaks before it sees", "Faith stands until it sees"].map((text, i) => ({
  kind: "text",
  point: true,
  label: `Point ${i + 1}`,
  heading: `Point ${i + 1}`,
  lines: [{ verse: 0, text }],
  translation: "",
}));
const POINT_MS = 10_000;

/** Whether the element is on screen now, and whether it ever has been. */
function useSeen<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [state, setState] = useState({ seen: false, inView: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setState((s) => ({ seen: s.seen || e.isIntersecting, inView: e.isIntersecting })), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return { ref, ...state };
}

/**
 * A flat, square card, its words at the top, the screen below in a soft
 * rounded rim: after the pair of cards on zaro.ai. Light or dark with the
 * site, on a section that's always dark. The rim, the corners and the tiles
 * are sized by the card (cqw), so they keep their proportions on a phone.
 */
function ScreenCard({ title, note, tiles, children }: { title: string; note: string; tiles?: ReactNode[]; children: ReactNode }) {
  return (
    <figure className="flex min-w-0 flex-col justify-between gap-5 overflow-clip bg-(--point-card) p-5 text-ink sm:p-6">
      <figcaption>
        <h3 className="text-[22px] leading-[1.21] font-medium text-balance sm:text-2xl">{title}</h3>
        <p className="mt-1.5 max-w-[30rem] text-[14.5px] leading-[1.55] text-ink/75">{note}</p>
      </figcaption>
      <div className="[container-type:inline-size]">
        <div className="relative pt-[5.2cqw] pb-[2cqw] sm:px-[2.6cqw]">
          <div className="rounded-[calc(7cqw*var(--smooth))] bg-surface-3/30 p-[2.2cqw]">
            <div className="relative aspect-video overflow-hidden rounded-[calc(4.8cqw*var(--smooth))] bg-black">{children}</div>
          </div>
          {tiles?.map((tile, i) => (
            <span
              key={i}
              aria-hidden
              className={`absolute grid size-[12.5cqw] place-items-center rounded-[calc(2.9cqw*var(--smooth))] bg-menu shadow-[0_0.5cqw_0.6cqw_rgb(0_0_0/0.09),0_2cqw_1.6cqw_rgb(0_0_0/0.05)] ${i ? "top-[12.5cqw] right-0" : "top-[1.6cqw] right-[14.5cqw]"}`}
            >
              {tile}
            </span>
          ))}
        </div>
      </div>
    </figure>
  );
}

/** A sermon's points, one after another: on the main screen, typed in as the church sees them, and the same one as a subtitle over the livestream's camera. */
export function PointScreens() {
  const { ref, seen, inView } = useSeen<HTMLDivElement>();
  const reduced = useReducedMotion();
  const [at, setAt] = useState(0);
  const point = POINTS[at];
  // The next point every ten seconds, round again after the last, only while they can be seen.
  useEffect(() => {
    if (!inView || reduced) return;
    const t = setInterval(() => setAt((n) => (n + 1) % POINTS.length), POINT_MS);
    return () => clearInterval(t);
  }, [inView, reduced]);
  // The type first, so the subtitle never changes face as it's read.
  useEffect(() => {
    void preloadSermonTitle();
  }, []);
  return (
    <div ref={ref} className="mt-12 grid gap-3 border border-white/20 p-3 sm:mt-14 lg:grid-cols-2">
      <ScreenCard title="On the main screen" note="The sermon's title and each point go up in the preacher's own words. Edit one or take it off in a click.">
        {seen && <SlideView slide={point} />}
      </ScreenCard>
      <ScreenCard
        title="As a subtitle on your livestream"
        note="Points get a link of their own for vMix or OBS, so the scripture can stay up in the hall."
        tiles={[
          <Image key="obs" src="/landing/obs.svg" alt="" width={64} height={64} unoptimized className="h-auto w-[8cqw]" />,
          <Image key="vmix" src="/landing/vmix.svg" alt="" width={64} height={64} unoptimized className="h-auto w-[6.4cqw]" />,
        ]}
      >
        <Image src="/landing/preacher-livestream.webp" alt="" fill sizes="(min-width: 1024px) 560px, 100vw" className="object-cover" />
        {/* Darker at the foot, where the words are. */}
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 to-transparent" />
        {/* The point's label, small and in the notes' yellow, over its words, both from the same left edge. */}
        <div className={`absolute inset-x-0 bottom-[7.5%] flex justify-center [container-type:inline-size] transition-opacity duration-300 ${seen ? "opacity-100" : "opacity-0"}`} style={{ fontFamily: "var(--font-inter-face), system-ui, sans-serif" }}>
          {/* All three in one place, so the left edge stays put as they change. */}
          <div className="grid text-left [text-shadow:0_0.05em_0.35em_rgb(0_0_0/0.8)]">
            {POINTS.map((p, i) => (
              <div key={p.label} aria-hidden={i !== at} className={`[grid-area:1/1] transition-opacity duration-300 ${i === at ? "opacity-100" : "opacity-0"}`}>
                <p className="mb-[0.3em] text-[max(9px,1.9cqw)] leading-[1.2] font-bold text-[#f5b80b]">{p.label}</p>
                <p className="text-[max(13px,3.6cqw)] leading-[1.15] font-extrabold tracking-[-0.02em] text-white">{p.lines[0].text}</p>
              </div>
            ))}
          </div>
        </div>
      </ScreenCard>
    </div>
  );
}
