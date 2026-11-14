"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

// The home page hero's background: Originkit's Tornado, Variant 2
// (./tornado.tsx), its lines in the brand green on the site's own green-black. It is loaded after the page has drawn, so three.js is never
// part of the first download and the headline is never waiting on it. Phones
// get fewer dots: 8,000 is a lot of work for a small graphics chip.

const Tornado = dynamic(() => import("./tornado"), { ssr: false });

/** Dots on a phone-width screen, where the form is also much smaller. */
const PHONE_DOTS = 3000;

export function HeroTornado() {
  const [dots, setDots] = useState<number | null>(null);
  useEffect(() => {
    // After the first paint, and only in the browser.
    const id = requestAnimationFrame(() => setDots(window.matchMedia("(max-width: 767px)").matches ? PHONE_DOTS : 8000));
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {dots !== null && <Tornado background="#030d07" lineOptions={{ color: "#1ed760" }} dotOptions={{ count: dots }} />}
      {/* Darker towards the foot and the left, where the headline and buttons sit. */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#030d07]/85 via-[#030d07]/20 to-transparent" />
      <div className="absolute inset-0 hidden bg-gradient-to-r from-[#030d07]/60 via-transparent to-transparent lg:block" />
    </div>
  );
}
