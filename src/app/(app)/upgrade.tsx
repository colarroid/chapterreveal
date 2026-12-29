"use client";

import { X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { PricingPlans } from "@/app/pricing/plans";
import { FREE_SERVICE_HOURS, type Price } from "@/lib/plans";

// A Free church that has used its service time can't use the consoles until
// it upgrades. The upgrade sheet opens with every page of the app, and any
// click or key in the Scriptures, Song Lyrics or Slides console brings it
// back. Settings and History stay usable. (Decided on the server in
// ../layout.tsx; the transcription route refuses listening as well.)

const Upgrade = createContext<{ locked: boolean; show: () => void }>({ locked: false, show: () => {} });
export const useUpgrade = () => useContext(Upgrade);

export function UpgradeProvider({ locked, price, claimed = false, children }: { locked: boolean; price: Price; claimed?: boolean; children: ReactNode }) {
  // Open from the start when locked: the first thing seen after signing in.
  const [open, setOpen] = useState(locked);
  const show = useCallback(() => setOpen(true), []);
  return (
    <Upgrade.Provider value={{ locked, show }}>
      {children}
      {locked && open && <UpgradeSheet price={price} claimed={claimed} onClose={() => setOpen(false)} />}
    </Upgrade.Provider>
  );
}

/**
 * The consoles while locked: drawn as usual but out of reach. A see-through
 * layer over them takes every click, and keys (the consoles' shortcuts)
 * stop here; either opens the upgrade sheet.
 */
export function ConsoleLock({ children }: { children: ReactNode }) {
  const { locked, show } = useUpgrade();
  useEffect(() => {
    if (!locked) return;
    const onKey = (e: KeyboardEvent) => {
      // The sheet's own keys (Tab, Esc, Enter on its buttons) go through.
      if ((e.target as Element | null)?.closest?.("[data-upgrade-sheet]")) return;
      if (["Shift", "Control", "Alt", "Meta", "Tab"].includes(e.key)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      show();
    };
    // Capturing on the window, so it runs before the consoles' own handlers.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [locked, show]);
  if (!locked) return <>{children}</>;
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {/* inert: nothing inside can be focused or clicked. */}
      <div inert className="flex min-h-0 flex-1 flex-col">
        {children}
      </div>
      <button type="button" aria-label="Upgrade to Pro to use the console" onClick={show} className="absolute inset-0 z-30 cursor-pointer" />
    </div>
  );
}

function UpgradeSheet({ price, claimed, onClose }: { price: Price; /** Three months of Pro claimed, not turned on yet (migration 0132). */ claimed: boolean; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    // The page behind doesn't scroll while it's open.
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);
  return (
    <div
      data-upgrade-sheet
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-title"
      className="animate-slide-fade fixed inset-0 z-[100] overflow-y-auto bg-bg"
    >
      <button
        ref={close}
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="fixed top-4 right-4 z-10 grid h-10 w-10 place-items-center rounded-full bg-surface text-ink transition hover:bg-surface-2 sm:top-6 sm:right-6"
      >
        <X size={18} />
      </button>
      <div className="mx-auto grid min-h-full max-w-[80rem] items-start gap-12 px-5 py-20 sm:px-12 lg:grid-cols-12 lg:gap-x-5 lg:py-24">
        {/* Stays in view beside the price while the features scroll. */}
        <div className="lg:sticky lg:top-24 lg:col-span-5">
          <p className="type-eyebrow pb-6 text-muted">Free service time used</p>
          <h1 id="upgrade-title" className="type-display">
            Upgrade to Pro.
          </h1>
          <p className="mt-6 max-w-[28rem] type-body text-muted">
            Your church has used the Free plan&apos;s {FREE_SERVICE_HOURS} hours of service time. Upgrade to Pro to get every feature back, with
            unlimited service time for every Sunday.
          </p>
          {claimed && <p className="mt-4 max-w-[28rem] type-body">You&apos;ve claimed 3 months free. We&apos;ll message you on WhatsApp to turn it on.</p>}
          <p className="mt-4 max-w-[28rem] type-small text-muted">Settings and History are still open to you.</p>
        </div>
        <div className="lg:col-span-6 lg:col-start-7">
          <PricingPlans price={price} upgrade />
        </div>
      </div>
    </div>
  );
}
