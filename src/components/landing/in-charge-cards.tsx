"use client";

import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

// Who it's built for: a row of tall cards, each a picture of the product above a
// title and a few lines. They sit side by side where there's room; on a narrower
// screen the row swipes sideways, with arrows at its foot.

/** Its own colours, since it's a picture of the product: the same in light and dark. */
function PastorPicture() {
  return (
    <div className="flex h-full flex-col justify-center bg-[#06371d] p-5 sm:p-6">
      <div className="rounded-xl bg-white p-4 text-[#121212] shadow-[0_18px_40px_rgba(0,0,0,0.3)]">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] font-bold">Summary</p>
          <span className="rounded-full bg-[#fdf1d8] px-2 py-0.5 text-[11px] font-semibold text-[#8a5a00]">Waiting for approval</span>
        </div>
        <p className="mt-3 text-[11px] text-[#5e6066]">Title</p>
        <p className="text-[13px] font-semibold">Strength for the Waiting Season</p>
        <p className="mt-2.5 text-[11px] text-[#5e6066]">Preacher</p>
        <p className="text-[13px] font-semibold">Pastor David Okoro</p>
        <div className="mt-3 space-y-1.5" aria-hidden>
          <div className="h-1.5 w-full rounded-full bg-[#e6e8ea]" />
          <div className="h-1.5 w-11/12 rounded-full bg-[#e6e8ea]" />
          <div className="h-1.5 w-3/4 rounded-full bg-[#e6e8ea]" />
        </div>
        <p className="mt-4 rounded-full bg-[#1ed760] py-2 text-center text-[12px] font-bold text-black">Approve and publish</p>
      </div>
    </div>
  );
}

function MemberPicture() {
  return (
    <div className="relative h-full overflow-hidden bg-[linear-gradient(165deg,#0a7d3c,#1ed760_60%,#a9edb4)]">
      <Image src="/brand/companion-phone.webp" alt="" width={1200} height={2000} sizes="(min-width: 1024px) 340px, 300px" className="absolute top-[8%] left-1/2 h-auto w-[92%] max-w-none -translate-x-1/2 drop-shadow-[0_20px_30px_rgba(0,0,0,0.3)]" />
    </div>
  );
}

function MediaPicture() {
  const steps = ["Service ended", "Sermon's parts joined", "Summary drafted", "Sent for approval"];
  return (
    <div className="flex h-full flex-col justify-center bg-[#0a0f0b] p-5 sm:p-6">
      <p className="text-[13px] font-semibold text-white/60">After every service</p>
      <ul className="mt-4 space-y-2.5">
        {steps.map((s) => (
          <li key={s} className="flex items-center gap-2.5 rounded-xl bg-white/[0.07] px-3.5 py-3 text-[14px] font-medium text-white ring-1 ring-white/10">
            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#1ed760] text-black">
              <Check size={12} strokeWidth={3} aria-hidden />
            </span>
            {s}
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[13px] text-white/60">Nothing to do at the desk.</p>
    </div>
  );
}

const CARDS = [
  {
    title: "For pastors",
    body: "Nothing reaches members until it's approved, and you can unpublish it at any time. The AI is told to stay with what was preached and leave out names, prayer requests and testimonies, and you check that it did.",
    Picture: PastorPicture,
  },
  {
    title: "For members",
    body: "Every approved sermon from your church, newest first, with nothing to install. The overview, key points and questions for the week, with each scripture written out. Save the ones you want to come back to.",
    Picture: MemberPicture,
  },
  {
    title: "For media teams",
    body: "It runs by itself after the service, with no extra work at the desk. A sermon stopped and started again is joined into one summary, and several services in a day are kept apart.",
    Picture: MediaPicture,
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
        {CARDS.map(({ title, body, Picture }) => (
          <li key={title} className="w-[82%] max-w-[22.5rem] shrink-0 snap-start scroll-ml-5 sm:scroll-ml-12 lg:w-auto lg:max-w-none">
            <div aria-hidden className="aspect-[4/5] overflow-hidden rounded-[4px]">
              <Picture />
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
