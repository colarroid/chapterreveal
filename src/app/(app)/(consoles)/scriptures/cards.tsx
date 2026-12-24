"use client";

// The Scriptures console's cards: heard suggestions, not-found notes, the empty state, the take-down badge.

import { BookOpen, ChevronDown, CircleOff, MessageCircleQuestion, Pin, Timer, X } from "lucide-react";
import { memo } from "react";
import { ListeningOrb } from "@/components/listening-orb";
import { Button, Chip, IconButton, PixelLoader, SignalBars } from "@/components/ui";
import { versesFor, type Translation } from "@/lib/scripture/bible";
import { formatRef } from "@/lib/scripture/parser";
import { Tooltip } from "@/components/motion";
import { type Answer, type NotFound, type Suggestion } from "./use-live-service";

// ---------------------------------------------------------------------------

/** What was heard but folded away, unsure: a button that looks like one, so nobody misses that something is there. */
export function UnsureFold({ count, what, open, onToggle }: { count: number; what: "point" | "verse"; open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="mx-3 my-1.5 inline-flex items-center gap-2 self-start rounded-md bg-ink/5 px-2.5 py-1.5 text-left text-xs font-semibold text-ink transition hover:bg-ink/10"
    >
      {open ? `Hide the unsure ${what}s` : `See ${count} more possible ${what}${count === 1 ? "" : "s"}`}
      <ChevronDown size={13} aria-hidden className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
    </button>
  );
}

/**
 * On the preview's top-right corner (never the projector): when the verse
 * comes off the screen on its own, with a thin bar along the bottom running
 * down. Clicking it (or K) keeps the verse up until the next one.
 */
export function TakeDownBadge({ kept, reading, left, total, onToggle }: { kept: boolean; reading: boolean; left: number | null; total: number; onToggle: () => void }) {
  const time = left === null ? "" : left < 60 ? `${left}s` : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  const label = kept ? "Kept up" : reading ? "Reading" : time ? `Clears in ${time}` : "";
  if (!label) return null;
  const Icon = kept ? Pin : reading ? BookOpen : Timer;
  return (
    <>
      <Tooltip label={kept ? "Let it clear on its own again (K)" : "Keep this verse up until the next one (K)"} side="bottom">
        <button
          type="button"
          onClick={onToggle}
          aria-pressed={kept}
          className={`absolute top-2 right-2 inline-flex h-6 items-center gap-1 rounded-full px-2 text-[10px] font-bold tabular-nums transition active:scale-[0.96] ${
            kept ? "bg-white text-black" : "bg-black/55 text-white/90 ring-1 ring-white/15 backdrop-blur-sm hover:bg-black/75"
          }`}
        >
          <Icon size={11} className={kept ? "fill-current" : ""} />
          {label}
        </button>
      </Tooltip>
      {!kept && left !== null && (
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] bg-white/10">
          <span
            className="block h-full bg-white/60 transition-[width] duration-1000 ease-linear"
            style={{ width: `${reading ? 100 : Math.max(0, ((left - 1) / total) * 100)}%` }}
          />
        </span>
      )}
    </>
  );
}

export function PanelTitle({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <div className="flex h-12 shrink-0 items-center justify-between gap-3 px-4">
      <h2 className="console-title truncate whitespace-nowrap">{title}</h2>
      {right}
    </div>
  );
}

export function confidence(c: number): { level: 1 | 2 | 3; label: string } {
  if (c >= 0.85) return { level: 3, label: "Clear" };
  if (c >= 0.6) return { level: 2, label: "Likely" };
  return { level: 1, label: "Check" };
}

