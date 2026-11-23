"use client";

import { ChevronDown, MonitorPlay, Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui";
import { onHeardLine } from "@/lib/live/heard";
import {
  ASK_WINDOW_MS,
  COOLDOWN_MS,
  HeardWindow,
  MAX_WHAT,
  SAID_WINDOW_MS,
  SAME_MOMENT_MS,
  SUGGESTION_MS,
  cleanWhat,
  type CueMode,
  type ShownHow,
  type SlideCue,
} from "@/lib/slides/cues";
import { supabaseBrowser } from "@/lib/supabase/client";
import { isListening } from "../scriptures/use-live-service";

// The Slides console's cues (lib/slides/cues.ts): it hears what the listening
// console hears, asks the AI now and then whether one of the church's
// moments is starting, and offers that slide (a card, over whichever console
// is open) or puts it up by itself. And it keeps what was said before each
// slide put up during a service (slide_moments), to learn from.

/** A slide, as far as cues go. */
interface CueSlide {
  id: string;
  deck_id: string | null;
  title: string;
}

/** What the card over the consoles says. */
type Notice = { kind: "suggest" | "auto"; cue: SlideCue; slide: CueSlide; why: string };

/** How long the card stays after a slide went up by itself. */
const AUTO_NOTICE_MS = 20_000;

export function useSlideCues<S extends CueSlide>({
  churchId,
  userId,
  slides,
  onAir,
  show,
  takeOff,
}: {
  churchId: string;
  userId: string;
  slides: S[];
  /** The slide on the screen from this console, if any. */
  onAir: string | null;
  /** Puts a slide up; whether it went up. */
  show: (slide: S, how: Exclude<ShownHow, "hand">) => Promise<boolean>;
  /** Takes it off again (a slide that went up by itself, and wasn't wanted). */
  takeOff: () => void;
}) {
  const [cues, setCues] = useState<SlideCue[]>([]);
  /** Migration 0096 not run: cues stay out of sight. */
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let live = true;
    void supabaseBrowser()
      .from("slide_cues")
      .select("id, slide_id, what, mode, enabled")
      .eq("church_id", churchId)
      .then(({ data, error }) => {
        if (!live) return;
        if (error) setMissing(true);
        else setCues((data ?? []) as SlideCue[]);
      });
    return () => {
      live = false;
    };
  }, [churchId]);

  const [notice, setNotice] = useState<Notice | null>(null);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), notice.kind === "auto" ? AUTO_NOTICE_MS : SUGGESTION_MS);
    return () => clearTimeout(t);
  }, [notice]);

  // The latest of everything, for the listener (set up once).
  const latest = useRef({ cues, slides, onAir, show });
  useEffect(() => {
    latest.current = { cues, slides, onAir, show };
  });

  const heard = useRef(new HeardWindow());
  /** When each cue last fired or was offered. */
  const offered = useRef(new Map<string, number>());
  /** The cue a slide is going up for, so its moment is kept as that. */
  const pending = useRef<{ slideId: string; how: Exclude<ShownHow, "hand">; cueId: string } | null>(null);

  useEffect(() => {
    let asking = false;
    let lastAsked = 0;
    return onHeardLine(({ serviceId, text, at }) => {
      const w = heard.current;
      w.add(serviceId, text, at);
      const now = Date.now();
      if (asking || !w.due(now, lastAsked)) return;
      const { cues, slides, onAir } = latest.current;
      // The cues that may fire now: on, with their slide, not up already, not offered lately.
      const open = cues.filter((c) => c.enabled && c.slide_id !== onAir && slides.some((s) => s.id === c.slide_id) && now - (offered.current.get(c.id) ?? 0) > COOLDOWN_MS);
      if (!open.length) return;
      asking = true;
      lastAsked = now;
      w.asked();
      void fetch("/api/slides/cue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ heard: w.since(ASK_WINDOW_MS, now), cues: open.map((c) => c.id) }),
      })
        .then((r) => (r.ok ? (r.json() as Promise<{ cue: string | null; sure: boolean; why: string }>) : null))
        .then(async (answer) => {
          const cue = answer?.cue ? latest.current.cues.find((c) => c.id === answer.cue) : null;
          const slide = cue ? latest.current.slides.find((s) => s.id === cue.slide_id) : null;
          if (!cue || !slide || !answer) return;
          offered.current.set(cue.id, Date.now());
          if (cue.mode === "auto" && answer.sure) {
            pending.current = { slideId: slide.id, how: "auto", cueId: cue.id };
            if (await latest.current.show(slide, "auto")) return setNotice({ kind: "auto", cue, slide, why: answer.why });
            pending.current = null;
          }
          // Not sure, or only to suggest (or another computer has the screen): a card to press.
          setNotice({ kind: "suggest", cue, slide, why: answer.why });
        })
        .catch(() => {})
        .finally(() => {
          asking = false;
        });
    });
  }, []);

  // A slide going up during a service: what was said before it, kept. Slides
  // stepped through in one presentation are one moment (its first slide).
  const lastKept = useRef<{ deck: string | null; slide: string; at: number } | null>(null);
  useEffect(() => {
    if (!onAir || missing) return;
    const slide = latest.current.slides.find((s) => s.id === onAir);
    const w = heard.current;
    const serviceId = w.service;
    const p = pending.current?.slideId === onAir ? pending.current : null;
    pending.current = null;
    if (!slide || !serviceId || !isListening()) return;
    const now = Date.now();
    const last = lastKept.current;
    if (!p && last && last.deck !== null && last.deck === slide.deck_id && now - last.at < SAME_MOMENT_MS) return;
    lastKept.current = { deck: slide.deck_id, slide: slide.id, at: now };
    void supabaseBrowser()
      .from("slide_moments")
      .insert({ church_id: churchId, service_id: serviceId, slide_id: slide.id, deck_id: slide.deck_id, said: w.since(SAID_WINDOW_MS, now).slice(-4000), how: p?.how ?? "hand", cue_id: p?.cueId ?? null })
      .then(() => {});
  }, [onAir, missing, churchId]);

  const saveCue = useCallback(
    async (slideId: string, what: string, mode: CueMode): Promise<string | void> => {
      const text = cleanWhat(what);
      if (text.length < 2) return "Say what the moment is, e.g. the offering.";
      const { data, error } = await supabaseBrowser()
        .from("slide_cues")
        .upsert({ church_id: churchId, slide_id: slideId, what: text, mode, enabled: true, created_by: userId, updated_at: new Date().toISOString() }, { onConflict: "slide_id" })
        .select("id, slide_id, what, mode, enabled")
        .single();
      if (error || !data) return error?.message.includes("slide_cues") ? "This needs migration 0096. Ask your admin to run it." : (error?.message ?? "Couldn't save.");
      setCues((list) => [...list.filter((c) => c.slide_id !== slideId), data as SlideCue]);
    },
    [churchId, userId],
  );
  const removeCue = useCallback(async (slideId: string) => {
    setCues((list) => list.filter((c) => c.slide_id !== slideId));
    await supabaseBrowser().from("slide_cues").delete().eq("slide_id", slideId);
  }, []);

  const card = notice && (
    <CueCard
      notice={notice}
      onShow={() => {
        pending.current = { slideId: notice.slide.id, how: "suggested", cueId: notice.cue.id };
        void latest.current.show(notice.slide as S, "suggested");
        setNotice(null);
      }}
      onTakeOff={() => {
        takeOff();
        setNotice(null);
      }}
      onClose={() => setNotice(null)}
    />
  );

  return { cues, missing, saveCue, removeCue, card };
}

