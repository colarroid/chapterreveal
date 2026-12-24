// The words heard lately, for the Slides console (slides/slide-offers.tsx):
// each slide that goes up in a service keeps what was said just before it
// (slide_moments, migration 0096), to check the parts of a service heard
// starting (moments.ts) against what the operator then did.

/** How a slide went up: by hand, from its card when that part was heard, or by itself (never, so far). */
export type ShownHow = "hand" | "suggested" | "auto";

/** The words kept with a slide that went up: the last this long. */
export const SAID_WINDOW_MS = 90_000;
/** Slides put up from one presentation within this long count as one moment. */
export const SAME_MOMENT_MS = 5 * 60_000;

/** The words heard lately, finished lines only, oldest first. */
export class HeardWindow {
  private lines: { text: string; at: number }[] = [];
  private serviceId: string | null = null;

  /** A finished line heard in a service. A new service starts a new window. */
  add(serviceId: string, text: string, at: number) {
    const t = text.trim();
    if (!t) return;
    if (serviceId !== this.serviceId) {
      this.serviceId = serviceId;
      this.lines = [];
    }
    this.lines.push({ text: t, at });
    while (this.lines.length && this.lines[0].at < at - SAID_WINDOW_MS) this.lines.shift();
  }

  /** The service the words are from. */
  get service(): string | null {
    return this.serviceId;
  }

  /** The words of the last `ms`, as one text. */
  since(ms: number, now: number): string {
    return this.lines
      .filter((l) => l.at >= now - ms)
      .map((l) => l.text)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  }
}
