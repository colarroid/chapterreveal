"use client";

import { ArrowRight, Cake, DoorOpen, Hand, HandCoins, HandHeart, Megaphone, Pencil, PencilLine, Plus, SquarePen, Trash2, type LucideIcon } from "lucide-react";
import { useMemo } from "react";
import { Button } from "@/components/ui";
import type { DisplaySettings } from "@/lib/display/theme";
import type { LookKey } from "@/lib/slides/canvas";
import { buildSlide, saidOf, type Said } from "@/lib/slides/looks";
import { MOMENT_NAMES, MOMENTS, type Moment } from "@/lib/slides/moments";
import { CardMenu } from "./card-menu";
import { LookPicker } from "./look-picker";
import { canvasOf, type SavedSlide } from "./saved-slides";
import { Cover } from "./slide-parts";

// Every service: the parts each service has, at the top of the Slides page.
// Filled in once, each is one click from the screen every Sunday, and
// offered by itself when it's heard starting (slide-offers.tsx).

const ICONS: Record<Moment, LucideIcon> = { welcome: DoorOpen, first_timers: Hand, offering: HandCoins, announcements: Megaphone, birthdays: Cake, prayer: HandHeart, closing: ArrowRight, other: SquarePen };

/** Announcements and birthdays older than this are likely last week's. */
const STALE_MS = 6 * 86_400_000;

/** Where to start from: the usual words, with the church's name. */
export function startingWords(moment: Moment, church: string): Said {
  switch (moment) {
    case "welcome":
      return { kind: "say", title: "Welcome home", line: church };
    case "first_timers":
      return { kind: "say", title: "First time here?", line: "Raise your hand. We'd love to meet you." };
    case "offering":
      return { kind: "give", title: "Offering", line: church, accounts: [] };
    case "announcements":
      return { kind: "event", title: "Midweek service", day: "Wednesday", time: "6:00 pm", line: "Come with a friend" };
    case "birthdays":
      return { kind: "names", title: "Happy birthday", names: [] };
    case "prayer":
      return { kind: "say", title: "Let us pray", line: "“Men ought always to pray, and not to faint.” Luke 18:1" };
    case "closing":
      return { kind: "say", title: "Go in peace", line: "See you next service." };
    case "other":
      return { kind: "say", title: "", line: "" };
  }
}
/** What an empty tile shows, faintly. */
const example = (m: Moment, church: string): Said => {
  const s = startingWords(m, church);
  if (s.kind === "give") return { ...s, accounts: [{ label: "Your bank", number: "0123456789" }] };
  return s.kind === "names" ? { ...s, names: ["Names go here"] } : s;
};
/** Ready as they are: nothing of the church's own to add. */
export const READY_MADE: Moment[] = ["welcome", "first_timers", "prayer", "closing"];

export const momentOf = (s: SavedSlide): Moment => canvasOf(s).made?.moment ?? "other";

/** What's in a filled one: "2 accounts", "4 slides", or that it's from an earlier week. */
function noteOf(m: Moment, slides: SavedSlide[], now: number): { text: string; old?: boolean } {
  if (m === "announcements" || m === "birthdays") {
    const latest = Math.max(...slides.map((s) => new Date(s.updated_at ?? 0).getTime() || 0));
    if (latest && now - latest > STALE_MS) {
      const weeks = Math.max(1, Math.round((now - latest) / (7 * 86_400_000)));
      return { text: weeks === 1 ? "From last week" : `From ${weeks} weeks ago`, old: true };
    }
  }
  if (slides.length > 1) return { text: `${slides.length} slides` };
  const said = saidOf(canvasOf(slides[0]));
  if (said?.kind === "give") return { text: `${said.accounts.length} account${said.accounts.length === 1 ? "" : "s"}` };
  if (said?.kind === "names") return { text: `${said.names.length} name${said.names.length === 1 ? "" : "s"}` };
  return { text: "Ready" };
}

