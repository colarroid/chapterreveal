"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

// The home page hero's background: Originkit's Tornado, Variant 2
// (./tornado.tsx), its lines in the brand green on the site's own green-black.
// It starts once the page has loaded and the browser is idle, so the headline
// and the buttons never wait on it. Phones get fewer dots.

const Tornado = dynamic(() => import("./tornado"), { ssr: false });

/** Dots on a phone-width screen, where the form is also much smaller. */
const PHONE_DOTS = 3000;

/** Runs `then` once the page has loaded and the browser has a quiet moment. */
function whenIdle(then: () => void) {
  let cancel = () => {};
  const wait = () => {
    // Safari has no requestIdleCallback.
    if ("requestIdleCallback" in window) {
      const id = requestIdleCallback(then, { timeout: 2000 });
      cancel = () => cancelIdleCallback(id);
    } else {
      const id = setTimeout(then, 200);
      cancel = () => clearTimeout(id);
    }
  };
  if (document.readyState === "complete") wait();
  else {
    addEventListener("load", wait, { once: true });
    cancel = () => removeEventListener("load", wait);
  }
  return () => cancel();
}

export function HeroTornado() {
  const [dots, setDots] = useState<number | null>(null);
  useEffect(() => whenIdle(() => setDots(window.matchMedia("(max-width: 767px)").matches ? PHONE_DOTS : 8000)), []);

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {dots !== null && <Tornado background="#030d07" lineColor="#1ed760" dots={dots} />}
      {/* Darker towards the foot and the left, where the headline and buttons sit. */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#030d07]/85 via-[#030d07]/20 to-transparent" />
      <div className="absolute inset-0 hidden bg-gradient-to-r from-[#030d07]/60 via-transparent to-transparent lg:block" />
    </div>
  );
}
