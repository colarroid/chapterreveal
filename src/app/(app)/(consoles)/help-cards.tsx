"use client";

import { CircleCheck, MessageCircle, MessagesSquare, WifiOff, X } from "lucide-react";
import { Docked } from "@/components/notice-dock";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Button } from "@/components/ui";
import { WHATSAPP as BRAND_WHATSAPP } from "@/lib/brand";
import { offlineKit, offlineReadiness } from "@/lib/offline-kit";
import { supabaseBrowser } from "@/lib/supabase/client";

// Under each console's right-hand column: a few cards in turn (the members'
// QR code, "Help ReedArk improve"), one at a time, moving on by themselves
// every few seconds unless the mouse is over them, with dots to pick one;
// a quiet word on whether this computer is ready for a service with the
// internet gone (the models download behind the console); and a quick
// WhatsApp chat with the ReedArk team.

/** The survey asked now. A new round (new questions, asked again) is a new name here. */
export const SURVEY_ROUND = "2026-12";
/** How long a card stays before the next. */
const TURN_MS = 9000;
/** "Ready for offline" stays this long once the models are in, then goes. */
const READY_SHOWN_MS = 5 * 60_000;

/** How far the offline models have got, quietly: the share while downloading, "Ready for offline" for a few minutes once they're in. */
function OfflineReady() {
  const parts = useSyncExternalStore(offlineKit.subscribe, offlineKit.get, offlineKit.get);
  const { state, share } = offlineReadiness(parts);
  // Once ready, the message stays READY_SHOWN_MS, then goes for this visit.
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (state !== "ready") return;
    const t = setTimeout(() => setGone(true), READY_SHOWN_MS);
    return () => clearTimeout(t);
  }, [state]);
  if (state === "ready" && gone) return null;
  const text = state === "ready" ? "Ready for offline" : state === "failed" ? "Offline not ready" : `Getting ready for offline · ${Math.floor(share * 100)}%`;
  return (
    <span
      role="status"
      title={state === "failed" ? "The offline models couldn't download. They try again every minute, and as soon as the internet is back." : "The verse finder and offline listening, kept on this computer for a service with the internet gone."}
      className="inline-flex min-w-0 items-center gap-1 truncate text-[11px] text-muted tabular-nums"
    >
      {state === "ready" && <CircleCheck size={11} className="shrink-0 text-accent" />}
      <span className="truncate">{text}</span>
    </span>
  );
}

/**
 * The offline models couldn't download (they keep trying: lib/offline-kit.ts):
 * one line at the bottom, once for the whole page, until they're in. Without
 * them, a service with the internet gone goes unheard.
 */
export function OfflineDownloadNotice() {
  const parts = useSyncExternalStore(offlineKit.subscribe, offlineKit.get, offlineKit.get);
  if (offlineReadiness(parts).state !== "failed") return null;
  return (
    <Docked role="status">
      <div className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-menu py-1.5 pr-3 pl-2.5 text-xs text-ink shadow-pop ring-1 ring-line-strong">
        <WifiOff size={12} className="shrink-0 text-muted" aria-hidden />
        <span>Offline listening isn&apos;t downloaded. Connect to the internet.</span>
      </div>
    </Docked>
  );
}

/** The team's WhatsApp number, as on the website (lib/brand.ts); no button without it. */
const WHATSAPP = BRAND_WHATSAPP.replace(/\D/g, "");