/** The card over whichever console is open: a slide to put up, or one that just went up. */
function CueCard({ notice, onShow, onTakeOff, onClose }: { notice: Notice; onShow: () => void; onTakeOff: () => void; onClose: () => void }) {
  const name = notice.slide.title || "this slide";
  // Drawn at the page's end: the Slides console may be out of sight (another console is open).
  return createPortal(
    <div role="status" className="console pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4">
      <div className="pointer-events-auto flex max-w-[min(640px,100%)] items-center gap-2.5 rounded-full bg-ink py-2 pr-2 pl-3 text-sm text-bg shadow-pop">
        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${notice.kind === "auto" ? "bg-negative" : "bg-accent-fill"} text-white`}>
          {notice.kind === "auto" ? <MonitorPlay size={15} /> : <Sparkles size={15} />}
        </span>
        <span className="min-w-0 truncate">
          {notice.kind === "auto" ? (
            <>
              Put up <b>{name}</b>: sounds like {notice.cue.what}.
            </>
          ) : (
            <>
              Sounds like {notice.cue.what}. Show <b>{name}</b>?
            </>
          )}
        </span>
        {notice.kind === "auto" ? (
          <button type="button" onClick={onTakeOff} className="h-8 shrink-0 rounded-full bg-bg px-3 text-xs font-bold text-ink transition hover:bg-bg/90">
            Take it off
          </button>
        ) : (
          <button type="button" onClick={onShow} className="h-8 shrink-0 rounded-full bg-bg px-3 text-xs font-bold text-ink transition hover:bg-bg/90">
            Show it
          </button>
        )}
        <button type="button" aria-label="Dismiss" onClick={onClose} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-bg/70 transition hover:bg-bg/15 hover:text-bg">
          <X size={15} />
        </button>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Under a slide: the moment it's for, so it's offered (or put up) when that's
 * said during a service. Closed, one slim line, like the speaker notes.
 */
export function SlideCueSettings({
  slideId,
  cue,
  onSave,
  onRemove,
}: {
  slideId: string;
  cue: SlideCue | undefined;
  onSave: (slideId: string, what: string, mode: CueMode) => Promise<string | void>;
  onRemove: (slideId: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [what, setWhat] = useState(cue?.what ?? "");
  const [mode, setMode] = useState<CueMode>(cue?.mode ?? "suggest");
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState("");
  // What was said before this slide went up in past services, to word it from.
  const [before, setBefore] = useState<string[] | null>(null);
  useEffect(() => {
    if (!open || before) return;
    let live = true;
    void supabaseBrowser()
      .from("slide_moments")
      .select("said")
      .eq("slide_id", slideId)
      .neq("said", "")
      .order("shown_at", { ascending: false })
      .limit(3)
      .then(({ data }) => live && setBefore((data ?? []).map((m) => (m.said as string).slice(-180))));
    return () => {
      live = false;
    };
  }, [open, before, slideId]);

  const changed = cleanWhat(what) !== (cue?.what ?? "") || mode !== (cue?.mode ?? "suggest");
  async function save() {
    setSaving(true);
    setNote("");
    const problem = await onSave(slideId, what, mode);
    setSaving(false);
    setNote(problem ?? "Saved. It listens during services.");
  }

  return (
    <section aria-label="Show when it's said" className="shrink-0 rounded-lg bg-surface-2 px-3 py-1.5">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex h-7 w-full items-center gap-2 text-left text-[13px]">
        <Sparkles size={14} className={cue ? "shrink-0 text-accent" : "shrink-0 text-muted"} />
        <span className="font-semibold">Show when it&apos;s said</span>
        <span className="min-w-0 truncate text-xs text-muted">{cue ? `${cue.what} · ${cue.mode === "auto" ? "goes up by itself" : "suggested"}` : "put this slide up at a moment in the service"}</span>
        <ChevronDown size={15} className={`ml-auto shrink-0 text-muted transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="space-y-2.5 pt-2 pb-1.5">
          <label className="block">
            <span className="text-xs font-semibold text-muted">When they talk about</span>
            <input
              value={what}
              onChange={(e) => setWhat(e.target.value.slice(0, MAX_WHAT))}
              placeholder="e.g. the offering, giving or tithes"
              className="mt-1 block h-9 w-full rounded-lg bg-bg px-3 text-sm outline-none placeholder:text-faint focus-visible:ring-2 focus-visible:ring-ink/70 focus-visible:ring-inset"
            />
            <span className="mt-1 block text-[11px] text-faint">Listened for by meaning, not exact words: &ldquo;let&apos;s honour God with our substance&rdquo; is the offering.</span>
          </label>
          <div role="radiogroup" aria-label="What happens" className="inline-flex rounded-full bg-bg p-0.5 text-xs font-semibold">
            {(
              [
                ["suggest", "Suggest it"],
                ["auto", "Put it up by itself"],
              ] as const
            ).map(([m, label]) => (
              <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={`h-7 rounded-full px-3 transition ${mode === m ? "bg-ink text-bg" : "text-muted hover:text-ink"}`}>
                {label}
              </button>
            ))}
          </div>
          {before && before.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-muted">Said before it went up last time</p>
              <ul className="mt-1 space-y-1">
                {before.map((b, i) => (
                  <li key={i} className="line-clamp-2 rounded-md bg-bg px-2.5 py-1.5 text-xs text-muted">
                    &hellip;{b}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex items-center gap-2">
            <Button size="sm" loading={saving} disabled={!changed || cleanWhat(what).length < 2} onClick={() => void save()}>
              Save
            </Button>
            {cue && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setWhat("");
                  setMode("suggest");
                  setNote("");
                  void onRemove(slideId);
                }}
              >
                Remove
              </Button>
            )}
            {note && <span className="text-xs text-muted">{note}</span>}
          </div>
        </div>
      )}
    </section>
  );
}
