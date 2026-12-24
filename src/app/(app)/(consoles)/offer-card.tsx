"use client";

import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { SlideView } from "@/components/slide-view";
import { Button, IconButton } from "@/components/ui";
import type { Slide } from "@/lib/scripture/bible";
import { MOMENT_NAMES } from "@/lib/slides/moments";
import { dropOffer, HEARD_AS, offerShown, useSlideOffers, type SlideOffer } from "@/lib/slides/slide-offers";
import { putUpHere, takeOffHere, useUpHere } from "./member-card";

// The church's slide for the part of the service just heard starting
// (slides/slide-offers.tsx): in the heard column of Scriptures, and floating
// over Song Lyrics and Slides. Show puts it up from the console that's open;
// the next verse, song line or slide takes its place, as anything would.

function OfferCard({ offer, onShow, up }: { offer: SlideOffer; onShow: (slideId: string) => void; /** What this console has up from a card. */ up: Slide | null }) {
  const at = offer.slides.findIndex((s) => s.slide === up);
  const count = offer.slides.length;
  const several = count > 1;
  const isUp = at >= 0;
  // Something else took its place (a verse, often): the same one can go back up.
  const wasUp = !isUp && offer.last >= 0;
  const i = isUp ? at : Math.max(0, offer.last);
  const shown = offer.slides[i];
  const show = (n: number) => {
    onShow(offer.slides[n].id);
    offerShown(offer.id, n);
  };
  const next = i + 1 < count && (isUp || wasUp);
  return (
    <article className="@container rounded-lg bg-accent-fill/10 p-3 ring-1 ring-accent/60">
      <div className="flex gap-3 @xs:gap-4">
        <div className={`corners-plain relative aspect-video w-24 shrink-0 self-start overflow-hidden rounded-md @xs:w-40 @md:w-52 ${isUp ? "ring-2 ring-negative" : ""}`}>
          <SlideView slide={shown.slide} muted still />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-start gap-2">
            <h3 className="min-w-0 flex-1 text-base leading-tight font-bold">{MOMENT_NAMES[offer.moment]} slide{several ? "s" : ""}</h3>
            <IconButton label="Put away" onClick={() => dropOffer(offer.id)} className="-mt-1.5 -mr-1 h-8 w-8">
              <X size={16} />
            </IconButton>
          </div>
          <p className="mt-0.5 text-sm leading-snug text-muted">
            {isUp ? `On screen${several ? `: ${i + 1} of ${count}` : ""}` : wasUp ? "It was on screen. Something else is up now." : HEARD_AS[offer.moment]}
          </p>
          <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
            {!isUp && (
              <Button size="sm" onClick={() => show(i)}>
                {wasUp ? "Show again" : "Show"}
              </Button>
            )}
            {next && (
              <Button size="sm" variant={isUp ? undefined : "secondary"} onClick={() => show(i + 1)}>
                Next
              </Button>
            )}
            {isUp && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  takeOffHere();
                  // The last of them, taken off: the card has done its work.
                  if (!next) dropOffer(offer.id);
                }}
              >
                Take off
              </Button>
            )}
            {several && !isUp && !wasUp && <span className="text-xs text-faint">{count} slides</span>}
          </div>
        </div>
      </div>
    </article>
  );
}

/** The cards for the console that's open. */
function Offers() {
  const offers = useSlideOffers();
  const path = usePathname();
  const up = useUpHere();
  return offers.map((o) => (
    <OfferCard
      key={o.id}
      offer={o}
      up={up}
      onShow={(slideId) => {
        const s = o.slides.find((x) => x.id === slideId);
        if (!s) return;
        // Slides puts it up as one of its own, open there to step on from.
        if (path === "/slides") return o.openInSlides(slideId);
        if (putUpHere(s.slide)) o.shown(slideId);
      }}
    />
  ));
}

/** In Scriptures' heard column. */
export const OffersHeard = Offers;

/** Over Song Lyrics and Slides: bottom right. In a small window only the newest, so it covers little. */
export function OffersFloating() {
  const offers = useSlideOffers();
  const path = usePathname();
  if (!offers.length || (path !== "/songs" && path !== "/slides")) return null;
  return (
    <div role="status" className="console fixed right-4 bottom-4 z-40 flex w-[min(400px,calc(100vw-32px))] flex-col gap-2 *:bg-surface *:shadow-pop max-xl:[&>*:nth-child(n+2)]:hidden [@media(max-height:699px)]:[&>*:nth-child(n+2)]:hidden">
      <Offers />
    </div>
  );
}