export function HelpCards({ memberCard, churchId, userId }: { memberCard: ReactNode; churchId: string; userId: string }) {
  // Whether this person has answered this round's survey (asked once, quietly).
  const [answered, setAnswered] = useState<boolean | null>(null);
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    let live = true;
    void supabaseBrowser()
      .from("feedback")
      .select("id")
      .eq("round", SURVEY_ROUND)
      .eq("user_id", userId)
      .limit(1)
      .then(({ data, error }) => live && setAnswered(error ? true : (data?.length ?? 0) > 0));
    return () => {
      live = false;
    };
  }, [userId]);

  const cards: { key: string; body: ReactNode }[] = [];
  if (memberCard) cards.push({ key: "members", body: memberCard });
  if (answered === false) cards.push({ key: "survey", body: <SurveyCard onOpen={() => setAsking(true)} /> });

  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  const shown = cards.length ? at % cards.length : 0;
  useEffect(() => {
    if (held || cards.length < 2) return;
    const t = setTimeout(() => setAt((n) => n + 1), TURN_MS);
    return () => clearTimeout(t);
  }, [held, cards.length, at]);

  if (!cards.length && !WHATSAPP) return null;
  return (
    <section
      aria-label="ReedArk"
      className="shrink-0 overflow-hidden card"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      {cards.length > 0 && (
        <div className="flex transition-transform duration-500 ease-out motion-reduce:transition-none" style={{ transform: `translateX(-${shown * 100}%)` }}>
          {cards.map((c, i) => (
            <div key={c.key} className="w-full shrink-0 p-3" aria-hidden={i !== shown} inert={i !== shown}>
              {c.body}
            </div>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2 border-t border-line px-3 py-2">
        {cards.length > 1 && (
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Cards">
            {cards.map((c, i) => (
              <button
                key={c.key}
                type="button"
                role="tab"
                aria-selected={i === shown}
                aria-label={c.key === "members" ? "For church members" : "Help ReedArk improve"}
                onClick={() => setAt(i)}
                className={`h-1.5 rounded-full transition-all ${i === shown ? "w-5 bg-ink" : "w-1.5 bg-ink/25 hover:bg-ink/50"}`}
              />
            ))}
          </div>
        )}
        <OfflineReady />
        {WHATSAPP && (
          <a
            href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent("Hi ReedArk, I need help with")}`}
            target="_blank"
            rel="noopener"
            className="ml-auto inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-black px-3 whitespace-nowrap font-mono text-[11px] font-medium tracking-[0.06em] text-white uppercase ring-1 ring-line-strong transition hover:ring-[#f5f3f0]/40"
            title="Get help from the ReedArk team on WhatsApp"
          >
            <MessageCircle size={13} className="fill-[#25d366] text-[#25d366]" /> Get help
          </a>
        )}
      </div>
      {asking && <Survey churchId={churchId} userId={userId} onClose={(done) => (setAsking(false), done && setAnswered(true))} />}
    </section>
  );
}

function SurveyCard({ onOpen }: { onOpen: () => void }) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid h-14 w-14 shrink-0 place-items-center rounded-md bg-accent-fill/12 text-accent lg:h-[84px] lg:w-[84px]">
        <MessagesSquare size={30} />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-muted">Help ReedArk improve</p>
        <p className="mt-0.5 text-sm leading-snug font-bold">3 quick questions, 2 minutes. Our team reads every answer.</p>
        <button type="button" onClick={onOpen} className="mt-2 inline-flex h-7 items-center gap-1.5 rounded-md bg-surface-2 px-2.5 text-xs font-semibold transition-colors hover:bg-surface-3">
          Share your thoughts
        </button>
      </div>
    </div>
  );
}

/** The survey: three questions, sent once per round. */
function Survey({ churchId, userId, onClose }: { churchId: string; userId: string; onClose: (done: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [easier, setEasier] = useState("");
  const [wrong, setWrong] = useState("");
  const [score, setScore] = useState<number | null>(null);
  const [state, setState] = useState<"asking" | "sending" | "thanks">("asking");
  const [error, setError] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const ready = score !== null || !!easier.trim() || !!wrong.trim();
  async function send() {
    setError("");
    setState("sending");
    const { error: e } = await supabaseBrowser()
      .from("feedback")
      .insert({ church_id: churchId, user_id: userId, round: SURVEY_ROUND, answers: { easier: easier.trim().slice(0, 2000), wrong: wrong.trim().slice(0, 2000) }, score });
    // Already answered this round (another tab): that's a thank-you too.
    if (e && !/duplicate|unique/i.test(e.message)) {
      setState("asking");
      return setError(e.message.includes("feedback") ? "This needs migration 0091. Ask your admin to run it." : e.message);
    }
    setState("thanks");
  }
  return (
    <dialog
      ref={dialog}
      aria-label="Help ReedArk improve"
      onClose={() => onClose(state === "thanks")}
      // Esc closes this; it never reaches the console (where it clears the screen).
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => e.target === dialog.current && dialog.current?.close()}
      className="dialog-in console m-auto w-[min(520px,calc(100vw-32px))] modal-surface p-0"
    >
      <div className="p-6">
        <div className="flex items-start justify-between">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-accent-fill/12 text-accent">
            <MessagesSquare size={22} />
          </span>
          <button type="button" aria-label="Close" onClick={() => dialog.current?.close()} className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-ink">
            <X size={16} />
          </button>
        </div>
        {state === "thanks" ? (
          <>
            <h2 className="mt-4 text-lg font-bold">Thank you</h2>
            <p className="mt-1 text-sm text-muted">Our team reads every answer, and it shapes what ReedArk works on next.</p>
            <Button size="sm" className="mt-5" onClick={() => dialog.current?.close()}>
              Done
            </Button>
          </>
        ) : (
          <>
            <h2 className="mt-4 text-lg font-bold">Help us decide what ReedArk builds next</h2>
            <p className="mt-1 text-sm text-muted">Three quick questions. It takes 2 minutes, and our team reads every response.</p>
            <label className="mt-5 block">
              <span className="text-sm font-semibold">What would make your Sundays easier with ReedArk?</span>
              <textarea value={easier} onChange={(e) => setEasier(e.target.value)} rows={3} className="mt-1.5 block w-full resize-y rounded-lg bg-surface-2 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ink/70 focus-visible:ring-inset" />
            </label>
            <label className="mt-4 block">
              <span className="text-sm font-semibold">What&apos;s one thing ReedArk gets wrong, or that frustrates you?</span>
              <textarea value={wrong} onChange={(e) => setWrong(e.target.value)} rows={3} className="mt-1.5 block w-full resize-y rounded-lg bg-surface-2 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ink/70 focus-visible:ring-inset" />
            </label>
            <fieldset className="mt-4">
              <legend className="text-sm font-semibold">How likely are you to recommend ReedArk to another church?</legend>
              <div className="mt-2 grid grid-cols-11 gap-1">
                {Array.from({ length: 11 }, (_, n) => (
                  <button key={n} type="button" aria-pressed={score === n} onClick={() => setScore(n)} className={`h-9 rounded-md text-sm font-semibold tabular-nums transition ${score === n ? "bg-ink text-bg" : "bg-surface-2 hover:bg-surface-3"}`}>
                    {n}
                  </button>
                ))}
              </div>
              <div className="mt-1 flex justify-between text-[11px] text-muted">
                <span>Not likely</span>
                <span>Very likely</span>
              </div>
            </fieldset>
            {error && <p className="mt-3 text-sm text-negative">{error}</p>}
            <div className="mt-6 flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => dialog.current?.close()}>
                Cancel
              </Button>
              <Button size="sm" loading={state === "sending"} disabled={!ready} onClick={() => void send()}>
                Share your thoughts
              </Button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
