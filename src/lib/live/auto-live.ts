import type { Detection } from "@/lib/scripture/parser";
import { AUTO_MIN_CONFIDENCE } from "./auto-show";

// Live turned on by the first verse the preacher names. A service starts with
// Live off, so however well it heard, nothing reached the screen until someone
// pressed Live: in December 2026 a verse was named before Live was first on in
// 13 services, at 8 churches, and went up about two minutes later, by hand.
//
// Only a verse named outright: a quote or a guess waits in the preview. Never
// while anything else has the screen, and never again in a service once the
// operator has turned Live off in it.

/** "Exodus chapter twelve. … We are reading thirty six to thirty eight": the verses belong to a chapter named this recently. */
const CHAPTER_MS = 3 * 60_000;
const OFF_KEY = "reedark.liveOffFor";

/** This tab's memory, so a page reloaded mid-service still knows the operator turned Live off. */
type Memory = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export class AutoLive {
  private offFor: string | null = null;
  private chapter: { book: number; chapter: number; at: number } | null = null;

  constructor(private memory: () => Memory | null = () => null) {}

  /** The Live switch turned by the operator. */
  switched(on: boolean, serviceId: string | null) {
    // Turned off before the service starts says nothing about the service.
    this.offFor = on ? null : serviceId;
    try {
      if (this.offFor) this.memory()?.setItem(OFF_KEY, this.offFor);
      else this.memory()?.removeItem(OFF_KEY);
    } catch {}
  }

  private turnedOff(serviceId: string): boolean {
    if (this.offFor === serviceId) return true;
    try {
      return this.memory()?.getItem(OFF_KEY) === serviceId;
    } catch {
      return false;
    }
  }

  /** What a line named, for the verses said after it. */
  heard(dets: Detection[], now: number) {
    const d = dets.findLast((x) => x.kind === "explicit");
    if (d) this.chapter = { book: d.ref.book, chapter: d.ref.chapter, at: now };
  }

  /** Whether this verse, about to go up, turns Live on. `free`: nothing else has the screen. */
  wakes(d: Detection, { serviceId, free, now }: { serviceId: string | null; free: boolean; now: number }): boolean {
    if (!free || !serviceId || this.turnedOff(serviceId)) return false;
    if (d.offline || d.ref.verseStart === undefined || d.confidence < AUTO_MIN_CONFIDENCE) return false;
    if (d.kind === "explicit") return true;
    const c = this.chapter;
    return d.kind === "followup" && !!c && now - c.at <= CHAPTER_MS && c.book === d.ref.book && c.chapter === d.ref.chapter;
  }
}
