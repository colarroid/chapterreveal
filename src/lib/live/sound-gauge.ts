// How much sound is coming in, 0 to 1, against the room's own hum: 0 for
// silence and for a steady background, whatever the microphone, and more the
// further a voice or music rises above it. The console's orb moves by it
// (components/listening-orb.tsx).

/** The hum is taken to be somewhere in here (dBFS): below is as good as silent, above can only be sound. */
const QUIETEST = -60;
const LOUDEST_HUM = -38;
/** This far above the hum counts as sound, and this much further is all of it (dB). */
const CLEAR = 8;
const FULL = 18;
/** The hum is learnt down at once (any pause shows it) and up slowly (dB a second), so long singing isn't taken for it. */
const LEARN_UP = 0.5;
/** The readings come every 40 ms: none for this long, and the last one is out of date (the mic was unplugged). */
const STALE_MS = 500;

export type Reading = { rms: number; peak: number };

export function soundGauge(): (reading: Reading | undefined, now: number) => number {
  let hum: number | null = null;
  let last: Reading | undefined;
  let since = 0;
  let before = 0;
  return (reading, now) => {
    const dt = Math.min(0.2, Math.max(0, (now - before) / 1000));
    before = now;
    if (reading !== last) {
      last = reading;
      since = now;
    }
    if (!reading || !(reading.rms > 0) || now - since > STALE_MS) return 0;
    const db = 20 * Math.log10(reading.rms);
    if (hum === null) hum = Math.min(LOUDEST_HUM, Math.max(QUIETEST, db));
    else if (db < hum) hum += (Math.max(QUIETEST, db) - hum) * 0.3;
    else hum = Math.min(LOUDEST_HUM, db, hum + LEARN_UP * dt);
    return Math.min(1, Math.max(0, (db - hum - CLEAR) / FULL));
  };
}
