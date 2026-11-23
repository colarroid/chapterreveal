import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { askKimi } from "@/lib/summary/sermon";
import { readCueAnswer } from "@/lib/slides/cues";

// Which of the church's slides is about to go up, from what's being said
// (lib/slides/cues.ts). For now only a guess, kept to be graded against what
// the operator then does (migration 0097): nothing goes on the screen and the
// operator sees nothing, until the guesses are right 98% of the time.
//
// The slides it chooses among are the ones the church has put up in earlier
// services (slide_moments), each described by its name, its words and what
// was said just before it went up then: it learns from the church's own
// Sundays. Used by api/slides/cue.

const SYSTEM = `You help a church's media team during a live service. Speech recognition is transcribing what is said in the service, and it mishears words.
"slides" lists slides the team has put up in earlier services: each has an id, its name, the words on it, and "said_before": what was being said just before the team put it up then. "heard" is what is being said now, in the last minute; its end is now.

Decide whether the team is about to put one of these slides up now, because the moment it's for is starting:
- Understand the meaning, not the exact words. If a "Giving" slide went up after "let's honour God with our substance", then "it's time to bring our seed", "ushers, please come forward" or "as you give this morning" mean the same moment is starting. People say things many ways, in English mixed with other languages and church phrases.
- A moment only mentioned in passing is not that moment starting: a sermon illustration about giving, a story about the widow's offering, a Bible verse being read, or "we'll take the offering later".
- Choose a slide only when what's being said now is that part of the service beginning or being called for. When unsure, choose none.
- "sure": true only when it's clearly that moment starting now.

Answer in JSON only: {"moment": "<slide id>", "sure": true, "why": "a few words"} or {"moment": null, "sure": false, "why": "a few words"}.`;

/** How long the AI has: past this the moment has moved on. */
const CUE_TIMEOUT_MS = 8000;
/** The slides it chooses among: the church's most used in services lately. */
const MOST_SLIDES = 20;
const LOOK_BACK_DAYS = 90;
/** Of what was said before a slide went up, the end (the moment itself). */
const SAID_TAIL = 240;
/** A slide guessed again within this long of its last guess is the same guess. */
const GUESS_AGAIN_MS = 10 * 60_000;

interface Candidate {
  id: string;
  name: string;
  words: string;
  said_before: string[];
}

/** The words on a slide: its title and text, or a designed page's text boxes. */
function wordsOn(slide: { title: string; body: string; kind: string; canvas: unknown }): string {
  if (slide.kind === "canvas") {
    const layers = (slide.canvas as { layers?: { type?: string; text?: unknown }[] } | null)?.layers ?? [];
    return layers
      .filter((l) => l.type === "text" && typeof l.text === "string")
      .map((l) => l.text as string)
      .join(" / ")
      .slice(0, 300);
  }
  return slide.kind === "text" ? slide.body.slice(0, 300) : "";
}

/** The church's slides put up in earlier services (not this one), most used first. */
async function candidates(supabase: SupabaseClient, churchId: string, serviceId: string, onAir: string | null): Promise<Candidate[]> {
  const since = new Date(Date.now() - LOOK_BACK_DAYS * 86_400_000).toISOString();
  const { data: moments } = await supabase
    .from("slide_moments")
    .select("slide_id, said, service_id")
    .eq("church_id", churchId)
    .neq("service_id", serviceId)
    .gte("shown_at", since)
    .order("shown_at", { ascending: false })
    .limit(500);
  const bySlide = new Map<string, string[]>();
  for (const m of moments ?? []) {
    if (m.slide_id === onAir) continue;
    const said = bySlide.get(m.slide_id) ?? [];
    if (m.said) said.push((m.said as string).slice(-SAID_TAIL));
    bySlide.set(m.slide_id, said);
  }
  const top = [...bySlide.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, MOST_SLIDES);
  if (!top.length) return [];
  const { data: slides } = await supabase.from("slides").select("id, title, body, kind, canvas").in("id", top.map(([id]) => id));
  return (slides ?? []).map((s) => ({ id: s.id as string, name: (s.title as string) || "Untitled", words: wordsOn(s as never), said_before: (bySlide.get(s.id as string) ?? []).slice(0, 2) }));
}

/**
 * Asks, and keeps the guess (if it made one). `slides` is how many it chose
 * among: none, and the console stops asking for a while.
 */
export async function guessSlide(
  supabase: SupabaseClient,
  input: { churchId: string; serviceId: string; heard: string; onAir: string | null },
): Promise<{ ok: true; slides: number; guessed: boolean } | { ok: false; why: string }> {
  const list = await candidates(supabase, input.churchId, input.serviceId, input.onAir);
  if (!list.length || !input.heard.trim()) return { ok: true, slides: list.length, guessed: false };
  const answer = await askKimi(SYSTEM, JSON.stringify({ slides: list, heard: input.heard }), { timeoutMs: CUE_TIMEOUT_MS, think: false });
  if (!answer.ok) return answer;
  const { cue, sure, why } = readCueAnswer(answer.json, list.map((c) => c.id));
  if (!cue) return { ok: true, slides: list.length, guessed: false };
  const slide = list.find((c) => c.id === cue)!;
  // The same guess again while the moment goes on: kept once.
  const { data: again } = await supabase
    .from("slide_cue_guesses")
    .select("id")
    .eq("service_id", input.serviceId)
    .eq("slide_id", cue)
    .gte("guessed_at", new Date(Date.now() - GUESS_AGAIN_MS).toISOString())
    .limit(1);
  if (again?.length) return { ok: true, slides: list.length, guessed: false };
  await supabase.from("slide_cue_guesses").insert({
    church_id: input.churchId,
    service_id: input.serviceId,
    slide_id: cue,
    heard: input.heard.slice(-4000),
    sure,
    why: why.slice(0, 300),
    what: `${slide.name}${slide.words ? `: ${slide.words}` : ""}`.slice(0, 300),
    model: process.env.KIMI_SUMMARY_MODEL ?? "kimi-k2.6",
  });
  return { ok: true, slides: list.length, guessed: true };
}
