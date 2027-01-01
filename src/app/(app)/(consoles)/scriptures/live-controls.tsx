"use client";

// The live controls shared by Scriptures and Song Lyrics: the mic bar, the start cover and its checks, End service, the level meter.

import { drawWhileSeen } from "@/lib/while-seen";
import { screensFollowing } from "@/components/screen-receipts";
import { Circle, CircleCheck, Laptop, Link2, LoaderCircle, Maximize, Mic, Play, Presentation, Square, Timer, WifiOff } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { confirmDialog } from "@/components/confirm";
import { ListeningOrb } from "@/components/listening-orb";
import { Dropdown } from "@/components/dropdown";
import { Button, buttonStyles, Chip, PixelLoader } from "@/components/ui";
import { formatServiceTime, FREE_SERVICE_HOURS } from "@/lib/plans";
import { useLiveValue } from "@/lib/live/live-value";
import { useUpgrade } from "../../upgrade";
import { SoundLow } from "./sound-notice";
import { useLiveService, useRunningService } from "./use-live-service";
import { createPortal } from "react-dom";
import { SIDE_ACTIONS_ID, SIDE_BUTTON, SideLabel } from "../../header";
import { onSite } from "@/lib/app-host";

export function ControlBar({
  live,
  praying = false,
  design,
}: {
  live: ReturnType<typeof useLiveService>;
  /** In prayer: verses heard wait as cards (lib/live/prayer.ts). */
  praying?: boolean;
  /** The Design button, on this row until the service starts. */
  design?: ReactNode;
}) {
  // The service's running time is recorded (History), not shown here.

  return (
    <div className="@container flex flex-wrap items-center gap-x-4 gap-y-3 card px-4 py-3">
      {/* A div, not a label: a click on a list option inside a label "clicks" the picker again, and the list reopened. */}
      <div data-tour="mic" className="flex min-w-28 flex-1 items-center">
        <span className="sr-only">Audio input</span>
        {/* One pill: the mic icon, then the microphone's name, its level filling behind both. */}
        <Dropdown
          ariaLabel="Audio input"
          icon={<Mic size={16} className="shrink-0 text-muted" />}
          value={live.deviceId}
          onChange={live.setDeviceId}
          disabled={live.phase === "starting" || live.phase === "ending"}
          placeholder="No inputs found"
          options={live.inputs.map((d) => ({ value: d.deviceId, label: d.label }))}
          // The level fills the picker behind the microphone's name (no bar beside it).
          backdrop={<LevelFill levelRef={live.levelRef} active={live.phase === "live" || live.testing} />}
          className="h-9 w-full max-w-80 min-w-0 text-sm font-semibold"
        />
        <SoundLow show={live.phase === "live" && live.warnings.poorSound} />
      </div>
      {/* Test mic is on the start card (PreServiceChecks): the meter here moves with it. */}

      {/* The buttons keep to one row beside the picker: in a narrow bar (split screen, a small laptop) they show their icons only. */}
      <div className="ml-auto flex shrink-0 items-center gap-2 @[36rem]:gap-3">

        {praying && (
          <Chip tone="neutral">
            <span title="A prayer: verses quoted in it wait as cards for you to put up; a verse named goes up">Prayer · quoted verses wait as cards</span>
          </Chip>
        )}
        {live.phase === "live" && live.status !== "live" && !live.warnings.offline && (
          <Chip tone="warn">
            <WifiOff size={13} /> Reconnecting
          </Chip>
        )}
        {live.phase === "ending" && <PixelLoader label="Saving transcript" />}
        {(live.phase === "idle" || live.phase === "starting") && <OutputLinksButton />}
        {design && (
          <span data-tour="design" className="inline-flex">
            {design}
          </span>
        )}
        <EndServiceButton live={live} />
      </div>
    </div>
  );
}

/**
 * The screens' links (the projector's, and vMix's or OBS's for the
 * livestream), in Settings, opened in a new tab so the console stays as it
 * is. Beside Design on the mic row until the service starts.
 */
export function OutputLinksButton() {
  return (
    <a
      data-tour="links"
      href="/settings#output"
      target="_blank"
      rel="noopener"
      title="The projector's link, and links for vMix or OBS (opens Settings in a new tab)"
      aria-label="Screen links"
      className={`label-caps inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-3 text-[11px] transition active:scale-[0.97] @[36rem]:px-4 ${buttonStyles.outline}`}
    >
      {/* In a narrow bar, the icon only (its title says what it is). */}
      <Link2 size={14} /> <span className="hidden @[36rem]:inline">Screen links</span>
    </a>
  );
}

