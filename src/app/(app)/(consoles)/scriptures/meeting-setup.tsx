"use client";

// The guide for listening to a meeting (Zoom, Google Meet, Teams), opened
// when one is chosen as the sound before a service: what it hears, open the
// meeting, choose it in the browser's chooser, check its sound, ready. The
// share chosen here is the one Start uses (use-live-service.ts), so the
// chooser comes up once.

import { Camera, Check, ExternalLink, Headphones, LoaderCircle, MonitorUp, Presentation, Video, X } from "lucide-react";
import { useState } from "react";
import { ListeningOrb } from "@/components/listening-orb";
import { Button } from "@/components/ui";
import { MEETING_MIC } from "@/lib/live/audio";
import { useLiveService } from "./use-live-service";

const STEPS = ["About", "Open", "Choose", "Check", "Show", "Ready"] as const;

/** `output`: the church's projector address (/screen/<address>), for showing the verses on the call. */
export function MeetingSetup({ live, output }: { live: ReturnType<typeof useLiveService>; output: string }) {
  const [at, setAt] = useState(0);
  const [asked, setAsked] = useState(false);
  const [tips, setTips] = useState(false);
  /** How the verses are shown on the call: over the preacher's face, or full screen. */
  const [show, setShow] = useState<"camera" | "verses" | null>(null);
  if (!live.meetingSetup || live.phase === "live") return null;
  const withMic = live.deviceId === MEETING_MIC;
  // Shared and listening: on to checking the sound.
  const step = at === 2 && live.testing ? 3 : at;
  const close = () => {
    if (live.testing) void live.toggleTest();
    setAt(0);
    setAsked(false);
    setTips(false);
    setShow(null);
    live.closeMeetingSetup();
  };
  const choose = () => {
    setAsked(true);
    if (!live.testing) void live.toggleTest();
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4">
      <div role="dialog" aria-labelledby="meeting-setup-title" className="w-full max-w-md rounded-2xl bg-menu p-6 text-ink shadow-pop ring-1 ring-line-strong">
        <div className="flex items-center gap-1.5">
          {STEPS.map((s, i) => (
            <span key={s} className={`h-1.5 rounded-full transition-all ${i === step ? "w-6 bg-accent-fill" : i < step ? "w-1.5 bg-accent-fill/60" : "w-1.5 bg-ink/20"}`} />
          ))}
          <span className="ml-2 text-xs text-faint">
            Step {step + 1} of {STEPS.length}
          </span>
          <button type="button" aria-label="Close" onClick={close} className="ml-auto grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-ink">
            <X size={16} />
          </button>
        </div>

        {step === 0 && (
          <>
            <span className="mt-5 grid h-12 w-12 place-items-center rounded-full bg-accent-fill/15 text-accent">
              <Video size={22} />
            </span>
            <h2 id="meeting-setup-title" className="mt-3 text-lg font-bold">
              {withMic ? "Listening to a meeting and this microphone" : "Listening to a meeting"}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              {withMic
                ? "ReedArk will hear the people on the call, from the meeting's tab or window, and this computer's microphone too, for a preacher here."
                : "ReedArk will hear the meeting the way you do: the voices of the people on the call, from the meeting's tab or window."}
            </p>
            <p className="mt-2 flex gap-2 rounded-lg bg-surface-2 p-3 text-sm leading-snug text-muted">
              {withMic ? <Headphones size={16} className="mt-0.5 shrink-0 text-ink" /> : <MonitorUp size={16} className="mt-0.5 shrink-0 text-ink" />}
              {withMic
                ? "Wear headphones on this computer, so the call's sound doesn't reach the microphone and get heard twice."
                : "It won't hear this computer's microphone: a call doesn't play your own voice back. If the preacher is at this computer, choose “A meeting + this microphone”."}
            </p>
            <div className="mt-5 flex justify-end">
              <Button onClick={() => setAt(1)}>Next</Button>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <h2 id="meeting-setup-title" className="mt-5 text-lg font-bold">
              Open the meeting
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">Open Zoom, Google Meet or Teams on this computer and join the call. A meeting in a Chrome or Edge tab works best.</p>
            <div className="mt-5 flex justify-between">
              <Button variant="ghost" onClick={() => setAt(0)}>
                Back
              </Button>
              <Button onClick={() => setAt(2)}>
                <Check size={15} /> The meeting is open
              </Button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h2 id="meeting-setup-title" className="mt-5 text-lg font-bold">
              Choose the meeting
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">Press Choose the meeting. In the window that opens:</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm leading-snug text-muted">
              <li>Pick the meeting&apos;s tab (its name starts with Meet, Zoom or Teams) or its window.</li>
              <li>
                Turn on <b className="text-ink">Share tab audio</b> (or <b className="text-ink">Share system audio</b>).
              </li>
              <li>
                Press <b className="text-ink">Share</b>.
              </li>
            </ol>
            {asked && live.error && <p className="mt-3 rounded-lg bg-negative/10 p-3 text-sm text-negative-ink">{live.error}</p>}
            <div className="mt-5 flex justify-between">
              <Button variant="ghost" onClick={() => setAt(1)}>
                Back
              </Button>
              <Button onClick={choose} disabled={asked && !live.error && !live.testing}>
                {asked && !live.error && !live.testing ? <LoaderCircle size={15} className="animate-spin" /> : <MonitorUp size={15} />}
                {asked && live.error ? "Try again" : "Choose the meeting"}
              </Button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <h2 id="meeting-setup-title" className="mt-5 text-lg font-bold">
              Check it&apos;s hearing
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              Ask someone on the call to speak, or play a few seconds of a video in the meeting{withMic ? ", and say something into this microphone" : ""}. The circle moves when sound comes in.
            </p>
            <div className="mt-4 flex justify-center">
              <ListeningOrb levelRef={live.levelRef} size={96} label="" />
            </div>
            {tips && (
              <ul className="mt-3 list-disc space-y-1 rounded-lg bg-surface-2 py-3 pr-3 pl-8 text-sm leading-snug text-muted">
                <li>Share the meeting&apos;s own tab (Meet – …, Zoom – …), not a lobby page or ReedArk.</li>
                <li>Turn on &ldquo;Share tab audio&rdquo; when you share.</li>
                <li>Your own voice doesn&apos;t come through a shared meeting: have someone else on the call speak.</li>
              </ul>
            )}
            <div className="mt-5 flex flex-wrap justify-between gap-2">
              {tips ? (
                <Button variant="ghost" onClick={() => (setTips(false), live.rechooseMeeting())}>
                  Choose again
                </Button>
              ) : (
                <Button variant="ghost" onClick={() => setTips(true)}>
                  Nothing&apos;s coming in
                </Button>
              )}
              <Button onClick={() => setAt(4)}>
                <Check size={15} /> It&apos;s moving
              </Button>
            </div>
          </>
        )}

        {step === 4 && (
          <>
            <h2 id="meeting-setup-title" className="mt-5 text-lg font-bold">
              Show the verses on the call
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">Open one of these (it opens in a new tab), then present that tab in the meeting for the whole service.</p>
            <div className="mt-3 grid gap-2">
              <button
                type="button"
                onClick={() => {
                  setShow("camera");
                  // A tab, not a window: a shared tab sends the page alone, without the browser's bar.
                  window.open(`${output}/camera`, "reedark-camera");
                }}
                className={`flex gap-3 rounded-xl p-3 text-left ring-1 transition ${show === "camera" ? "bg-accent-fill/10 ring-accent" : "bg-surface-2 ring-line hover:ring-line-strong"}`}
              >
                <Camera size={18} className="mt-0.5 shrink-0 text-accent" />
                <span>
                  <span className="flex items-center gap-1.5 text-sm font-semibold">
                    The preacher&apos;s face, with the verses over it <ExternalLink size={12} className="text-faint" />
                  </span>
                  <span className="mt-0.5 block text-xs leading-snug text-muted">This computer&apos;s camera, all the time; each verse along the bottom as it goes live. Choose the camera on that page.</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShow("verses");
                  window.open(output, "reedark-projector");
                }}
                className={`flex gap-3 rounded-xl p-3 text-left ring-1 transition ${show === "verses" ? "bg-accent-fill/10 ring-accent" : "bg-surface-2 ring-line hover:ring-line-strong"}`}
              >
                <Presentation size={18} className="mt-0.5 shrink-0 text-accent" />
                <span>
                  <span className="flex items-center gap-1.5 text-sm font-semibold">
                    The verses, full screen <ExternalLink size={12} className="text-faint" />
                  </span>
                  <span className="mt-0.5 block text-xs leading-snug text-muted">The projector page, as the church sees it: verses, lyrics and slides on your background.</span>
                </span>
              </button>
            </div>
            {show && (
              <div className="mt-3 rounded-lg bg-surface-2 p-3 text-sm leading-snug text-muted">
                <p className="font-semibold text-ink">Then, in the meeting, share the tab (not a window, which shows the browser&apos;s bar):</p>
                <ul className="mt-1 space-y-0.5">
                  <li>
                    <b className="text-ink">Google Meet, or Zoom or Teams in the browser:</b> Present / Share → <b className="text-ink">A tab</b> → {show === "camera" ? "Camera · ReedArk" : "Projector · ReedArk"}
                  </li>
                  <li>
                    <b className="text-ink">Zoom or Teams app:</b> press <b className="text-ink">Full screen</b> on the ReedArk page first, then share its window
                  </li>
                </ul>
                {show === "camera" && <p className="mt-2">Turn your own camera off in the meeting, or your face shows twice.</p>}
              </div>
            )}
            <div className="mt-5 flex justify-between">
              <Button variant="ghost" onClick={() => setAt(3)}>
                Back
              </Button>
              <Button onClick={() => setAt(5)}>{show ? "Next" : "Skip for now"}</Button>
            </div>
          </>
        )}

        {step === 5 && (
          <>
            <span className="mt-5 grid h-12 w-12 place-items-center rounded-full bg-accent-fill/15 text-accent">
              <Check size={22} />
            </span>
            <h2 id="meeting-setup-title" className="mt-3 text-lg font-bold">
              You&apos;re ready
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              Press Start when the service begins: ReedArk keeps the meeting shared until then. Turn on <b className="text-ink">Live</b> (L) so each verse goes to the call as it&apos;s preached.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="ghost" onClick={close}>
                Done
              </Button>
              <Button
                onClick={() => {
                  close();
                  void live.start();
                }}
              >
                Start now
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
