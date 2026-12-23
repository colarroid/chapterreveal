"use client";

import { X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { HoverLink } from "./hover-link";

// The current offer, in a bar along the bottom of the public pages: dark,
// the words in white, a green button, and a close button. Closed, it stays
// closed on this browser until the offer (its id) changes.

/** Off until churches can pay online (the payment gateway): set to true to bring it back. */
const ON: boolean = false;
const OFFER = {
  id: "first-year-33",
  text: "Limited time offer! Get 33% off your first year.",
  cta: { href: "/pricing?billing=yearly", label: "See pricing" },
};
/** Not here: whoever's on it is already writing to us, and the bar can sit over the form's button. */
const NOT_ON = "/contact";
const KEY = `reedark.offer.${OFFER.id}`;

export function PromoBar() {
  // Shown once the page is up, so a bar someone closed never flashes back.
  const [ready, setOpen] = useState(false);
  const open = usePathname() !== NOT_ON && ready && ON;
  useEffect(() => {
    let closed = false;
    try {
      closed = localStorage.getItem(KEY) === "closed";
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- known only in the browser
    if (!closed) setOpen(true);
  }, []);
  // While it's up, the page knows (html[data-promo]), so the home page's hero
  // can keep its buttons clear of the bar.
  useEffect(() => {
    if (!open) return;
    document.documentElement.dataset.promo = "open";
    return () => {
      delete document.documentElement.dataset.promo;
    };
  }, [open]);
  if (!open) return null;
  const close = () => {
    setOpen(false);
    try {
      localStorage.setItem(KEY, "closed");
    } catch {}
  };
  return (
    <>
      {/* Room at the foot of the page, so the bar never covers the footer.
          Phones don't get the bar: it would take too much of the screen. */}
      <div aria-hidden className="hidden h-[68px] sm:block" />
      <aside
        aria-label="Offer"
        className="animate-promo-in fixed inset-x-0 bottom-0 z-40 max-sm:hidden bg-[#030d07] text-white shadow-[0_-8px_30px_rgba(0,0,0,0.25)] motion-reduce:animate-none"
      >
        <div className="mx-auto flex max-w-[80rem] items-center gap-5 px-12 py-3.5">
          <p className="min-w-0 flex-1 text-[15px] leading-snug font-semibold">
            <span aria-hidden>🎉 </span>
            {OFFER.text}
            <span aria-hidden> 🎉</span>
          </p>
          <HoverLink
            href={OFFER.cta.href}
            className="type-button inline-flex h-10 shrink-0 items-center rounded-full bg-[#1ed760] px-5 text-black transition-[filter] duration-[var(--speed-md)] hover:brightness-105"
          >
            {OFFER.cta.label}
          </HoverLink>
          <button
            type="button"
            onClick={close}
            aria-label="Close the offer"
            className="-mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white"
          >
            <X size={16} />
          </button>
        </div>
      </aside>
    </>
  );
}
