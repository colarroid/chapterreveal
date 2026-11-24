"use client";

import { CircleAlert, X } from "lucide-react";
import { useEffect, useRef } from "react";

/**
 * Something that went wrong, said at the bottom of the screen in the same
 * pill as "You're offline" (app/(app)/offline-notice.tsx), over whatever is
 * there, until it's closed, replaced, or 10 seconds pass (it never sits over the work for long).
 */
const SHOWN_MS = 10_000;
export function ErrorToast({ message, onClose }: { message: string; onClose: () => void }) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const t = setTimeout(() => close.current(), SHOWN_MS);
    return () => clearTimeout(t);
  }, [message]);
  return (
    <div role="alert" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
      <div key={message} className="toast-in pointer-events-auto flex max-w-[min(640px,100%)] items-center gap-2.5 rounded-full bg-ink py-2 pr-2 pl-3 text-sm text-bg shadow-pop">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-negative text-white">
          <CircleAlert size={15} />
        </span>
        <span className="min-w-0 py-1 leading-snug">{message}</span>
        <button type="button" onClick={onClose} aria-label="Close" title="Close" className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-bg/70 transition hover:bg-bg/15 hover:text-bg">
          <X size={15} />
        </button>
      </div>
    </div>
  );
}
