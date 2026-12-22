import type { Outbox, Reheard } from "./outbox";

// The lines this computer hears itself while the connection is down
// (lib/live/local-listen.ts), on their way to the service's record. They wait
// here until the online transcriber has heard the same moments again
// (Transcriber.onSettled), and then its words are saved in their place; or,
// if it can't, they're saved as they are.

/** A line's time and its stretch's edges are read from different clocks. */
const EDGE_MS = 1000;

export class RoughLines {
  private settled: { from: number; to: number; replaced: boolean }[] = [];

  constructor(
    private box: Pick<Outbox, "add" | "hold" | "settle">,
    private serviceId: string,
  ) {}

  /** A line heard here, said at `at` (ms since 1970). A slow computer may only now have finished one already settled. */
  add(row: Record<string, unknown>, at: number) {
    const past = this.settled.find((w) => at >= w.from - EDGE_MS && at <= w.to + EDGE_MS);
    if (!past) this.box.hold(row, at);
    else if (!past.replaced) this.box.add("transcript_segments", row);
  }

  /** The stretch is settled. Returns the lines still to be saved: those heard again where this computer had nothing. */
  settle(from: number, to: number, lines: Reheard[] | null): Reheard[] {
    this.settled.push({ from, to, replaced: !!lines });
    return this.box.settle(this.serviceId, from - EDGE_MS, to + EDGE_MS, lines) ? [] : (lines ?? []);
  }
}
