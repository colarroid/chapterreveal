"use client";

import { useEffect } from "react";
import { confirmDialog } from "@/components/confirm";
import { FREE_SERVICE_HOURS } from "@/lib/plans";

// A church whose Pro plan has ended (migration 0045) is told when the
// console opens: once a day on each computer, until it's renewed on the
// admin site. Admins get See plans; everyone gets what changed.

const KEY = "reedark.planEnded";

export function PlanEnded({ churchId, endedOn, isAdmin }: { churchId: string; endedOn: string | null; isAdmin: boolean }) {
  useEffect(() => {
    if (!endedOn) return;
    const today = new Date().toISOString().slice(0, 10);
    const key = `${KEY}:${churchId}:${endedOn}`;
    try {
      if (localStorage.getItem(key) === today) return;
      localStorage.setItem(key, today);
    } catch {}
    const date = new Date(endedOn).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    void confirmDialog({
      title: "Your Pro plan has ended",
      body: `It ended on ${date}, so your church is on the Free plan now. Everything you made is kept, and every feature still works. Service time counts toward the Free plan's ${FREE_SERVICE_HOURS} hours again until it's renewed${isAdmin ? "" : ": let your church admin know"}.`,
      confirmLabel: isAdmin ? "See plans" : "OK",
      cancelLabel: isAdmin ? "Not now" : "Close",
    }).then((ok) => {
      // A new tab, so a service in progress isn't left.
      if (ok && isAdmin) window.open("/pricing", "_blank", "noopener");
    });
  }, [churchId, endedOn, isAdmin]);
  return null;
}