// After beautifului.dev's recommendation card: the suggestion, a confidence
// meter, and the actions. Memoised, with stable handlers from the console,
// so a new partial transcript re-renders only the cards that changed.
export const SuggestionCard = memo(
  function SuggestionCard({
    bible,
    s,
    hearing,
    hotkey,
    onAir,
    onShow,
    onDismiss,
    quoteBible,
  }: {
    bible: Translation | null;
    s: Suggestion;
    /** A translation a quote was recognised in (Suggestion.translation). */
    quoteBible?: (id: string) => Translation | null;
    hearing?: boolean;
    hotkey?: number;
    onAir?: boolean;
    onShow: (s: Suggestion) => void;
    onDismiss?: (key: string) => void;
  }) {
    const refx = s.ref;
    // Quoted in another translation's wording: previewed in it.
    const quotedIn = s.translation ? (quoteBible?.(s.translation) ?? null) : null;
    const from = quotedIn ?? bible;
    const preview = from ? versesFor(from, refx.verseStart ? refx : { ...refx, verseStart: 1 }) : [];
    const text = preview.map((v) => v.text).join(" ");
    const conf = confidence(s.confidence);
    // Still being heard, it can change under the pointer ("Acts four" becoming
    // "Acts two"): it can be clicked once the line is finished.
    const show = () => {
      if (!hearing) onShow(s);
    };
    return (
      <article
        className={`rounded-lg p-4 transition ${
          onAir ? "bg-surface-2 shadow-[inset_0_0_0_1px_var(--accent-fill)]" : hearing ? "bg-surface-2/60" : "bg-surface-2 hover:bg-surface-3"
        }`}
      >
        <div className="flex items-start gap-3">
          <button onClick={show} disabled={hearing} className="min-w-0 flex-1 text-left disabled:cursor-default">
            <h3 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-lg leading-tight font-bold">
              {formatRef(refx)}
              {onAir && <Chip tone="ok">On screen</Chip>}
            </h3>
            {text && <p className="mt-1 line-clamp-2 font-serif text-[15px] leading-snug text-muted">{text}</p>}
            {refx.verseStart === undefined && <p className="mt-1 text-xs text-faint">Whole chapter. Opens at verse 1.</p>}
          </button>
          {onDismiss && (
            <IconButton label="Dismiss" onClick={() => onDismiss(s.key)} className="-mt-1 -mr-1 h-8 w-8">
              <X size={16} />
            </IconButton>
          )}
        </div>
        <div className="mt-3 flex items-center gap-2">
          {hearing ? (
            <PixelLoader label="Hearing" />
          ) : (
            <>
              {s.look === "yes" ? <SignalBars level={3} label="Confirmed" /> : <SignalBars level={conf.level} label={conf.label} />}
              {s.kind === "followup" && <Chip>Follow-up</Chip>}
              {s.kind === "quote" && <Chip>From its words</Chip>}
              {s.kind === "paraphrase" && <Chip>{s.story ?? "In their own words"}</Chip>}
              {s.translation && quotedIn && <Chip>{quotedIn.short ?? quotedIn.id.toUpperCase()}</Chip>}
            </>
          )}
          {/* Already on the screen: nothing to show (its passage is up; the arrows move through it). */}
          {!hearing && !onAir && (
            <Button size="sm" onClick={show} className="ml-auto">
              Show {hotkey && <span className="rounded-full bg-black/15 px-1.5 text-[10px]">{hotkey}</span>}
            </Button>
          )}
        </div>
      </article>
    );
  },
  // A live card's object is rebuilt on every partial; compare what it shows.
  (a, b) =>
    a.s.key === b.s.key &&
    a.s.confidence === b.s.confidence &&
    a.s.kind === b.s.kind &&
    a.s.translation === b.s.translation &&
    a.s.story === b.s.story &&
    a.s.look === b.s.look &&
    a.hearing === b.hearing &&
    a.hotkey === b.hotkey &&
    a.onAir === b.onAir &&
    a.bible === b.bible &&
    a.onShow === b.onShow &&
    a.onDismiss === b.onDismiss,
);

// Heard, but not in the Bible: says why nothing showed, so the operator
// knows the preacher misspoke rather than the app missing it.
export function NotFoundCard({ n, onDismiss }: { n: NotFound; onDismiss: (key: string) => void }) {
  return (
    <article className="flex items-start gap-3 rounded-lg bg-warning/10 px-4 py-3">
      <CircleOff size={17} className="mt-0.5 shrink-0 text-warning" />
      <div className="min-w-0 flex-1">
        <h3 className="font-bold leading-tight">{n.label}</h3>
        <p className="mt-0.5 text-sm text-muted">Not in the Bible. {n.note}</p>
      </div>
      <IconButton label="Dismiss" onClick={() => onDismiss(n.key)} className="-mt-1 -mr-1 h-8 w-8">
        <X size={16} />
      </IconButton>
    </article>
  );
}

/**
 * A question the preacher put to the church, and the Bible's answer. On this
 * console only: the verse goes up when the operator presses Show verse.
 */
export function AnswerCard({ bible, a, onShow, onDismiss }: { bible: Translation | null; a: Answer; onShow: (a: Answer) => void; onDismiss: (key: string) => void }) {
  const text = bible && a.ref ? versesFor(bible, a.ref).map((v) => v.text).join(" ") : "";
  return (
    <article className="rounded-lg bg-accent-fill/10 p-4">
      <div className="flex items-start gap-3">
        <MessageCircleQuestion size={17} className="mt-0.5 shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm text-muted">{a.asked}</p>
          <h3 className="mt-1 text-lg leading-tight font-bold first-letter:uppercase">{a.answer}</h3>
          {a.ref ? (
            <p className="mt-2 line-clamp-2 font-serif text-[15px] leading-snug text-muted">
              <span className="font-sans text-sm font-bold text-ink">{formatRef(a.ref)}</span> {text}
            </p>
          ) : (
            <p className="mt-2 text-sm text-muted">Not from the Bible. Check it before you pass it on.</p>
          )}
        </div>
        <IconButton label="Dismiss" onClick={() => onDismiss(a.key)} className="-mt-1 -mr-1 h-8 w-8">
          <X size={16} />
        </IconButton>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <span className="text-xs text-faint">Only you see this</span>
        {a.ref && (
          <Button size="sm" onClick={() => onShow(a)} className="ml-auto">
            Show verse
          </Button>
        )}
      </div>
    </article>
  );
}

export function EmptyState({ phase, levelRef }: { phase: string; levelRef: React.RefObject<{ rms: number; peak: number }> }) {
  return (
    // Only the room left under the sermon points, never more: with nothing heard
    // yet there's nothing to scroll to. Too short for the orb, just the words.
    <div className="min-h-0 flex-1 overflow-hidden [container-type:size]">
      {phase === "live" ? (
        <div className="flex h-full flex-col items-center justify-center px-6 text-center">
          {/* Ripples with the sound coming in (components/listening-orb.tsx). */}
          <div className="mb-3 [@container(max-height:12rem)]:hidden">
            <ListeningOrb levelRef={levelRef} />
          </div>
          <p className="max-w-xs text-sm text-muted">Verses appear here as they&apos;re spoken.</p>
        </div>
      ) : null}
    </div>
  );
}
