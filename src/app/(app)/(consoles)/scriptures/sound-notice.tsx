"use client";

import { Mic, X } from "lucide-react";
import { useState } from "react";
import { createPortal } from "react-dom";

// Told after minutes of low or unclear sound (lib/live/sound-check.ts), never
// straight away. Same pill as the offline notice. Closing it keeps it away for
// the rest of that service.

export function SoundNotice({ show, serviceId }: { show: boolean; serviceId: string | null }) {
  const [closedFor, setClosedFor] = useState<string | null>(null);
  if (!show || closedFor === serviceId) return null;
  return createPortal(
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
      <div className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-ink py-2 pr-2 pl-3 text-sm text-bg shadow-pop">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-bg/15">
          <Mic size={15} />
        </span>
        <span>The sound is low or hard to hear. For a better experience, connect a sound input from your desk.</span>
        <button type="button" aria-label="Close" onClick={() => setClosedFor(serviceId)} className="grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors hover:bg-bg/15">
          <X size={15} />
        </button>
      </div>
    </div>,
    document.body,
  );
}
