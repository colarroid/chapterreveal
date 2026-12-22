"use client";

// The live transcript strip under the Scriptures panels, references highlighted as they're heard.

import { memo, useEffect, useRef } from "react";
import { type Detection } from "@/lib/scripture/parser";
import { LiveValue, useLiveValue } from "@/lib/live/live-value";
import { useConsoleActive } from "../active";
import { PanelTitle } from "./cards";

// Memoised, and the words being heard drawn by PartialLine alone: they change
// several times a second, and nothing else here needs to redraw for them.
export const TranscriptStrip = memo(function TranscriptStrip({
  segments,
  partialText,
  partialDetections,
  phase,
}: {
  segments: { seq: number; text: string; detections: Detection[] }[];
  partialText: LiveValue<string>;
  partialDetections: Detection[];
  phase: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const hearing = useLiveValue(partialText) !== "";
  const active = useConsoleActive();
  useEffect(() => {
    // Behind another console: nothing to follow until it's shown again.
    if (!active) return;
    // Once a frame however fast the words come, after they're drawn: finding
    // the end makes the page work out its layout.
    let frame = 0;
    const scroll = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        const el = box.current;
        if (el) el.scrollTop = el.scrollHeight;
      });
    };
    scroll();
    const stop = partialText.subscribe(scroll);
    return () => {
      stop();
      cancelAnimationFrame(frame);
    };
  }, [segments, partialText, active]);

  return (
    // Not in a narrow window (split screen): the controls keep the room.
    <section className="hidden shrink-0 card lg:block">
      <PanelTitle title="Live transcript" />
      <div ref={box} className="h-24 overflow-y-auto [@media(max-height:760px)]:h-14 px-4 pb-3 text-[15px] leading-relaxed">
        {segments.length === 0 && !hearing && (
          <p className="text-faint">{phase === "live" ? "Waiting for speech." : "The sermon transcript scrolls here during a service."}</p>
        )}
        {segments.map((s) => (
          <Highlighted key={s.seq} text={s.text} detections={s.detections} />
        ))}
        <PartialLine text={partialText} detections={partialDetections} />
      </div>
    </section>
  );
});

export function PartialLine({ text, detections }: { text: LiveValue<string>; detections: Detection[] }) {
  const now = useLiveValue(text);
  // The references were found in these words; once the words move on, they may not fit.
  const fit = detections.filter((d) => d.end <= now.length);
  return now ? <Highlighted text={now} detections={fit} dim /> : null;
}

// Memoised so finished segments are not re-rendered for each partial.
export const Highlighted = memo(function Highlighted({ text, detections, dim }: { text: string; detections: Detection[]; dim?: boolean }) {
  const parts: React.ReactNode[] = [];
  let at = 0;
  const spans = [...new Map(detections.map((d) => [`${d.start}-${d.end}`, d])).values()].sort((a, b) => a.start - b.start);
  for (const d of spans) {
    if (d.start < at) continue;
    parts.push(text.slice(at, d.start));
    parts.push(
      <mark key={d.start} className="rounded bg-accent-fill/20 px-0.5 font-semibold text-accent">
        {text.slice(d.start, d.end)}
      </mark>,
    );
    at = d.end;
  }
  parts.push(text.slice(at));
  return <span className={dim ? "text-muted" : ""}>{parts} </span>;
});
