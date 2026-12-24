import type { ServicePart } from "./service-part";

// A point the preacher makes without numbering it: "I want to make a point, and that point is, do not
// walk alone." The tracker of numbered points (sermon-points.ts) hears only "first point", "number two"…,
// so this one went by unheard until he said it again with a number (Grace Assembly, 2026-12-24). In 125
// services such words came four or five times, most of them a point ("So my point is, death is
// inevitable and every human being will pass through that point").
//
// It never goes up by itself: it waits on a card for the operator.

export interface UnnumberedHeard {
  /** From the words that led into it, for the AI. */
  text: string;
  /** Just the point's own words. */
  said: string;
  /** Said outright ("I want to make a point"), not only in passing ("my point is…"): kept even if the AI isn't sure. */
  clear: boolean;
  at: number;
}

/** "I want to make a point", "let me make this point". Not "make it a point of duty", "make this point clear". */
const ANNOUNCES = /\b(?:want(?:ed)?\s+to|wanna|like\s+to|going\s+to|gonna|have\s+to|need\s+to|let\s+me|let\s+us|let's|i'll|i\s+will)\s+(?:quickly\s+|just\s+)?make\s+(?:a|one|this|another|my)\s+(?:(?:quick|very|important|strong|serious|key|simple|last|final|other)\s+)*point\b(?!\s+(?:of|clear|to)\b)/gi;
/** "The point I want to stress here is that…" */
const STRESSED = /\b(?:the|one|another|my)\s+(?:(?:main|key|important)\s+)?point\s+(?:that\s+)?(?:i\s+)*(?:i\s+(?:want|wanna|need|would\s+like)|i'?d\s+like|i(?:'m|\s+am)\s+(?:trying|making|driving))\b[^.?!]{0,50}?\bis\b(?:\s+(?:that|this|simply|just)\b)?/gi;
/** "My point is…", "and that point is…". Not "at that point is…". */
const MY_POINT = /(?<!\b(?:at|to|from|by|until)\s+)\b(?:my|that|(?:here\s+is|here's)\s+(?:my|the))\s+point\s+is\b(?!\s+(?:not|what|when|where|why)\b)(?:\s+(?:that|this|simply)\b)?/gi;
/** After it's announced, "the point is…" and "it is this" too. */
const THEN_IS = /\b(?:the|this|that|my)\s+point\s+is\b(?:\s+(?:that|this|simply)\b)?/gi;

/** How long the point itself may take to come, and the most words of it worth waiting for. */
const WINDOW_MS = 8_000;
const MAX_MS = 20_000;
const MAX_WORDS = 45;
/** A whole sentence of at least this many words is the point: no need to hear more. */
const ENOUGH = 3;
/** The words just before a line, for a lead-in said over two ("…that point" / "is do not walk alone"). */
const TAIL_CHARS = 40;

const words = (s: string) => s.split(/\s+/).filter((w) => /[a-z0-9]/i.test(w));
const lastOf = (re: RegExp, text: string) => [...text.matchAll(re)].at(-1) ?? null;
const ENDS = /[.!?]["'’”)\]]*\s*$/;

export class UnnumberedPoint {
  private open: { text: string[]; said: string[]; clear: boolean; at: number; ended: boolean; announcedOnly: boolean } | null = null;
  private tail = "";

  constructor(private onPoint: (p: UnnumberedHeard) => void) {}

  reset() {
    this.open = null;
    this.tail = "";
  }

  /** A finished line. `numbered`: a numbered point is being heard, so these words are part of it. */
  heard(text: string, now: number, ctx: { numbered?: boolean; praying?: boolean; story?: boolean; closed?: boolean; part?: ServicePart } = {}) {
    const tail = this.tail;
    this.tail = text.slice(-TAIL_CHARS);
    if (ctx.numbered || ctx.praying || ctx.story || ctx.closed || (ctx.part && ctx.part !== "sermon")) {
      this.open = null;
      return;
    }
    const announced = lastOf(ANNOUNCES, text);
    const stressed = lastOf(STRESSED, text);
    const plain = lastOf(MY_POINT, text);
    const then = this.open?.announcedOnly || announced ? lastOf(THEN_IS, text) : null;
    let cue = [announced, stressed, plain, then].filter((m) => m !== null).sort((a, b) => a.index + a[0].length - (b.index + b[0].length)).at(-1) ?? null;
    let end = cue ? cue.index + cue[0].length : 0;
    if (!cue && tail) {
      const both = `${tail} ${text}`;
      const across = [ANNOUNCES, STRESSED, MY_POINT].map((re) => lastOf(re, both)).find((m) => m && m.index <= tail.length && m.index + m[0].length > tail.length + 1);
      if (across) {
        cue = across;
        end = across.index + across[0].length - tail.length - 1;
      }
    }
    if (cue) {
      const said = text.slice(end).replace(/^[\s,.:;-]+/, "");
      const was = this.open;
      this.open = {
        text: [...(was?.announcedOnly ? was.text : []), text],
        said: said ? [said] : [],
        clear: !!announced || !!stressed || !!was?.clear,
        at: was?.announcedOnly ? was.at : now,
        ended: !!said && ENDS.test(said),
        announcedOnly: cue === announced,
      };
    } else if (this.open) {
      this.open.text.push(text);
      this.open.said.push(text);
      this.open.ended = ENDS.test(text);
    }
    this.tick(now);
  }

  /** Call every second or so: it goes once it's been said. */
  tick(now: number) {
    const o = this.open;
    if (!o) return;
    const n = words(o.said.join(" ")).length;
    const waited = now - o.at;
    // Only announced so far ("I want to make a point."): "and that point is…" may be next, so not at its first sentence.
    const whole = o.ended && n >= ENOUGH && (!o.announcedOnly || waited >= WINDOW_MS);
    if (!whole && n < MAX_WORDS && waited < MAX_MS) return;
    this.open = null;
    if (n >= ENOUGH) this.onPoint({ text: o.text.join(" ").trim(), said: o.said.join(" ").trim(), clear: o.clear, at: o.at });
  }
}

/** Two points are the same one said twice: nearly all the words of the shorter are in the other. */
export function samePoint(a: string, b: string): boolean {
  const of = (s: string) => new Set(s.toLowerCase().replace(/[’']/g, "").match(/[a-z0-9]+/g) ?? []);
  const [x, y] = [of(a), of(b)].sort((p, q) => p.size - q.size);
  if (x.size < 2) return false;
  return [...x].filter((w) => y.has(w)).length / x.size >= 0.8;
}
