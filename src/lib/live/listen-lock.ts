// One tab of a browser listens to a service at a time. With Settings in a tab
// of its own, a second console is one click away, and two consoles on one
// service would transcribe it twice. A Web Lock is held while listening: the
// browser lets it go when the tab closes or reloads, however that happens.

let release: (() => void) | null = null;

/** Takes the lock, or says another tab has it. Already held by this tab: yes. */
export function holdListening(churchId: string): Promise<boolean> {
  if (release || typeof navigator === "undefined" || !navigator.locks) return Promise.resolve(true);
  return new Promise((resolve) => {
    void navigator.locks.request(`reedark.listening:${churchId}`, { ifAvailable: true }, (lock) => {
      if (!lock) {
        resolve(false);
        return undefined;
      }
      resolve(true);
      return new Promise<void>((done) => {
        release = () => {
          release = null;
          done();
        };
      });
    });
  });
}

export function letGoListening() {
  release?.();
}
