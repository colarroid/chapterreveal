// Listens for a fact the preacher wants (lib/live/bible-question.ts), a finished line at a time, and
// says what to do: show it at once, ask the AI now, or wait a moment. A doubt often comes before
// what it's about ("somebody help me fact check this. King Ahaz was twenty when he became king"),
// so one with no answer yet is held for the next line, or HOLD_MS, whichever is first.

import { factFor } from "@/lib/scripture/facts";
import type { VerseRef } from "@/lib/scripture/parser";
import { askedIn, forChurchToFinish, saysEnough, QUESTION_EVERY_MS, QUESTIONS_MOST } from "./bible-question";

export const HOLD_MS = 3_000;
/** Lines kept for what a question is about. */
const LINES = 16;

/** Asks something; not "was Lazarus not in the grave for four days?", which says it. */
const ASKS = /\b(?:who|whose|what|which|where|when|how)\b[^.]*\?/i;

export type Heard =
  | { do: "show"; asked: string; answer: string; ref: VerseRef; mark: string }
  | { do: "ask"; heard: string; before: string }
  /** Call `due` after HOLD_MS. */
  | { do: "wait" };

export class QuestionWatch {
  private lines: string[] = [];
  private held: { heard: string; before: string } | null = null;
  private askedAt = -Infinity;
  private asked = 0;

  /** A finished line. `quiet`: a prayer, where nothing is asked of anyone here. */
  hear(text: string, now: number, quiet = false): Heard | null {
    const { held, lines } = this;
    this.held = null;
    this.lines = [...lines.slice(1 - LINES), text];
    if (quiet) return null;
    const before = lines.join(" ");
    const ask = askedIn(text, before);
    const show = (asked: string, back: string): Heard | null => {
      const fact = factFor(asked, back);
      return fact && { do: "show", asked: ask?.asked ?? text, ...fact };
    };
    const known =
      (ask || (ASKS.test(text) && !forChurchToFinish(text)) ? show(ask?.asked ?? text, before) : null) ??
      // What a doubt is about: in the line before it, or the line after.
      (ask?.unsure && lines.length ? show(`${lines[lines.length - 1]} ${text}`, lines.slice(0, -1).join(" ")) : null) ??
      (held ? show(`${held.heard} ${text}`, held.before) : null);
    if (known) return known;
    if (held) return this.send(`${held.heard} ${text}`, held.before, now);
    if (!ask) return null;
    if (!ask.unsure) return this.send(text, before, now);
    this.held = { heard: text, before };
    return { do: "wait" };
  }

  /** The wait is over and nothing more was said. */
  due(now: number): Heard | null {
    const { held } = this;
    this.held = null;
    return held && this.send(held.heard, held.before, now);
  }

  private send(heard: string, before: string, now: number): Heard | null {
    if (!saysEnough(heard) || now - this.askedAt < QUESTION_EVERY_MS || this.asked >= QUESTIONS_MOST) return null;
    this.askedAt = now;
    this.asked++;
    return { do: "ask", heard, before };
  }
}
