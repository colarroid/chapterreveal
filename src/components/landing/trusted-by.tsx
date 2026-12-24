import type { CSSProperties } from "react";
import { Reveal } from "./reveal";

// The strip under the hero, laid out after titan.com's: a line of words on
// the left and the churches' logos on the right, all in the page's own ink
// (so they sit together, in light and dark), each turning its own colours
// when it's pointed at.
//
// Only churches that have said yes are here. The ink copies (…-ink.webp)
// are shapes the page fills in.
const CHURCHES = [
  // Its "HOPE" is white, which wouldn't show on a light page: only the red is laid over the ink.
  { name: "The Hope Nation Church", ink: "hope-nation-ink", colour: "hope-nation-red", ratio: 123 / 56 },
  { name: "The Redeemed Christian Church of God", ink: "rccg-ink", colour: "rccg", ratio: 1 },
  { name: "The Habitat Church", ink: "habitat-ink", colour: "habitat", ratio: 97 / 56 },
  { name: "New Heritage Baptist Church", ink: "new-heritage-ink", colour: "new-heritage", ratio: 1 },
  { name: "CLC Maryland", ink: "clc-maryland-ink", colour: "clc-maryland", ratio: 1 },
  { name: "City of Christ", ink: "city-of-christ-ink", colour: "city-of-christ", ratio: 300 / 169 },
];

const file = (name: string) => `/landing/churches/${name}.webp`;

export function TrustedBy() {
  return (
    <Reveal as="section" className="bg-bg">
      <div className="mx-auto flex max-w-[80rem] flex-col items-center gap-7 px-5 pt-10 pb-4 sm:px-12 lg:flex-row lg:justify-between lg:pt-12 lg:pb-2">
        <h2 className="reveal-fade text-[18px] leading-tight lg:text-[24px]">Trusted by media teams at</h2>
        <ul className="flex w-full max-w-[22rem] items-center justify-between lg:w-[55%] lg:max-w-none">
          {CHURCHES.map((c, i) => (
            <li key={c.name} className="reveal-fade" style={{ "--delay": `${0.1 + i * 0.12}s` } as CSSProperties}>
              <span
                role="img"
                aria-label={c.name}
                title={c.name}
                className="group relative block h-7 lg:h-8"
                style={{ aspectRatio: c.ratio }}
              >
                <span aria-hidden className="absolute inset-0 bg-ink" style={{ mask: `url(${file(c.ink)}) center / 100% 100% no-repeat` }} />
                {/* eslint-disable-next-line @next/next/no-img-element -- a few-KB WebP, already sized */}
                <img
                  src={file(c.colour)}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="absolute inset-0 size-full opacity-0 transition-opacity duration-500 ease-in-out group-hover:opacity-100"
                />
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Reveal>
  );
}
