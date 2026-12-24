// A part of the service heard starting ("let's package our offering"), and
// the church's slides for it: the Slides console makes the offer
// (slides/slide-offers.tsx), whichever console is open shows it as a card,
// and the operator puts it up or puts it away. Never up by itself.

import { useSyncExternalStore } from "react";
import type { Slide } from "@/lib/scripture/bible";
import type { HeardMoment } from "./moments";

export interface SlideOffer {
  id: string;
  moment: HeardMoment;
  /** Its slides, in order: one, or each of the week's announcements. */
  slides: { id: string; title: string; slide: Slide }[];
  /** The one put up last from the card (-1: none yet). */
  last: number;
  /** Told each time one goes up from the card. */
  shown: (slideId: string) => void;
  /** Puts it up from the Slides console, open there. */
  openInSlides: (slideId: string) => void;
}

/** What the card says. */
export const HEARD_AS: Record<HeardMoment, string> = {
  welcome: "It sounds like the service is being welcomed.",
  first_timers: "It sounds like first timers are being welcomed.",
  offering: "It sounds like it's time for the offering.",
  announcements: "It sounds like the announcements are starting.",
  birthdays: "It sounds like birthdays are being celebrated.",
  prayer: "It sounds like it's time to pray.",
  closing: "It sounds like the service is closing.",
};

/** At most this many cards at once: the newest stay. */
const MOST = 2;

let offers: readonly SlideOffer[] = [];
const none: readonly SlideOffer[] = [];
const listeners = new Set<() => void>();
const set = (next: readonly SlideOffer[]) => {
  offers = next;
  listeners.forEach((l) => l());
};

/** A new offer, first in line; it takes the place of an earlier one for the same part. */
export const makeOffer = (o: SlideOffer) => set([o, ...offers.filter((x) => x.moment !== o.moment)].slice(0, MOST));
/** One of its slides went up from the card. */
export const offerShown = (id: string, last: number) => set(offers.map((o) => (o.id === id ? { ...o, last } : o)));
export const dropOffer = (id: string) => offers.some((o) => o.id === id) && set(offers.filter((o) => o.id !== id));
export const dropAllOffers = () => offers.length > 0 && set(none);
export const currentOffers = () => offers;

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const useSlideOffers = () => useSyncExternalStore(subscribe, currentOffers, () => none);
