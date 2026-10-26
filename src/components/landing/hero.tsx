"use client";

import { usePlayback } from "./use-playback";

// The hero's proof: one moment of a service, played on a loop in a small
// glass card. The preacher cites a verse: the reference is picked out and the
// verse goes on screen in the KJV. Then they ask for another translation:
// the name is picked out and the verse changes over. Both translations are
// in the public domain (the BSB since 2023), so the site quotes no one's
// copyrighted Bible text.
const LINE_1 = "Church, turn with me to John chapter three, verse sixteen.";
const REF_1 = "John chapter three, verse sixteen";
const LINE_2 = "Let's read that in the Berean Standard Bible.";
const REF_2 = "Berean Standard Bible";
const PER_CHAR = 42;
const LINE_1_FROM = 500;
const LINE_1_END = LINE_1_FROM + LINE_1.length * PER_CHAR;
const SHOWN_AT = LINE_1_END + 700;
const LINE_2_FROM = SHOWN_AT + 2400;
const LINE_2_END = LINE_2_FROM + LINE_2.length * PER_CHAR;
const SWITCHED_AT = LINE_2_END + 450;
const MOMENT_MS = SWITCHED_AT + 3800;

const VERSES = {
  KJV: "For God so loved the world, that he gave his only begotten Son…",
  BSB: "For God so loved the world that He gave His one and only Son…",
};

/** One spoken line, typed in as it's heard, with its reference lit up once heard in full. */
function Spoken({ line, cue, from, t, dim }: { line: string; cue: string; from: number; t: number; dim?: boolean }) {
  const typed = Math.max(0, Math.min(line.length, Math.floor((t - from) / PER_CHAR)));
  const start = line.indexOf(cue);
  const end = start + cue.length;
  const heard = typed >= end;
  return (
    <span className={`block transition-opacity duration-[var(--speed-lg)] ${dim ? "opacity-45" : ""}`}>
      {line.slice(0, Math.min(typed, start))}
      {typed > start && (
        <mark className={`rounded bg-transparent px-0.5 transition-colors duration-[var(--speed-lg)] ${heard ? "bg-[#1ed760]/20 text-[#1ed760]" : "text-white"}`}>
          {line.slice(start, Math.min(typed, end))}
        </mark>
      )}
      {line.slice(end, Math.max(end, typed))}
    </span>
  );
}

export function ServiceMoment() {
  // With reduced motion it rests on the end: the verse in the BSB.
  const { ref, t } = usePlayback(MOMENT_MS, SWITCHED_AT + 2000);
  const shown = t >= SHOWN_AT;
  const switched = t >= SWITCHED_AT;
  const version = switched ? "BSB" : "KJV";
  const step = "transition duration-[var(--speed-lg)] ease-[var(--ease-soft)]";
  return (
    <div ref={ref} className="w-full max-w-[22rem] space-y-2 text-white">
      <div className="rounded-md bg-white/[0.07] p-4 ring-1 ring-white/12 backdrop-blur-md">
        <p className="type-micro text-white/55">Preacher</p>
        <p className="mt-1.5 min-h-[5.6em] space-y-1.5 type-small">
          <Spoken line={LINE_1} cue={REF_1} from={LINE_1_FROM} t={t} dim={t >= LINE_2_FROM} />
          {t >= LINE_2_FROM && <Spoken line={LINE_2} cue={REF_2} from={LINE_2_FROM} t={t} />}
        </p>
      </div>
      <div className={`rounded-md bg-white/[0.07] p-4 ring-1 ring-white/12 backdrop-blur-md ${step} ${shown ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"}`}>
        <p className="type-micro text-white/55">On screen · {version}</p>
        {/* Both wordings in one spot; the new one fades in over the old. */}
        <div className="mt-1.5 grid font-serif text-[15px] leading-snug font-[440] tracking-[-0.01em] text-white/90">
          {(["KJV", "BSB"] as const).map((v) => (
            <p key={v} aria-hidden={v !== version} className={`col-start-1 row-start-1 ${step} ${v === version ? "opacity-100 blur-0" : "opacity-0 blur-[3px]"}`}>
              {VERSES[v]}
            </p>
          ))}
        </div>
      </div>
      <p
        className={`inline-flex items-center gap-2 rounded-md bg-white/[0.07] px-3 py-1.5 type-micro text-white/75 ring-1 ring-white/12 backdrop-blur-md ${step} ${shown ? "opacity-100" : "opacity-0"}`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-[#1ed760]" />
        {switched ? "John 3:16 · switched to BSB" : "John 3:16 · live in 0.8 s"}
      </p>
    </div>
  );
}
