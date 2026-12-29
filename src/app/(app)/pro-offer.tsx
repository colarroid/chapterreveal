"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { ChurchAddress } from "@/components/church-address";
import { offerPutAway } from "@/lib/pro-offer";
import { isListening } from "./(consoles)/scriptures/use-live-service";

// Three months of Pro, offered to a Free church's admin when they come back
// to the app (who and when: public.pro_offer, migration 0132). It opens once,
// just after the app does, and never over a service. "Not now" puts it away
// for a week on this computer; a claim, for good.

const AFTER_MS = 1200;
const key = (churchId: string) => `reedark.pro-offer.${churchId}`;

const ProOfferDialog = dynamic(() => import("./pro-offer-dialog"), { ssr: false });

export interface OfferFor {
  churchId: string;
  churchName: string;
  firstName: string;
  lastName: string;
  phone: string;
  address: ChurchAddress;
  /** What Pro costs them, "₦13,000". */
  price: string;
}

export function ProOffer(offer: OfferFor) {
  const { churchId } = offer;
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        if (offerPutAway(localStorage.getItem(key(churchId)), Date.now())) return;
      } catch {}
      if (!isListening()) setOpen(true);
    }, AFTER_MS);
    return () => clearTimeout(t);
  }, [churchId]);

  if (!open) return null;
  return (
    <ProOfferDialog
      offer={offer}
      onClose={() => {
        setOpen(false);
        try {
          localStorage.setItem(key(churchId), String(Date.now()));
        } catch {}
      }}
    />
  );
}
