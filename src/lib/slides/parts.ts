// Which of the church's own slides is for which part of the service, so the
// right one can be offered when that part is heard starting (moments.ts).
// Set by hand ("Use this slide for…"), or found by its name, or by the name
// of the presentation it's in: "Tithes & Offering", "FIRST TIMERS copy".
// A name has to be about nothing else: "The prayer of faith" is a sermon.

import { HEARD_MOMENTS, isHeardMoment, type HeardMoment } from "./moments";

/** Words that say nothing of what a slide is for. */
const FILLER = new Set(
  "a an the our your my this that these to of for and or in on at with by is are it you we us new old copy slide slides page final edited version ppt pptx pdf jpg png presentation powerpoint canva church service services sunday sundays wednesday friday saturday midweek week weekly weeks month monthly today main general all time moment january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec".split(" "),
);

/** The words that make a name about a part, and others that can stand beside them. */
const WORDS: Record<HeardMoment, { core: RegExp; beside?: RegExp }> = {
  offering: { core: /^(?:offerings?|tithes?|tithing|giving|give|seeds?|firstfruits?)$/, beside: /^(?:benevolence|welfare|building|project|mission|missions|thanksgiving|worship|special|love|online|ways?|how|account|accounts|bank|details|number|numbers|envelope|pledge|pledges|partnership|sacrifice|fund|god|lord|honou?r|cheerfully|here)$/ },
  announcements: { core: /^(?:announcements?|notices?|bulletin)$/, beside: /^(?:board|upcoming|events?|news|programmes?|programs?|activities)$/ },
  birthdays: { core: /^(?:birthdays?|celebrants?|celebrations?|anniversary|anniversaries)$/, beside: /^(?:happy|wedding|celebrating|congratulations|s)$/ },
  first_timers: { core: /^(?:firsttimers?|newcomers?|visitors?|guests?)$/, beside: /^(?:welcome|here|hello|dear|glad|came)$/ },
  prayer: { core: /^(?:prayers?|pray|intercessions?)$/, beside: /^(?:points?|requests?|let|session|opening|hour|topics?|lets)$/ },
  closing: { core: /^(?:closing|benediction|dismissal|goodbye)$/, beside: /^(?:prayers?|grace|blessing|remarks?|share)$/ },
  welcome: { core: /^welcome$/, beside: /^(?:home|address|everyone|family|back|warm|word)$/ },
};
/** Asked in this order: "Welcome first timers" is for first timers, "Closing prayer" for the closing. */
const ORDER: HeardMoment[] = ["first_timers", "birthdays", "offering", "announcements", "closing", "prayer", "welcome"];
/** Whole names that say it another way. */
const SAYINGS: [RegExp, HeardMoment][] = [
  [/^(?:go in peace|see you (?:next|on|again)\b.*|have a (?:blessed|great|glorious|wonderful) week|(?:share )?the grace|thank you for (?:coming|worshipp?ing with us))$/, "closing"],
  [/^(?:is this your )?first time (?:here|with us|worshipp?ing with us)$/, "first_timers"],
  [/^happy birthday\b.{0,40}$/, "birthdays"],
  // "Welcome to Hope Chapel", but not "Welcome Holy Spirit" (a song).
  [/^(?:you are )?welcome to\b.{1,40}$/, "welcome"],
];

/** The part of the service a name is about, or null. */
export function partNamed(name: string): HeardMoment | null {
  const flat = name
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  const said = SAYINGS.find(([r]) => r.test(flat));
  if (said) return said[1];
  const words = flat
    .replace(/\b(?:first|1st) (?:time|timers?|timer s)\b/g, "firsttimers")
    .replace(/\bfirst fruits?\b/g, "firstfruits")
    .replace(/\bnew comers?\b/g, "newcomers")
    .split(" ")
    .filter((w) => w && !FILLER.has(w) && !/^\d+(?:st|nd|rd|th)?$/.test(w));
  if (!words.length || words.length > 6) return null;
  return ORDER.find((p) => words.some((w) => WORDS[p].core.test(w)) && words.every((w) => WORDS[p].core.test(w) || WORDS[p].beside?.test(w))) ?? null;
}

/** What a slide is found by. `words`: its biggest words, for one never named. */
export interface PartSlide {
  id: string;
  deck_id: string | null;
  title: string;
  position: number;
  moment?: string | null;
  updated_at?: string;
}
/** A presentation put away: not this week's. */
const PUT_AWAY = /\b(?:old|archived?|backup|unused|last (?:week|month|year))\b/i;

