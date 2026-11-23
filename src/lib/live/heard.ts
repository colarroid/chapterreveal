// The words the listening console hears, for the rest of this tab: the Slides
// console listens for its cues (lib/slides/cues.ts) without a microphone of
// its own. Finished lines only, as they come.

export interface HeardLine {
  serviceId: string;
  text: string;
  at: number;
}

const listeners = new Set<(line: HeardLine) => void>();

/** A finished line heard in the service (from the console listening). */
export function heardLine(line: HeardLine) {
  for (const l of listeners) l(line);
}

/** Every finished line from now on; returns how to stop. */
export function onHeardLine(listener: (line: HeardLine) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
