import "server-only";
import { askKimi } from "@/lib/summary/sermon";
import { readCueAnswer } from "@/lib/slides/cues";

// Whether one of the church's moments is starting now (lib/slides/cues.ts):
// the AI reads the last words heard in the service and the church's cues,
// and understands the meaning, not the exact words. Used by api/slides/cue.

const SYSTEM = `You help a church's media team during a live service. Speech recognition is transcribing what is said in the service, and it mishears words.
The team has slides they put up at certain moments of the service. "moments" lists them: each has an id, what the moment is (in the church's own words) and the slide's name. "heard" is what was said in the last minute; its end is now.

Decide whether the service is moving into one of these moments right now, so its slide should go up now:
- Understand the meaning, not the exact words. For a moment like "the offering": "let's honour God with our substance", "it's time to bring our seed", "ushers, please come forward", "as you give this morning" all mean it's starting. People say things many ways, in English mixed with other languages and church phrases.
- A moment that is only mentioned in passing is not that moment starting: a sermon illustration about giving, a story about the widow's offering, a Bible verse being read, or the preacher saying "we'll take the offering later".
- Choose a moment only when what's being said now is that part of the service beginning or being called for. When unsure, choose none.
- "sure": true only when it's clearly that moment starting now: the slide then goes up by itself, so be strict.

Answer in JSON only: {"moment": "<id>", "sure": true, "why": "a few words"} or {"moment": null, "sure": false, "why": "a few words"}.`;

/** How long the AI has: past this the moment has moved on. */
const CUE_TIMEOUT_MS = 8000;

export interface CueChoice {
  id: string;
  what: string;
  slide: string;
}

export async function pickCue(heard: string, moments: CueChoice[]): Promise<{ ok: true; cue: string | null; sure: boolean; why: string } | { ok: false; why: string }> {
  if (!heard.trim() || !moments.length) return { ok: true, cue: null, sure: false, why: "nothing to match" };
  const user = JSON.stringify({ moments: moments.map((m) => ({ id: m.id, what: m.what, slide: m.slide })), heard });
  const answer = await askKimi(SYSTEM, user, { timeoutMs: CUE_TIMEOUT_MS, think: false });
  if (!answer.ok) return answer;
  return { ok: true, ...readCueAnswer(answer.json, moments.map((m) => m.id)) };
}