/**
 * Each part's slides, in order: the ones set by hand; else the ones named
 * for it, or those of a presentation named for it, from the presentation
 * changed last. Announcements are looked for by presentation first: a slide
 * called "Announcements" is often only the cover of last month's.
 */
export function slidesByPart<S extends PartSlide>(decks: readonly { id: string; name: string }[], slides: readonly S[], wordsOf: (s: S) => string = () => ""): Map<HeardMoment, S[]> {
  const inOrder = (list: S[]) => [...list].sort((a, b) => a.position - b.position);
  const free = slides.filter((s) => s.moment !== "none" && !isHeardMoment(s.moment));
  const byDeck = new Map<string | null, S[]>();
  for (const s of free) byDeck.set(s.deck_id, [...(byDeck.get(s.deck_id) ?? []), s]);
  const named = new Map(free.map((s) => [s.id, partNamed(s.title) ?? partNamed(wordsOf(s))]));
  const edited = (list: S[]) => Math.max(0, ...list.map((s) => Date.parse(s.updated_at ?? "") || 0));
  // The presentation changed last first, those put away last.
  const groups = [...byDeck].map(([id, list]) => ({ list, name: decks.find((d) => d.id === id)?.name ?? "", at: edited(list) })).sort((a, b) => Number(PUT_AWAY.test(a.name)) - Number(PUT_AWAY.test(b.name)) || b.at - a.at);
  const out = new Map<HeardMoment, S[]>();
  for (const part of HEARD_MOMENTS) {
    const set = slides.filter((s) => s.moment === part);
    if (set.length) {
      out.set(part, inOrder(set));
      continue;
    }
    // A presentation named for it: all of it, named or not, but the slides that say they're for another part.
    // Not one put away: what else is in it is anyone's guess.
    const whole = (g: (typeof groups)[number]) => (!PUT_AWAY.test(g.name) && partNamed(g.name) === part ? g.list.filter((s) => !named.get(s.id) || named.get(s.id) === part) : []);
    const byName = () => groups.map(whole).find((l) => l.length);
    const bySlide = () => {
      const g = groups.find((x) => x.list.some((s) => named.get(s.id) === part));
      if (!g) return undefined;
      const all = whole(g);
      return all.length ? all : g.list.filter((s) => named.get(s.id) === part);
    };
    const found = part === "announcements" ? (byName() ?? bySlide()) : (bySlide() ?? byName());
    if (found) out.set(part, inOrder(found));
  }
  return out;
}

/** What the Every service templates say where the church's own words go (migration 0131). */
export const EXAMPLE_WORDS = { account: "0123456789", names: "Names go here", event: "Where it holds" };
/** Whether a designed slide still has them: not one to put in front of a church. */
export function hasExampleWords(canvas: unknown): boolean {
  const said = Object.values(EXAMPLE_WORDS);
  return layersOf(canvas).some((l) => typeof l.text === "string" && said.includes(l.text.trim()));
}

const layersOf = (canvas: unknown): Record<string, unknown>[] => {
  const layers = canvas && typeof canvas === "object" ? (canvas as { layers?: unknown }).layers : null;
  return Array.isArray(layers) ? layers.filter((l): l is Record<string, unknown> => !!l && typeof l === "object") : [];
};

/** A designed slide's biggest words, its own or an imported presentation's. */
export function wordsOnPage(canvas: unknown): string {
  let best = { size: 0, text: "" };
  for (const l of layersOf(canvas)) {
    if (l.hidden === true) continue;
    let size = 0;
    let text = "";
    if (typeof l.text === "string") {
      size = Number(l.size) || 0;
      text = l.text;
    } else if (l.words === true && typeof l.html === "string" && l.html.length < 20_000) {
      const sizes = [...l.html.matchAll(/font-size:\s*([\d.]+)p[xt]/g)].map((m) => Number(m[1]));
      size = Math.max(0, ...sizes) * (Number(l.w) / Number(l.nw) || 1);
      text = l.html.replace(/<[^>]*>/g, " ").replace(/&(?:amp|#38);/g, "&").replace(/&[a-z#0-9]+;/gi, " ");
    }
    if (size > best.size && text.trim()) best = { size, text };
  }
  return best.text.replace(/\s+/g, " ").trim().slice(0, 200);
}