export function EveryService({
  slides,
  church,
  look,
  busy,
  theme,
  now,
  onLook,
  onFill,
  onShow,
  onEditor,
  onRemove,
  onWrite,
  onStart,
}: {
  slides: SavedSlide[];
  church: string;
  look: LookKey;
  /** Something is saving: nothing else is started. */
  busy: boolean;
  theme: DisplaySettings["slides"];
  now: number;
  onLook: (look: LookKey) => void;
  /** Opens the words of a part: one that's filled in, or a new one. */
  onFill: (moment: Moment, slide: SavedSlide | null) => void;
  onShow: (slide: SavedSlide) => void;
  onEditor: (slide: SavedSlide) => void;
  onRemove: (slides: SavedSlide[], name: string) => void;
  /** The week's announcements, written or pasted. */
  onWrite: () => void;
  /** Fills in the ones that need nothing of the church's own. */
  onStart: () => void;
}) {
  const parts = useMemo(() => {
    const by = new Map<Moment, SavedSlide[]>();
    for (const s of slides) by.set(momentOf(s), [...(by.get(momentOf(s)) ?? []), s]);
    return [
      ...MOMENTS.filter((m) => m !== "other").map((m) => ({ key: m as string, moment: m, name: MOMENT_NAMES[m], slides: by.get(m) ?? [] })),
      // The church's own: each is a part of its own, by its name.
      ...(by.get("other") ?? []).map((s) => ({ key: s.id, moment: "other" as Moment, name: s.title || "Untitled", slides: [s] })),
    ];
  }, [slides]);
  const samples = useMemo(() => Object.fromEntries(MOMENTS.map((m) => [m, { id: m, kind: "canvas", title: "", body: "", image_url: null, position: 0, deck_id: null, canvas: buildSlide(example(m, church), look) } as SavedSlide])) as Record<Moment, SavedSlide>, [church, look]);
  return (
    <section aria-labelledby="every-service" data-tour="slides-every">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 id="every-service" className="text-lg font-bold tracking-tight">
            Every service
          </h2>
          <p className="mt-0.5 text-sm text-muted">Fill these in once. They&rsquo;re ready every Sunday, one click from the screen.</p>
        </div>
        <LookPicker value={look} onPick={onLook} disabled={busy} />
      </div>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,264px),1fr))] gap-x-4 gap-y-3">
        {parts.map(({ key, moment, name, slides: inIt }) => {
          const Icon = ICONS[moment];
          const first = inIt[0];
          const note = first ? noteOf(moment, inIt, now) : null;
          const open = () => {
            if (!first) return moment === "announcements" ? onWrite() : onFill(moment, null);
            // Several, or one designed by hand: the editor has them all.
            if (inIt.length > 1 || !canvasOf(first).made) return onEditor(first);
            onFill(moment, first);
          };
          return (
            <li key={key} className="group min-w-0">
              <button type="button" onClick={open} aria-label={first ? `Change ${name}` : `Fill in ${name}`} className={`corners-plain relative block aspect-video w-full overflow-hidden rounded-lg ring-1 ring-line transition hover:ring-ink/30 ${first ? "bg-black" : "bg-bg"}`}>
                <span className={`absolute inset-0 transition ${first ? "" : "opacity-35 group-hover:opacity-50"}`}>
                  <Cover slide={first ?? samples[moment]} theme={theme} />
                </span>
                {!first && (
                  <span className="absolute inset-0 grid place-items-center">
                    <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-ink px-3 text-[13px] font-semibold text-bg shadow-card">
                      <Plus size={14} /> {moment === "announcements" ? "Write them" : "Fill in"}
                    </span>
                  </span>
                )}
              </button>
              <div className="flex h-10 items-center gap-2 pl-0.5">
                <Icon size={15} aria-hidden className={first ? "shrink-0 text-accent" : "shrink-0 text-faint"} />
                <span className="min-w-0 flex-1 truncate text-sm">
                  <b>{name}</b>
                  {note && <span className={`ml-2 text-xs ${note.old ? "font-semibold text-warning" : "text-muted"}`}>{note.text}</span>}
                </span>
                {first && (
                  <>
                    <button type="button" disabled={busy} onClick={() => onShow(first)} title={`Put ${name} on the screen now`} className="touch-hit h-7 shrink-0 rounded-md px-2 console-action text-accent transition hover:bg-accent-fill/15 disabled:opacity-50">
                      Show
                    </button>
                    <CardMenu
                      label={`${name}: more`}
                      items={[
                        ...(moment === "announcements" ? [{ label: "Write this week's", icon: <PencilLine size={15} />, onClick: onWrite }] : []),
                        ...(inIt.length === 1 && canvasOf(first).made ? [{ label: "Change the words", icon: <Pencil size={15} />, onClick: () => onFill(moment, first) }] : []),
                        { label: "Open in the editor", icon: <SquarePen size={15} />, onClick: () => onEditor(first) },
                        ...(moment !== "other" && moment !== "announcements" ? [{ label: "Add another", icon: <Plus size={15} />, onClick: () => onFill(moment, null) }] : []),
                        { label: "Delete", icon: <Trash2 size={15} />, onClick: () => onRemove(inIt, name), danger: true },
                      ]}
                    />
                  </>
                )}
              </div>
            </li>
          );
        })}
        <li className="min-w-0">
          <button type="button" onClick={() => onFill("other", null)} className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong text-sm font-semibold text-muted transition hover:border-ink/40 hover:text-ink">
            <Plus size={18} /> Add your own
          </button>
        </li>
      </ul>
      {!slides.length && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg bg-surface-2 px-4 py-3">
          <p className="min-w-0 flex-1 basis-60 text-sm">Start with Welcome, First timers, Prayer and Closing as they are. Change the words whenever you like.</p>
          <Button size="sm" loading={busy} onClick={onStart}>
            Use these four
          </Button>
        </div>
      )}
    </section>
  );
}
