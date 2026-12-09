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
/** The meeting and this computer's microphone together: a preacher here, and others on the call. */
export const MEETING_MIC = "meeting+mic";
export const MEETING_MIC_LABEL = "A meeting + this microphone";
/** Either way of listening to a meeting. */
export const isMeeting = (id: string | undefined) => id === MEETING || id === MEETING_MIC;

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
}

/**
 * Opens an input and streams 16 kHz PCM chunks. Browser voice processing is
 * switched off: a desk feed is already clean, and echo cancellation or
 * noise suppression would only mangle the preacher's voice.
 */
export async function startCapture(deviceId: string | undefined, h: CaptureHandlers, meeting?: MediaStream | Promise<MediaStream>): Promise<Capture> {
  // A meeting: the share the console holds (asked for from a click: pickMeeting).
  // Not stopped here: the console keeps it for the next capture.
  if (isMeeting(deviceId) && !meeting) throw new Error("Choose the meeting first.");
  const shared = isMeeting(deviceId) ? await meeting! : null;
  // This computer's microphone: the input chosen, or with a meeting, the default one (its echo
  // cancelled, as the meeting may be playing from the speakers).
  const mic =
    !shared || deviceId === MEETING_MIC
      ? await navigator.mediaDevices.getUserMedia({
          audio: {
            deviceId: !shared && deviceId ? { exact: deviceId } : undefined,
            echoCancellation: !!shared,
            noiseSuppression: false,
            autoGainControl: false,
            channelCount: { ideal: shared ? 1 : 2 },
          },
        })
      : null;
  const stream = (mic ?? shared)!;
  // Run the audio graph at the desk feed's own rate. Firefox refuses to
  // connect an input whose rate differs from the AudioContext's (a 44.1 kHz
  // interface on a 48 kHz system, say); Chrome would resample silently. The
  // worklet downsamples to 16 kHz from whatever rate it gets.
  const inputRate = mic && shared ? undefined : stream.getAudioTracks()[0]?.getSettings().sampleRate;
  let ctx: AudioContext;
  try {
    ctx = new AudioContext(inputRate ? { latencyHint: "interactive", sampleRate: inputRate } : { latencyHint: "interactive" });
  } catch {
    ctx = new AudioContext({ latencyHint: "interactive" });
  }
  await ctx.audioWorklet.addModule("/worklets/pcm-capture.js");
  // With a meeting and the microphone, both go in together (the worklet takes their sum).
  const sources = [mic, shared].filter((x): x is MediaStream => !!x).map((st) => ctx.createMediaStreamSource(st));
  const node = new AudioWorkletNode(ctx, "pcm-capture", { numberOfInputs: 1, numberOfOutputs: 0 });
  node.port.onmessage = (e: MessageEvent<{ pcm: ArrayBuffer; rms: number; peak: number }>) => {
    h.onLevel(e.data.rms, e.data.peak);
    h.onChunk(e.data.pcm);
  };
  for (const src of sources) src.connect(node);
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
      node.port.onmessage = null;
      for (const src of sources) src.disconnect();
      node.disconnect();
      // The microphone is let go; a meeting's share stays with the console.
      mic?.getTracks().forEach((t) => t.stop());
      void ctx.close();
    },
  };
}
