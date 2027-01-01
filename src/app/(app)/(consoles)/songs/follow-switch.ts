"use client";

import { useCallback, useEffect, useState } from "react";

const FOLLOW_KEY = "reedark.followSinging";

/**
 * Song Lyrics' Follow switch. Off at the start of every service, for every
 * church, and on only for the service it's turned on in: kept over a refresh
 * or a turn in Scriptures, on this computer, and off again for the next one
 * (the owner, 2027-01-01: left on, it moves next Sunday's lyrics with nobody
 * expecting it).
 */
export function useFollowSwitch(serviceId: string | null) {
  const [onFor, setOnFor] = useState<string | null>(null);
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- this computer's choice, known only in the browser
      setOnFor(localStorage.getItem(FOLLOW_KEY));
    } catch {}
  }, []);
  const follow = serviceId !== null && onFor === serviceId;
  const toggleFollow = useCallback(() => {
    // Nothing to follow before the service starts (the song panel is covered till then).
    if (!serviceId) return;
    setOnFor(follow ? null : serviceId);
    try {
      if (follow) localStorage.removeItem(FOLLOW_KEY);
      else localStorage.setItem(FOLLOW_KEY, serviceId);
    } catch {}
  }, [serviceId, follow]);
  return { follow, toggleFollow };
}