// Covers the cards until the service starts, so the one thing to do next is
// obvious. The input picker and mic test above it stay usable.
export function StartOverlay({
  live,
  ready,
  notReadyLabel = "Loading Bible",
  title = "Ready when the service starts",
  action = "Start service",
  checks,
}: {
  live: ReturnType<typeof useLiveService>;
  ready: boolean;
  notReadyLabel?: string;
  title?: string;
  action?: string;
  /** What to check before starting (PreServiceChecks). */
  checks?: ReactNode;
}) {
  const starting = live.phase === "starting";
  const { locked, show: showUpgrade } = useUpgrade();
  // On Free: the service time left, or (used up) why listening won't start.
  const time = live.serviceTime;
  const left = time && typeof time.limit === "number" ? time.limit - time.used_before_open : null;
  // Free's time used (the console is locked, ../../upgrade.tsx): why it won't start.
  if (live.timeUp || locked)
    return (
      <div className="absolute inset-0 z-20 grid place-items-center rounded-lg bg-bg/70 p-4 backdrop-blur-sm">
        <div role="dialog" aria-modal="false" aria-labelledby="start-title" className="w-full max-w-sm rounded-xl bg-menu p-6 text-center shadow-pop ring-1 ring-line">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-surface-2 text-muted">
            <Timer size={24} />
          </span>
          <h2 id="start-title" className="mt-4 text-lg font-bold">Free service time used</h2>
          <p className="mt-0.5 text-sm leading-snug text-muted">
            Your church has used the Free plan&apos;s {FREE_SERVICE_HOURS} hours. Upgrade to Pro to get every feature back, with unlimited service time.
          </p>
          <button type="button" onClick={showUpgrade} className="mt-5 inline-flex h-10 w-full items-center justify-center rounded-full bg-accent-fill text-sm font-semibold text-on-accent transition hover:brightness-105">
            Upgrade to Pro
          </button>
        </div>
      </div>
    );
  // Start found the service running on another computer (two laptops at
  // church): ask before taking it over, rather than stopping that laptop's
  // listening without a word.
  if (live.elsewhere)
    return (
      <div className="absolute inset-0 z-20 grid place-items-center rounded-lg bg-bg/70 p-4 backdrop-blur-sm">
        <div role="alertdialog" aria-modal="false" aria-labelledby="elsewhere-title" aria-describedby="elsewhere-body" className="w-full max-w-sm rounded-xl bg-menu p-6 text-center shadow-pop ring-1 ring-line">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-warning/15 text-warning">
            <Laptop size={24} />
          </span>
          <h2 id="elsewhere-title" className="mt-4 text-lg font-bold">Service is running on another computer</h2>
          <p id="elsewhere-body" className="mt-1 text-sm leading-snug text-muted">
            It started at {new Date(live.elsewhere.startedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} and is listening there now. Take control to continue it on this computer: the other one stops listening, and it stays one service in History.
          </p>
          <Button className="mt-5 w-full" onClick={live.takeOver} disabled={!ready}>
            Take control and continue
          </Button>
          <Button variant="ghost" className="mt-2 w-full" onClick={live.leaveElsewhere}>
            Leave it on the other computer
          </Button>
        </div>
      </div>
    );
  // Opened again with its service still open, but quiet for a while: asked, so
  // it never seems to start by itself (lib/live/pick-up.ts).
  if (live.leftOpen && !starting) {
    const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    return (
      <div className="absolute inset-0 z-20 grid place-items-center rounded-lg bg-bg/70 p-4 backdrop-blur-sm">
        <div role="alertdialog" aria-modal="false" aria-labelledby="left-open-title" aria-describedby="left-open-body" className="w-full max-w-sm rounded-xl bg-menu p-6 text-center shadow-pop ring-1 ring-line">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-surface-2 text-muted">
            <Timer size={24} />
          </span>
          <h2 id="left-open-title" className="mt-4 text-lg font-bold">Continue this service?</h2>
          <p id="left-open-body" className="mt-1 text-sm leading-snug text-muted">
            It started at {time(live.leftOpen.startedAt)} and wasn&apos;t ended. It&apos;s been quiet since {time(live.leftOpen.lastSign)}, so it isn&apos;t listening now.
          </p>
          <Button className="mt-5 w-full" onClick={live.continueLeftOpen} disabled={!ready}>
            {ready ? "Continue service" : notReadyLabel}
          </Button>
          <Button variant="ghost" className="mt-2 w-full" onClick={live.endLeftOpen}>
            End it
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="absolute inset-0 z-20 grid place-items-center rounded-lg bg-bg/70 p-4 backdrop-blur-sm">
      <div role="dialog" aria-modal="false" aria-labelledby="start-title" className="w-full max-w-sm rounded-xl bg-menu p-6 text-center shadow-pop ring-1 ring-line">
        {/* The orb the console listens with, moving with the sound already coming in. */}
        <span className="flex justify-center">
          <ListeningOrb levelRef={live.levelRef} size={76} label="" />
        </span>
        <h2 id="start-title" className="mt-3 text-lg font-bold">{title}</h2>
        <p className="mt-0.5 text-sm leading-snug text-muted">Choose your sound input above, then start.</p>
        {checks}
        <Button data-tour="start" className="mt-5 w-full" onClick={() => void live.start()} loading={starting} disabled={!ready}>
          {!starting && <Play size={15} className="fill-current" />}
          {starting ? "Connecting" : ready ? action : notReadyLabel}
        </Button>
        {left !== null && (
          <p className="mt-3 text-xs text-faint">
            {formatServiceTime(left)} of free service time left.{" "}
            <a href={onSite("/pricing")} target="_blank" rel="noopener" className="font-semibold text-accent hover:underline">
              Pro is unlimited
            </a>
          </p>
        )}
      </div>
    </div>
  );
}

/** A level this loud, heard while testing: sound is coming in from the desk. */
export const SOUND_PEAK = 0.05;

/**
 * On the start card: the two things that go wrong most on a Sunday morning,
 * checked before the service. Sound coming in (from Test mic), and a screen
 * showing ReedArk (the projector window, vMix, OBS: the screens that answer
 * the console, components/screen-receipts.tsx). Each with the one click
 * that fixes it. Start never waits for them.
 */
export function PreServiceChecks({
  live,
  projectorOpen,
  projectorFull,
  presenting,
  onPresent,
  onFill,
}: {
  live: ReturnType<typeof useLiveService>;
  projectorOpen: boolean;
  projectorFull: boolean;
  presenting: boolean;
  onPresent: () => void;
  onFill: () => void;
}) {
  const screens = useLiveValue(screensFollowing);
  const [sound, setSound] = useState(false);
  const { testing, levelRef } = live;
  useEffect(() => {
    if (!testing) return;
    const t = setInterval(() => {
      if (levelRef.current.peak >= SOUND_PEAK) setSound(true);
    }, 200);
    return () => clearInterval(t);
  }, [testing, levelRef]);
  const row = (ok: boolean, text: string, fix?: ReactNode) => (
    <li className="flex min-h-9 flex-wrap items-center gap-x-2.5 gap-y-1.5 *:last:ml-auto">
      {ok ? <CircleCheck size={17} className="shrink-0 text-accent" /> : <Circle size={17} className="shrink-0 text-faint" />}
      <span className={`min-w-32 flex-1 ${ok ? "text-ink" : "text-muted"}`}>{text}</span>
      {!ok && fix}
    </li>
  );
  const notFull = projectorOpen && !projectorFull;
  return (
    <ul className="mt-4 space-y-1 rounded-lg bg-surface-2 px-3 py-2 text-left text-sm">
      {row(
        sound,
        sound ? "Sound is coming in" : testing ? "Listening… play or speak into the mic" : "Check the sound",
        !testing && (
          <Button data-tour="test-mic" size="sm" variant="outline" className="h-8!" onClick={() => void live.toggleTest()}>
            <Mic size={13} /> Test mic
          </Button>
        ),
      )}
      {notFull
        ? row(
            false,
            "The projector window isn't full screen",
            <Button size="sm" variant="outline" className="h-8!" onClick={onFill}>
              <Maximize size={13} /> Fill
            </Button>,
          )
        : row(
            screens.length > 0,
            screens.length ? `Showing on ${screens.length === 1 ? screens[0] : `${screens.length} screens`}` : "No screen connected yet",
            <Button data-tour="project" size="sm" variant="outline" className="h-8!" loading={presenting} onClick={onPresent}>
              <Presentation size={14} /> Project
            </Button>,
          )}
    </ul>
  );
}

// End service lives in the sidebar, above the keyboard shortcuts and the
// account, while a service is running: a round red button, its words on hover.
export function EndServiceButton({
  live,
  label = "End service",
  confirmTitle = "End this service?",
  confirmBody = "Listening stops. The transcript and the verses shown are saved to history.",
}: {
  live: ReturnType<typeof useLiveService>;
  label?: string;
  confirmTitle?: string;
  confirmBody?: string;
}) {
  // On the mic row, where the service is started and heard: only on the
  // console listening (the others follow it), and only while it runs.
  if (live.following || (live.phase !== "live" && live.phase !== "ending")) return null;
  // Red, like stopping a recording: End service and End worship.
  return (
    <Button
      size="sm"
      variant="danger"
      className="h-9!"
      disabled={live.phase === "ending"}
      onClick={async () => {
        if (await confirmDialog({ title: confirmTitle, body: confirmBody, confirmLabel: label })) void live.end("operator");
      }}
    >
      {live.phase === "ending" ? <LoaderCircle size={14} className="animate-spin" /> : <Square size={11} className="fill-current" />}
      {live.phase === "ending" ? "Ending…" : label}
    </Button>
  );
}

/**
 * The microphone's level, filling the input picker behind its name (the
 * Dropdown's backdrop): a tint that moves with the sound, red when it's too
 * loud. Drawn straight to the page each frame (transform only, so nothing is
 * laid out again), never through React.
 */
export function LevelFill({
  levelRef,
  active,
}: {
  levelRef: React.RefObject<{ rms: number; peak: number }>;
  active: boolean;
}) {
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Speech sits around -30 to -12 dBFS; map -60..0 dB onto the width.
    const part = (v: number) => (v > 0 ? Math.max(0, Math.min(1, (20 * Math.log10(v) + 60) / 60)) : 0);
    if (!active) {
      if (bar.current) bar.current.style.transform = "scaleX(0)";
      return;
    }
    const box = bar.current?.parentElement;
    if (!box) return;
    let wasHot = false;
    let drawn = "";
    const draw = () => {
      const { rms, peak } = levelRef.current;
      // The level changes a few times a second: nothing to draw in between.
      if (drawn === `${rms}|${peak}`) return;
      drawn = `${rms}|${peak}`;
      const hot = peak >= 0.98;
      if (bar.current) bar.current.style.transform = `scaleX(${part(rms)})`;
      if (hot !== wasHot) {
        wasHot = hot;
        bar.current?.classList.toggle("bg-negative/25", hot);
        bar.current?.classList.toggle("bg-accent-fill/25", !hot);
      }
    };
    return drawWhileSeen(box, draw);
  }, [active, levelRef]);

  return (
    <span className="absolute inset-0 block" title="Input level (red: too loud)">
      <div ref={bar} className="absolute inset-0 origin-left bg-accent-fill/25 will-change-transform" style={{ transform: "scaleX(0)" }} />
    </span>
  );
}

/**
 * End service in the sidebar, on every console (Scriptures, Song Lyrics and
 * Slides) while a service is being heard: it follows the operator, not only
 * the console Start was pressed in. Ends the one service, as the mic row's does.
 */
export function EndServiceSideButton() {
  const end = useRunningService();
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [ending, setEnding] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the sidebar's slot exists only once the page is in the browser
  useEffect(() => setSlot(document.getElementById(SIDE_ACTIONS_ID)), []);
  if (!slot || !end) return null;
  return createPortal(
    <button
      type="button"
      aria-label="End service"
      disabled={ending}
      onClick={async () => {
        if (!(await confirmDialog({ title: "End this service?", body: "Listening stops. The transcript and the verses shown are saved to history.", confirmLabel: "End service", danger: true }))) return;
        setEnding(true);
        await end("operator").finally(() => setEnding(false));
      }}
      className={`${SIDE_BUTTON} bg-negative text-white shadow-card hover:brightness-110 disabled:opacity-60`}
    >
      {ending ? <LoaderCircle size={16} className="animate-spin" /> : <Square size={13} className="fill-current" />}
      <SideLabel icon={<Square size={13} className="fill-current" />} label="End service" danger />
    </button>,
    slot,
  );
}
