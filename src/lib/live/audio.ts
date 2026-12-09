"use client";

export interface AudioInput {
  deviceId: string;
  label: string;
}

/**
 * Not a device: a meeting's sound (Zoom, Google Meet, Teams, a stream),
 * shared from its tab, window or screen with the browser's own chooser, for
 * a service held online. Chosen like an input; opening it asks what to share.
 */
export const MEETING = "meeting";
export const MEETING_LABEL = "A meeting (Zoom, Meet, Teams…)";

/** The browser can share a tab, window or screen (Chrome, Edge, Firefox; Safari without its sound). */
export const canShareMeeting = () => typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getDisplayMedia === "function";

/**
 * Asks what to share, with its sound. Call it straight from a click: the
 * browser only opens its chooser then. Only the sound is kept.
 */
export function pickMeeting(): Promise<MediaStream> {
  return navigator.mediaDevices
    .getDisplayMedia({
      // The chooser needs video asked for; it's stopped as soon as the share starts.
      video: true,
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      // Chrome and Edge: offer the whole computer's sound, not this console's tab, and a tab can be swapped mid-service.
      systemAudio: "include",
      selfBrowserSurface: "exclude",
      surfaceSwitching: "include",
    } as DisplayMediaStreamOptions)
    .then((stream) => {
      stream.getVideoTracks().forEach((t) => t.stop());
      if (!stream.getAudioTracks().length) {
        stream.getTracks().forEach((t) => t.stop());
        throw new Error("No sound came with what was shared. Share the meeting again and turn on \u201cShare tab audio\u201d (or \u201cShare system audio\u201d) in the browser\u2019s window.");
      }
      return stream;
    }, (e: unknown) => {
      throw new Error(
        e instanceof DOMException && e.name === "NotAllowedError"
          ? "The meeting wasn't shared. Choose its tab, window or screen, with its sound on."
          : "This browser couldn't share the meeting's sound. Use Chrome or Edge.",
      );
    });
}

/** Input devices. Labels are blank until the page has mic permission once. */
export async function listInputs(): Promise<AudioInput[]> {
  const all = await navigator.mediaDevices.enumerateDevices();
  return all
    .filter((d) => d.kind === "audioinput")
    .map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Input ${i + 1}` }));
}

/** Asks for mic permission so device names show up in the picker. */
export async function unlockInputLabels(): Promise<void> {
  const s = await navigator.mediaDevices.getUserMedia({ audio: true });
  s.getTracks().forEach((t) => t.stop());
}

export interface Capture {
  stop(): void;
}

export interface CaptureHandlers {
  onChunk(pcm: ArrayBuffer): void;
  onLevel(rms: number, peak: number): void;
  /** The sound stopped coming: a shared meeting was stopped (Stop sharing, or its tab closed). */
  onEnded?(): void;
}

/**
 * Opens an input and streams 16 kHz PCM chunks. Browser voice processing is
 * switched off: a desk feed is already clean, and echo cancellation or
 * noise suppression would only mangle the preacher's voice.
 */
export async function startCapture(deviceId: string | undefined | Promise<MediaStream>, h: CaptureHandlers): Promise<Capture> {
  // A meeting: what the chooser shared (asked for already, from the click, or now).
  const shared = deviceId instanceof Promise ? deviceId : deviceId === MEETING ? pickMeeting() : null;
  const stream = shared
    ? await shared
    : await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: deviceId ? { exact: deviceId as string } : undefined,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: { ideal: 2 },
        },
      });
  let stopped = false;
  if (shared) stream.getAudioTracks()[0]?.addEventListener("ended", () => !stopped && h.onEnded?.());
  // Run the audio graph at the desk feed's own rate. Firefox refuses to
  // connect an input whose rate differs from the AudioContext's (a 44.1 kHz
  // interface on a 48 kHz system, say); Chrome would resample silently. The
  // worklet downsamples to 16 kHz from whatever rate it gets.
  const inputRate = stream.getAudioTracks()[0]?.getSettings().sampleRate;
  let ctx: AudioContext;
  try {
    ctx = new AudioContext(inputRate ? { latencyHint: "interactive", sampleRate: inputRate } : { latencyHint: "interactive" });
  } catch {
    ctx = new AudioContext({ latencyHint: "interactive" });
  }
  await ctx.audioWorklet.addModule("/worklets/pcm-capture.js");
  const source = ctx.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(ctx, "pcm-capture", { numberOfInputs: 1, numberOfOutputs: 0 });
  node.port.onmessage = (e: MessageEvent<{ pcm: ArrayBuffer; rms: number; peak: number }>) => {
    h.onLevel(e.data.rms, e.data.peak);
    h.onChunk(e.data.pcm);
  };
  source.connect(node);
  // Capture only starts from the Start service click, so resume() succeeds.
  // Still, never let a pending resume() hang Start.
  if (ctx.state === "suspended") await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 300))]);
  // Picked up by itself after a reload, a browser may wait for the first click.
  if (ctx.state === "suspended") {
    const wake = () => void ctx.resume().catch(() => {});
    window.addEventListener("pointerdown", wake, { once: true });
    window.addEventListener("keydown", wake, { once: true });
  }

  return {
    stop() {
      stopped = true;
      node.port.onmessage = null;
      source.disconnect();
      node.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
    },
  };
}
