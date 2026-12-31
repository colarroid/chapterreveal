// A video that should play with sound, but the browser wouldn't let it:
// it won't play sound in a window nobody has clicked yet (a projector
// opened from a copied link, say), so the video starts silent rather than
// not at all. The output page tells the consoles (ScreenReceipt `sound`),
// which warn the operator; the first click or key press in the window turns
// the sound on, and the warning clears.

/** Fired on window: a video here had to start silent. */
export const SOUND_BLOCKED = "reedark:sound-blocked";
/** Fired on window: the videos started silent have their sound back (or are gone). */
export const SOUND_OK = "reedark:sound-ok";

/** Videos playing silent that should have sound. */
const held = new Set<HTMLVideoElement>();
let listening = false;

function release() {
  for (const v of held) if (v.isConnected) v.muted = false;
  held.clear();
  window.dispatchEvent(new Event(SOUND_OK));
}

/**
 * Starts a video that should be heard: with sound when the browser allows
 * it, otherwise silent (and said), its sound coming on at the window's
 * first click or key press.
 */
export function playWithSound(v: HTMLVideoElement): void {
  v.muted = false;
  v.play().catch((e: unknown) => {
    // Stopped or swapped before it had begun (AbortError), not refused.
    if (e instanceof DOMException && e.name === "AbortError") return;
    v.muted = true;
    void v.play().catch(() => {});
    held.add(v);
    window.dispatchEvent(new Event(SOUND_BLOCKED));
    if (listening) return;
    listening = true;
    // Any click or key press lets a page play sound from then on.
    const once = () => {
      window.removeEventListener("pointerdown", once, true);
      window.removeEventListener("keydown", once, true);
      listening = false;
      release();
    };
    window.addEventListener("pointerdown", once, true);
    window.addEventListener("keydown", once, true);
  });
}

/** A video gone from the screen: no longer one waiting for its sound. */
export function forgetVideo(v: HTMLVideoElement | null): void {
  if (!v || !held.delete(v)) return;
  if (!held.size) window.dispatchEvent(new Event(SOUND_OK));
}
