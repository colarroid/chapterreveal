"use client";

import { Wifi, WifiOff } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { listeningHere } from "@/lib/live/local-listen";

// The one thing worth telling the operator about the connection: that it's
// gone. Same pill as the update notice. The service record keeps saving to
// this computer meanwhile (lib/live/outbox.ts) and goes up when it's back,
// so there's nothing to do but know. A short drop doesn't flash it.

const SHOW_AFTER_MS = 3000;
const BACK_FOR_MS = 4000;

export function OfflineNotice() {
  const [state, setState] = useState<"online" | "offline" | "back">("online");
  // A service being listened to: the words are heard on this computer meanwhile (lib/live/local-listen.ts).
  const hearing = useSyncExternalStore(listeningHere.subscribe, listeningHere.get, () => false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let shown = false;
    const offline = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        shown = true;
        setState("offline");
      }, SHOW_AFTER_MS);
    };
    const online = () => {
      clearTimeout(timer);
      if (!shown) return;
      shown = false;
      setState("back");
      timer = setTimeout(() => setState("online"), BACK_FOR_MS);
    };
    if (!navigator.onLine) offline();
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
    };
  }, []);

  // Listening on this computer: the console's own pill says so (scriptures/sound-notice.tsx), in the same place.
  if (state === "online" || (state === "offline" && hearing)) return null;
  const back = state === "back";
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
      {/* A word or two, small: it's only to know. */}
      <div className="flex items-center gap-1.5 rounded-full bg-menu py-1 pr-3 pl-2 text-xs font-medium text-ink shadow-pop ring-1 ring-line-strong">
        {back ? <Wifi size={12} aria-hidden className="text-accent" /> : <WifiOff size={12} aria-hidden />}
        <span>{back ? "Back online" : "Offline"}</span>
      </div>
    </div>
  );
}
