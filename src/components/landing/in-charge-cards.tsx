"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

// Who it's built for: a row of tall cards, each a photograph above a
// title and a few lines. They sit side by side where there's room; on a narrower
// screen the row swipes sideways, with arrows at its foot.

const CARDS = [
  {
    title: "For pastors",
    body: "Nothing reaches members until it's approved, and you can unpublish it at any time. The AI is told to stay with what was preached and leave out names, prayer requests and testimonies, and you check that it did.",
    image: "/landing/for-pastors.webp",
    alt: "A pastor on stage holding a Bible, preaching to a full church",
  },
  {
    title: "For members",
    body: "Every approved sermon from your church, newest first, with nothing to install. The overview, key points and questions for the week, with each scripture written out. Save the ones you want to come back to.",
    image: "/landing/for-members.webp",
    alt: "Church members with their hands raised in worship",
  },
  {
    title: "For media teams",
    body: "It runs by itself after the service, with no extra work at the desk. A sermon stopped and started again is joined into one summary, and several services in a day are kept apart.",
    image: "/landing/for-media-teams.webp",
    alt: "A church media desk, with a monitor showing the singers on stage",
  },
];

export function InChargeCards() {
  const row = useRef<HTMLUListElement>(null);
  const [can, setCan] = useState({ back: false, on: false });

  const measure = useCallback(() => {
    const el = row.current;
    if (el) setCan({ back: el.scrollLeft > 4, on: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);

  function move(direction: 1 | -1) {
    const el = row.current;
    const card = el?.querySelector("li");
    if (!el || !card) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: direction * (card.getBoundingClientRect().width + 20), behavior: calm ? "auto" : "smooth" });
  }

  const arrow = "grid h-[52px] w-[52px] place-items-center rounded-full bg-surface-2 text-ink transition-colors hover:bg-surface-3 disabled:text-faint disabled:hover:bg-surface-2";

  return (
    <>
      <ul
        ref={row}
        onScroll={measure}
        // To the page's edge on a narrow screen, so the next card shows it's there.
        className="-mx-5 flex snap-x snap-mandatory gap-5 overflow-x-auto scroll-smooth px-5 [scrollbar-width:none] sm:-mx-12 sm:px-12 lg:mx-0 lg:grid lg:grid-cols-3 lg:gap-9 lg:overflow-visible lg:px-0"
      >
        {CARDS.map(({ title, body, image, alt }) => (
          <li key={title} className="w-[82%] max-w-[22.5rem] shrink-0 snap-start scroll-ml-5 sm:scroll-ml-12 lg:w-auto lg:max-w-none">
            <div className="relative aspect-[4/5] overflow-hidden rounded-[4px] bg-[#0a0f0b]">
              <Image src={image} alt={alt} fill sizes="(min-width: 1024px) 30vw, 82vw" className="object-cover" />
            </div>
            <h3 className="mt-4 text-[18px] leading-6 font-medium">{title}</h3>
            <p className="mt-3 text-[16px] leading-6 font-light text-ink/80">{body}</p>
          </li>
        ))}
      </ul>
      {(can.back || can.on) && (
        <div className="mt-8 flex justify-end gap-2 lg:hidden">
          <button type="button" aria-label="Previous" disabled={!can.back} onClick={() => move(-1)} className={arrow}>
            <ArrowLeft size={20} aria-hidden />
          </button>
          <button type="button" aria-label="Next" disabled={!can.on} onClick={() => move(1)} className={arrow}>
            <ArrowRight size={20} aria-hidden />
          </button>
        </div>
      )}
    </>
  );
}
