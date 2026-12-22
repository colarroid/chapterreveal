// Drawing that runs only while it can be seen. The three consoles stay open
// behind each other (workspace.tsx), hidden, and a frame loop doesn't stop
// for that by itself: the listening orb and the level meter drew 60 times a
// second in the consoles nobody was looking at.

/** Frames a second: smooth for a level or a ripple, at half the work of every frame. */
const FRAME_MS = 1000 / 30;

/** Calls `draw` about 30 times a second while `el` is on screen. Returns what stops it. */
export function drawWhileSeen(el: Element, draw: (now: number) => void): () => void {
  let raf = 0;
  let last = -Infinity;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    // A little early counts: on a 60 Hz screen every second frame, not every third.
    if (now - last < FRAME_MS - 4) return;
    last = now;
    draw(now);
  };
  const seen = new IntersectionObserver((entries) => {
    const on = entries[entries.length - 1].isIntersecting;
    if (on && !raf) raf = requestAnimationFrame(frame);
    else if (!on && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  });
  seen.observe(el);
  return () => {
    seen.disconnect();
    cancelAnimationFrame(raf);
  };
}
