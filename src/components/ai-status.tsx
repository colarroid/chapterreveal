"use client";

import { Sparkle } from "@phosphor-icons/react";
import { useEffect, useState } from "react";

// An inline line that says the AI is at work: a twinkling spark, then what it
// is doing now in shimmering text, moving on through the steps as time
// passes, and how long it has taken. The steps are what the job really does,
// in order; the server doesn't report progress, so they follow the clock.

export interface AiStep {
  /** "Searching the web". */
  label: string;
  /** When this step starts showing, in seconds from the start. */
  at: number;
}

export function AiStatus({ steps, className = "" }: { steps: AiStep[]; className?: string }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = performance.now();
    const t = setInterval(() => setSeconds((performance.now() - start) / 1000), 250);
    return () => clearInterval(t);
  }, []);
  const now = [...steps].reverse().find((s) => seconds >= s.at) ?? steps[0];

  return (
    <span role="status" aria-live="polite" className={`inline-flex items-center gap-2 text-xs ${className}`}>
      <Sparkle size={14} weight="fill" aria-hidden className="shrink-0 text-accent animate-twinkle motion-reduce:animate-none" />
      {/* Keyed by the step, so each new one fades in. */}
      <span key={now.label} className="ai-shimmer animate-fade-in font-medium">
        {now.label}…
      </span>
      <span className="text-faint tabular-nums">{seconds.toFixed(1)}s</span>
    </span>
  );
}
