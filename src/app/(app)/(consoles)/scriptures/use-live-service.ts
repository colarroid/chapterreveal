"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { holdListening, letGoListening } from "@/lib/live/listen-lock";
import { heardLine } from "@/lib/live/heard";
import { askBeforePickingUp, lastSignOfLife } from "@/lib/live/pick-up";
import { CONSOLE_CHANNEL, SCREEN_SENT, type ConsoleMessage } from "@/lib/live/screen";
import { listInputs, startCapture, unlockInputLabels, type AudioInput, type Capture } from "@/lib/live/audio";
import { outbox } from "@/lib/live/outbox";
import { commandsIn, cuesIn, type VoiceCommand } from "@/lib/live/spoken-commands";
import { SAY_LOW_MS, SoundCheck } from "@/lib/live/sound-check";
import { soundsLikeScripture, withoutDeskAsk, wordsAfterCue } from "@/lib/live/paraphrase-cue";
import { Transcriber, type SessionRequest, type TranscriberStatus } from "@/lib/live/transcriber";
import { LocalListener } from "@/lib/live/local-listen";
import { RoughLines } from "@/lib/live/rough-lines";
import { loadTranslation, shapeOf, type Translation } from "@/lib/scripture/bible";
import { contextAfterWords, followupByWords } from "@/lib/scripture/followup-words";
import { contextAfterReading, CORRECT_WITHIN_MS, detectWithCarry, formatRef, refKey, unfinishedTail, type Detection, type Missing, type ParseContext, type VerseRef } from "@/lib/scripture/parser";
import { recogniseQuote, VerseTextIndex, withLineBefore, type QuotePlaces } from "@/lib/scripture/verse-text";
import { verseIndexFor } from "@/lib/scripture/index-store";
import { inPlannedTranslation, withPlan, type Planned } from "@/lib/scripture/plan";
import { matchVerse, PARAPHRASE_CANDIDATES, paraphraseCards, startVerseMatch } from "@/lib/scripture/verse-match";
import type { WordOverlap } from "@/lib/scripture/word-overlap";
import { wordOverlapFor } from "@/lib/workers/away";
import { storyIn } from "@/lib/scripture/stories";
import { backedBy } from "@/lib/live/answer-check";
import { HOLD_MS, QuestionWatch, type Heard } from "@/lib/live/question-watch";
import { bookLookedIn, chapterAsked, clearOne, findInPassage, PASSAGE_FIND_MS, PASSAGE_FIND_WORDS } from "@/lib/scripture/chapter-find";
import { chaptersNamed, shakyAfter, shakyFollowup, thatTextAgain, unsureFollowup, type ChaptersNamed, type ShakyChapter } from "@/lib/scripture/unsure-followup";
import type { TranslationInfo } from "@/lib/scripture/translations";
import { FREE_SERVICE_HOURS, serviceTimeUp, type ServiceTime } from "@/lib/plans";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useLeaveWarning } from "@/lib/use-leave-warning";
import { LiveValue } from "@/lib/live/live-value";
import { AUTO_PARAPHRASE_CONFIDENCE, LATE_MS } from "@/lib/live/auto-show";
import { watchStalls } from "@/lib/live/stalls";
import { CHATTER_ANSWER_MS, ChatterWatch } from "@/lib/live/chatter";
import { QuietAsk } from "@/lib/live/quiet-ask";
import { consoleInfo, type ConsoleInfo } from "@/lib/live/console-info";
import { setErrorService } from "@/lib/ops/error-report";
import { lookKept, sameVerse } from "./console-parts";
import { CHECK_EVERY_MS, FIRST_CHECK_MS, LOOK_BACK_MS, NotServiceVerdict } from "@/lib/live/still-going";

/** A verse's words in the Bible loaded, for telling which chapter a "verse N" means by them. */
const verseIn = (b: Translation) => (book: number, chapter: number, verse: number) => b.books[book]?.[chapter - 1]?.[verse - 1];

export interface Segment {
  seq: number;
  text: string;
  detections: Detection[];
}

export interface Suggestion {
  key: string;
  ref: VerseRef;
  confidence: number;
  kind: Detection["kind"];
  /** Recognised in this translation's wording (its id), not the one on screen's: shown in it. */
  translation?: string;
  /** The story it was asked for by ("The prodigal son", lib/scripture/stories.ts). */
  story?: string;
  /** Shown as the answer to a question: the answer, lit up in the verse (Slide.mark). */
  mark?: string;
  /** The AI's second look at a Likely one: its yes ("Confirmed") or its no (folded away). */
  look?: "yes" | "no";
  /** When it was last heard. */
  at: number;
  /** Where it was spoken, for marking the saved transcript. */
  seq?: number;
  start?: number;
  end?: number;
}

/** A reference heard that isn't in the Bible: why nothing showed. */
export interface NotFound {
  key: string;
  /** "2 Peter 4:7" */
  label: string;
  /** "2 Peter has 3 chapters." */
  note: string;
}

/** A question of fact the preacher asked or stopped over, with its answer: for the operator, never the screen by itself. */
export interface Answer {
  key: string;
  asked: string;
  answer: string;
  /** Where the Bible says it. None: from outside the Bible. */
  ref: VerseRef | null;
  /** What to light up in the verse, when that isn't the answer as written. */
  mark?: string;
  at: number;
}

export type Phase = "idle" | "starting" | "live" | "ending";

/** The consoles that listen. */
export type ListeningConsole = "/scriptures" | "/songs";

const MAX_SUGGESTIONS = 40;
const MAX_NOT_FOUND = 3;
const MAX_ANSWERS = 2;
/** An answer is taken away once the preacher is this far past the question. */
const ANSWER_FOR_MS = 3 * 60_000;
/** A story named again within this long doesn't bring its card back. */
const STORY_AGAIN_MS = 10 * 60_000;
const MAX_SEGMENTS_SHOWN = 60;
const SILENT_RMS = 0.003;
/**
 * Louder than this (RMS) is music or a voice, not a room's hum. Singing often
 * comes out as no words, so silence alone ended services mid-song: Harvesting
 * Faith's (2026-12-06) three times, during the choir and two ministrations,
 * each pressed Start again minutes later; 66 such restarts at 9 churches in
 * the month before.
 */
const LOUD_RMS = 0.015;
/** Sound but no words for this long, and it's asked all the same whether the service is going on (music left playing after it). */
const WORDLESS_END_MINUTES = 45;
const WARN_AFTER_MS = 10_000;
/**
 * Starting again within this long of the last service ending (same day)
 * carries it on. Short, as churches hold several services a day: a longer
 * stop is a service of its own, and its sermon summary works out whether it's
 * the same sermon going on (lib/summary/sermon-check).
 */
const RESUME_WITHIN_MS = 20 * 60_000;
/** A gap in listening shorter than this isn't worth a line in History. */
const GAP_MIN_MS = 5000;
/** A connection still down after this long is recorded so far, and again after each as long. */
const GAP_CHUNK_MS = 5 * 60_000;
const DEVICE_KEY = "scripture.inputDevice";

// The service this browser is running, so Start after a refresh or a crash
// (which never ends the service: no code runs) carries the same one on
// instead of opening another and leaving the first "live" for ever. A
// second computer at the church has its own, so it still gets its own.
const RUNNING_KEY = "reedark.runningService";
/** A service left running longer ago than this is never picked back up. */
const RUNNING_FOR_MS = 12 * 60 * 60_000;
/** An open service that has heard nothing for this long was left open by a console that closed. */
const LEFT_OPEN_MS = 30 * 60_000;
/** The listening console says it still is this often (services.listening_at, migration 0109)… */
const LISTENING_BEAT_MS = 30_000;
/** …so one that hasn't for this long has closed or lost the internet. */
const LISTENING_STALE_MS = 2 * 60_000;
/**
 * This computer, as services.listening_on names it (migration 0078): kept in
 * the browser, so a reload is still "this computer" and picks its own service
 * up without asking, while another laptop is told the service is running
 * here before it takes over (ServiceElsewhere).
 */
const COMPUTER_KEY = "reedark.computer";
function thisComputer(): string {
  const fresh = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2));
  try {
    const kept = localStorage.getItem(COMPUTER_KEY);
    if (kept) return kept;
    const id = fresh();
    localStorage.setItem(COMPUTER_KEY, id);
    return id;
  } catch {
    return fresh();
  }
}

/** A service running on another computer, found when Start was pressed here. */
export interface RunningElsewhere {
  serviceId: string;
  startedAt: number;
}

/** A service this computer left open, and when it last had words heard or a verse shown (lib/live/pick-up.ts). */
export interface LeftOpen {
  serviceId: string;
  startedAt: number;
  lastSign: number;
}

const runningKey = (churchId: string) => `${RUNNING_KEY}:${churchId}`;
const runningConsoleKey = (churchId: string) => `${RUNNING_KEY}.console:${churchId}`;
function rememberRunning(churchId: string, id: string | null, console?: ListeningConsole) {
  try {
    if (id) localStorage.setItem(runningKey(churchId), id);
    else localStorage.removeItem(runningKey(churchId));
    if (id && console) localStorage.setItem(runningConsoleKey(churchId), console);
    else localStorage.removeItem(runningConsoleKey(churchId));
  } catch {}
}
/** The console that was listening, so a reload can open it and pick the service back up. */
export function runningConsole(churchId: string): ListeningConsole | null {
  try {
    if (!runningHere(churchId)) return null;
    const c = localStorage.getItem(runningConsoleKey(churchId));
    return c === "/scriptures" || c === "/songs" ? c : null;
  } catch {
    return null;
  }
}
function runningHere(churchId: string): string | null {
  try {
    return localStorage.getItem(runningKey(churchId));
  } catch {
    return null;
  }
}

// One console listens at a time. Scriptures and Song Lyrics stay mounted side
// by side (../workspace.tsx), and listening stays with the one that started
// it while you move between tabs (detection carries on while lyrics are
// prepared). Pressing Start in the other one takes it over: the first stops
// its microphone and transcriber and leaves the service open here, and the
// second carries it on: same service, same transcript, no gap in History.
interface Handoff {
  serviceId: string;
  startedAt: number;
  seq: number;
  audioSeconds: number;
  timer: ReturnType<typeof setTimeout>;
}
let handoff: Handoff | null = null;
/** The console listening now, so Start elsewhere can take over from it. */
let listening: { suspend: () => void } | null = null;

/** Whether a console in this tab is listening to a service now (the update notice waits for it to end). */
export const isListening = () => listening !== null;

// Both consoles hear one service. The one Start was pressed in listens (its
// microphone, its transcriber, its record of the service), and every word it
// hears is passed to the other consoles in this tab, which follow along:
// each makes its own cards and suggestions from the same words, and only the
// one on the screen puts anything up by itself (lib/live/screen.ts,
// screenHeldByOther). One Start, one End, one transcript, one History entry.
interface Lead {
  serviceId: string;
  startedAt: number;
  levelRef: { current: { rms: number; peak: number } };
  deviceId: string;
  end: (reason: "operator" | "silence" | "chatter") => Promise<void>;
  setDevice: (id: string) => void;
  updateSession: () => void;
}
interface Follower {
  join: (lead: Lead) => void;
  heard: (text: string, final: boolean, lagMs: number, seq: number, offline?: boolean) => void;
  device: (id: string) => void;
  leave: () => void;
  /** Its hints for the transcriber, added to the listening console's. */
  session: () => SessionRequest | undefined;
}
const followers = new Set<Follower>();
let lead: { by: Follower; lead: Lead } | null = null;
/** Told when a service starts or stops being heard here: the End button that follows you (useRunningService). */
const leadWatchers = new Set<() => void>();
const leadChanged = () => leadWatchers.forEach((f) => f());
function stopLeading(by: Follower) {
  if (lead?.by !== by) return;
  lead = null;
  leadChanged();
  for (const f of followers) if (f !== by) f.leave();
}

/**
 * The service being heard in this tab, from any console (the sidebar's End
 * service, on Scriptures, Song Lyrics and Slides alike): null when none, else
 * a way to end it, as the listening console's End does.
 */
export function useRunningService(): Lead["end"] | null {
  return useSyncExternalStore(
    (f) => {
      leadWatchers.add(f);
      return () => leadWatchers.delete(f);
    },
    () => lead?.lead.end ?? null,
    () => null,
  );
}

/**
 * Asks for the sermon summary of a service that has ended. The server waits
 * a moment for the end to be saved, skips what isn't a sermon, and never
 * writes two for one service.
 */
function draftSummary(serviceId: string) {
  void fetch("/api/sermons/draft", {
    method: "POST",
    keepalive: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ service_id: serviceId }),
  }).catch(() => {});
}

function closeHandoff(reason: "silence" | "abandoned") {
  if (!handoff) return;
  clearTimeout(handoff.timer);
  outbox(supabaseBrowser()).updateService(handoff.serviceId, {
    ended_at: new Date().toISOString(),
    end_reason: reason,
    audio_seconds: Math.round(handoff.audioSeconds),
  });
  draftSummary(handoff.serviceId);
  handoff = null;
}

/**
 * Called with every detection as soon as it is heard, partial or final.
 * `lagMs` is how long after being spoken the words reached the browser.
 */
export type HeardHandler = (detections: Detection[], text: string, final: boolean, lagMs: number) => void;

/** Spoken operator commands: "next verse", "Next.", "go back one", "Twenty six." (lib/live/spoken-commands.ts). */
export type { VoiceCommand };

interface Options {
  churchId: string;
  userId: string;
  bible: Translation | null;
  silenceEndMinutes: number;
  onHeard?: HeardHandler;
  /** Called once per spoken command: "next verse" as soon as it's heard, "Next." or "Twenty six." once the sentence is finished. */
  onCommand?: (cmd: VoiceCommand) => void;
  /** Every transcript update, references or not: worship mode follows the singing with it. */
  onText?: (text: string, final: boolean, lagMs: number) => void;
  /** Hints for the transcriber, read when listening starts. */
  session?: () => SessionRequest;
  /** The verse on screen now, so a reading aloud is followed from it. */
  currentVerse?: () => { book: number; chapter: number; verse: number } | null;
  /**
   * Other translations a verse may be quoted in, most likely first (the KJV,
   * then this person's starred ones and the church's own): their wording is
   * listened for too, and a verse quoted in one shows in it.
   */
  quoteIn?: TranslationInfo[];
  /** Chapters on screen in the last few minutes, latest first: a reading can go back to one. */
  recentPassages?: () => { book: number; chapter: number }[];
  /** The service is in prayer now (lib/live/prayer.ts): no cards from a line's likeness to a verse alone. */
  praying?: () => boolean;
  /** The day's scriptures (lib/scripture/plan.ts): a Likely reference to them, or their words read, is clear. */
  planned?: () => VerseRef[];
  /** …and the translation chosen for each: a reference to one shows in it. */
  plannedTranslations?: () => Planned[];
  /** Which console this is, so a reload picks the service back up in the one that had it. */
  name: ListeningConsole;
  /** Whether it could start now: Scriptures waits for its Bible. */
  ready: boolean;
}

/** Translations whose wording is listened for at once, the one on screen included: each costs a few megabytes. */
const QUOTE_TRANSLATIONS = 5;
/** Translations whose words check a paraphrase's verse: the church's own and the next (the KJV first). */
const WORD_TRANSLATIONS = 2;
/** At most one verse put in the preacher's own words asked about this often. */
const PARAPHRASE_EVERY_MS = 6000;
/** After "The Bible says", the verse's words are waited for over this many lines, and this long. */
const CUE_LINES = 3;
const CUE_WAIT_MS = 15_000;
/** A verse found in the preacher's words in this browser (lib/scripture/verse-match): a "Likely" card, below what goes up by itself. */
const LOCAL_PARAPHRASE_CONFIDENCE = 0.6;

/** How long a verse named wrongly waits for the words that say which was meant. */
const MISSPOKE_MS = 60_000;

/** The same references, as far as the console's cards go. */
function sameDetections(a: Detection[], b: Detection[]): boolean {
  return a.length === b.length && a.every((d, i) => refKey(d.ref) === refKey(b[i].ref) && d.kind === b[i].kind && d.confidence === b[i].confidence && d.translation === b[i].translation);
}

/** With the connection down and nothing heard on this computer, quiet this long before it's asked whether the service is going on. */
const DOWN_SILENCE_MINUTES = 60;

export function useLiveService({ churchId, userId, bible, silenceEndMinutes, onHeard, onCommand, onText, session, currentVerse, recentPassages, praying, planned, plannedTranslations, quoteIn, name, ready }: Options) {
  // This computer, as services.listening_on names the one listening (migration 0078).
  const [listenerId] = useState(thisComputer);
  // Start found the service running on another computer: asked before taking it over.
  const [elsewhere, setElsewhere] = useState<RunningElsewhere | null>(null);
  /** This computer's own service, still open after a refresh but gone quiet: asked about before listening again. */
  const [leftOpen, setLeftOpen] = useState<LeftOpen | null>(null);
  /** The one just said to be over: Start opens a new service, however recent it was. */
  const saidOver = useRef<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [status, setStatus] = useState<TranscriberStatus>("closed");
  const [error, setError] = useState("");
  const [serviceId, setServiceId] = useState<string | null>(null);
  // Errors while a service runs are kept with it (lib/ops/error-report.ts).
  useEffect(() => setErrorService(serviceId), [serviceId]);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [segments, setSegments] = useState<Segment[]>([]);
  // The words being heard now change several times a second: kept out of
  // React state (lib/live/live-value.ts), so only the transcript redraws.
  // The references in them are state, set only when they change.
  const [partialText] = useState(() => new LiveValue(""));
  const [partialDetections, setPartialDetections] = useState<Detection[]>([]);
  const setPartial = useCallback(
    (p: { text: string; detections: Detection[] }) => {
      partialText.set(p.text);
      setPartialDetections((was) => (sameDetections(was, p.detections) ? was : p.detections));
    },
    [partialText],
  );
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [notFound, setNotFound] = useState<NotFound[]>([]);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [silent, setSilent] = useState(false);
  const [clipping, setClipping] = useState(false);
  const [poorSound, setPoorSound] = useState(false);
  /** Music for minutes with hardly a word (lib/live/music-words.ts): the singers' mics probably aren't in the feed. */
  const [offline, setOffline] = useState(false);
  /** Since when the connection to the transcriber has been down (null: it isn't). */
  const [downSince, setDownSince] = useState<number | null>(null);
  const [inputs, setInputs] = useState<AudioInput[]>([]);
  const [deviceId, setDeviceIdState] = useState<string>("");
  /** Following the service another console here is listening to (see Lead). */
  const [following, setFollowing] = useState<Lead | null>(null);
  const followingRef = useRef<Lead | null>(null);

  // Input level, written at ~10 Hz by the audio thread. Kept out of React
  // state on purpose: the meter reads it each animation frame, so the rest
  // of the console does not re-render with every audio chunk.
  const levelRef = useRef({ rms: 0, peak: 0 });
  // Live objects and values read inside callbacks.
  const bibleRef = useRef(bible);
  const ctxRef = useRef<ParseContext>({});
  /** When a reference was last given (heard, or put up by the operator): a bare "eighteen rather" corrects only a fresh one. */
  const refAt = useRef(0);
  /** The chapter in hand, when nobody clearly named it (lib/scripture/unsure-followup.ts). */
  const shaky = useRef<ShakyChapter | null>(null);
  /** Where follow-ups ("verse 17") point now: set when a verse goes up. `byWords`: Auto knew it by its words, nobody named it. */
  const setContext = useCallback((ctx: ParseContext, byWords = false) => {
    const was = ctxRef.current;
    if (!byWords) shaky.current = null;
    else if (was.book !== ctx.book || was.chapter !== ctx.chapter) shaky.current = { book: ctx.book!, chapter: ctx.chapter!, from: "words" };
    // The chapters named lately stay (lib/scripture/followup-words.ts).
    ctxRef.current = { ...ctx, recent: ctx.recent ?? ctxRef.current.recent };
    refAt.current = Date.now();
  }, []);
  /** The context for the next words, with whether the last reference is fresh enough to correct. */
  const parseCtx = useCallback((): ParseContext => ({ ...ctxRef.current, fresh: Date.now() - refAt.current < CORRECT_WITHIN_MS }), []);
  const context = useCallback(() => ctxRef.current, []);
  // The end of the last stretch when it stopped mid-reference ("…Psalm
  // ninety"), read again with the next one ("one…") so it comes out whole.
  const carryRef = useRef<string | null>(null);
  // Verses recognised from their words (lib/scripture/verse-text): the
  // translation on screen, and the KJV too, the one most quoted from memory.
  const verseIndexes = useRef<{ index: VerseTextIndex; bible: Translation }[]>([]);
  /** The translations loaded for recognising quotes: the search box looks in them too when the one up has no verse with the words typed. */
  const [quoteBibles, setQuoteBibles] = useState<Translation[]>([]);
  /** The words of the first two translations listened in, for checking a paraphrase's verse (lib/scripture/word-overlap.ts). */
  const wordOverlap = useRef<WordOverlap | null>(null);
  const lastFinal = useRef("");
  const lastQuote = useRef({ key: "", at: 0 });
  /** A verse just named that doesn't exist, for a quote of the one meant (QuotePlaces.misspoke). */
  const misspoke = useRef<{ book: number; chapter: number; verse: number; at: number } | null>(null);
  /** A chapter just named on its own, for a quote from another chapter of the book (QuotePlaces.misnamed). */
  const misnamed = useRef<{ book: number; chapter: number; at: number } | null>(null);
  /** Chapters named in passing, with no verse: more than one, and a "verse N" after them is a card (lib/scripture/unsure-followup.ts). */
  const chaptersHeard = useRef<ChaptersNamed | null>(null);
  const currentVerseRef = useRef(currentVerse);
  const recentPassagesRef = useRef(recentPassages);
  const prayingRef = useRef(praying);
  const plannedRef = useRef(planned);
  const plannedTranslationsRef = useRef(plannedTranslations);
  // Audio seconds from earlier parts of a reopened service.
  const audioBaseRef = useRef(0);
  const seqRef = useRef(0);
  const serviceRef = useRef<string | null>(null);
  /** What this console runs on, for its service (lib/live/console-info.ts). */
  const consoleRef = useRef<ConsoleInfo | null>(null);
  const startRef = useRef(0);
  const transcriber = useRef<Transcriber | null>(null);
  const capture = useRef<Capture | null>(null);
  const lastSpeech = useRef(0);
  /** When the input was last loud (music, a choir): the room isn't quiet, words or none. */
  const lastLoud = useRef(0);
  const loudRun = useRef(0);
  const soundCheck = useRef(new SoundCheck());
  const transcriberUp = useRef(false);
  const segStart = useRef(0);
  const segOpen = useRef(false);
  const quietSince = useRef<number | null>(null);
  const clipSince = useRef<number | null>(null);
  const lastClip = useRef(0);
  const endRef = useRef<(reason: "operator" | "silence" | "chatter", at?: number, note?: string) => Promise<void>>(async () => {});
  // Talk that isn't a service (lib/live/chatter.ts), and when the operator was asked about it.
  const chatter = useRef<ChatterWatch | null>(null);
  const [chatterAsk, setChatterAsk] = useState<number | null>(null);
  const chatterAskRef = useRef<number | null>(null);
  useEffect(() => {
    chatterAskRef.current = chatterAsk;
  }, [chatterAsk]);
  /** The AI's last hourly check, held until service talk is heard again (lib/live/still-going.ts); when it next asks. */
  const aiVerdict = useRef(new NotServiceVerdict());
  const nextAiCheck = useRef(0);
  /** The last moment the transcriber was down: the AI only reads a stretch heard whole. */
  const lastDownAt = useRef(0);
  const keepListening = useCallback(() => {
    chatter.current?.keep(Date.now());
    aiVerdict.current.clear();
    setChatterAsk(null);
  }, []);
  // Gone quiet: when the operator was asked whether the service is still going on (lib/live/quiet-ask.ts).
  const quiet = useRef<QuietAsk | null>(null);
  const [quietAsk, setQuietAsk] = useState<number | null>(null);
  const quietAskRef = useRef<number | null>(null);
  const askQuiet = useCallback((since: number | null) => {
    quietAskRef.current = since;
    setQuietAsk(since);
  }, []);
  const stillOn = useCallback(() => {
    quiet.current?.keep(Date.now());
    askQuiet(null);
  }, [askQuiet]);
  /** Not going on: ended as of the last sound heard. */
  const quietOver = useCallback(() => void endRef.current("operator", Math.max(lastSpeech.current, lastLoud.current)), []);
  // This console, as the other one sees it when taking over listening (see Handoff).
  const suspendFn = useRef<() => void>(() => {});
  const self = useRef({ suspend: () => suspendFn.current() });
  // This console as the one listening sees it, when following (see Lead).
  const followerImpl = useRef<Follower | null>(null);
  const me = useRef<Follower>({
    join: (l) => followerImpl.current?.join(l),
    heard: (text, final, lagMs, seq, offline) => followerImpl.current?.heard(text, final, lagMs, seq, offline),
    device: (id) => followerImpl.current?.device(id),
    leave: () => followerImpl.current?.leave(),
    session: () => followerImpl.current?.session(),
  });
  const phaseRef = useRef<Phase>("idle");
  /** How smoothly this page ran while listening here (lib/live/stalls.ts). */
  const stallsRef = useRef<ReturnType<typeof watchStalls> | null>(null);
  const setDeviceRef = useRef<(id: string) => void>(() => {});
  const updateSessionRef = useRef<() => void>(() => {});
  /** The transcriber's hints: this console's, then those of the consoles following it. */
  const sessionNow = (): SessionRequest => {
    const own = sessionRef.current?.() ?? {};
    const more = [...followers].filter((f) => f !== me.current).flatMap((f) => f.session()?.keyterms ?? []);
    return more.length ? { ...own, keyterms: [...new Set([...(own.keyterms ?? []), ...more])] } : own;
  };

  const onHeardRef = useRef(onHeard);
  const onCommandRef = useRef(onCommand);
  const onTextRef = useRef(onText);
  const sessionRef = useRef(session);
  useEffect(() => {
    bibleRef.current = bible;
    currentVerseRef.current = currentVerse;
    recentPassagesRef.current = recentPassages;
    prayingRef.current = praying;
    plannedRef.current = planned;
    plannedTranslationsRef.current = plannedTranslations;
    onHeardRef.current = onHeard;
    onCommandRef.current = onCommand;
    onTextRef.current = onText;
    sessionRef.current = session;
  }, [bible, onHeard, onCommand, onText, session, currentVerse, recentPassages, praying, planned, plannedTranslations]);

  // Index the translation's words for recognising verses from what's said,
  // then the other translations a verse is likely quoted in (the KJV first),
  // one at a time in the background (about a second each); recognition
  // starts with the first.
  const quoteInKey = (quoteIn ?? []).map((t) => `${t.id}@${t.url}`).join(",");
  useEffect(() => {
    if (!bible) return;
    let live = true;
    const build = async () => {
      // Kept from an earlier visit where it can be (lib/scripture/index-store.ts): built, it takes seconds.
      const own = await verseIndexFor(bible);
      if (!live) return;
      verseIndexes.current = [{ index: own, bible }];
      setQuoteBibles([bible]);
      const others = (quoteIn ?? []).filter((t, i, all) => t.id !== bible.id && all.findIndex((x) => x.id === t.id) === i).slice(0, QUOTE_TRANSLATIONS - 1);
      for (const info of others) {
        const other = await loadTranslation(info).catch(() => null);
        if (!live) return;
        if (!other) continue;
        const index = await verseIndexFor(other);
        if (!live) return;
        verseIndexes.current = [...verseIndexes.current, { index, bible: other }];
        setQuoteBibles(verseIndexes.current.map((x) => x.bible));
      }
      // Two translations, as measured: more would match more lines that aren't scripture.
      const words = await wordOverlapFor(verseIndexes.current.slice(0, WORD_TRANSLATIONS).map((x) => x.bible));
      if (!live) return;
      wordOverlap.current = words;
    };
    void build();
    return () => {
      live = false;
    };
    // The list by what's in it, not by the array passed each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bible, quoteInKey]);
  /** A translation a verse was recognised in, loaded for listening: for showing the verse in it. */
  const quoteBible = useCallback((id: string) => verseIndexes.current.find((x) => x.bible.id === id)?.bible ?? null, []);

  /**
   * A verse recognised from its words, when the text named no reference:
   * a reading aloud (followed from the verse on screen, the chapter last
   * named, or a chapter that was up in the last few minutes) goes up by
   * itself; a quotation from anywhere else is suggested. The decision is
   * quoteConfidence() in lib/scripture/verse-text.
   *
   * Run on partial transcripts too, so the screen follows a reading
   * within a second of the words rather than at the end of the line (the
   * operator was typing verse numbers faster than the console moved).
   * Only a finished line marks the verse as found, so the finished line
   * still carries its detection to the log and the cards.
   */
  const quoteDetection = useCallback((text: string, final: boolean): Detection | null => {
    if (!verseIndexes.current.length) return null;
    const ctx = ctxRef.current;
    const places: QuotePlaces = {
      current: currentVerseRef.current?.() ?? null,
      named: ctx.book !== undefined && ctx.chapter !== undefined ? { book: ctx.book, chapter: ctx.chapter } : null,
      recent: recentPassagesRef.current?.() ?? [],
      misspoke: misspoke.current && Date.now() - misspoke.current.at < MISSPOKE_MS ? misspoke.current : null,
      misnamed: misnamed.current && Date.now() - misnamed.current.at < MISSPOKE_MS ? misnamed.current : null,
      planned: plannedRef.current?.() ?? [],
    };
    const heard = withLineBefore(lastFinal.current, text);
    const found = recogniseQuote(verseIndexes.current.map((x) => ({ index: x.index, id: x.bible.id })), heard, places, text);
    if (!found) return null;
    const { hit, confidence } = found;
    const other = found.translation !== verseIndexes.current[0]?.bible.id ? found.translation : undefined;
    const key = `${hit.book}:${hit.chapter}:${hit.verse}`;
    const now = Date.now();
    if (lastQuote.current.key === key && now - lastQuote.current.at < 30_000) return null;
    if (final) lastQuote.current = { key, at: now };
    return {
      ref: { book: hit.book, chapter: hit.chapter, verseStart: hit.verse },
      start: 0,
      end: text.length,
      confidence,
      kind: "quote",
      ...(other && { translation: other }),
    };
  }, []);

  /**
   * A verse put in the preacher's own words: a finished line that sounds
   * like scripture ("the Bible says…", lib/live/paraphrase-cue.ts) but
   * matched no verse's wording is looked up here first (lib/scripture/
   * verse-match: instant, and with no internet too), a card for the
   * operator; then, online, asked about (api/sermons/paraphrase). That
   * answer is a card a second or two later, and with Auto on goes up by
   * itself (not over a verse being read).
   */
  const paraphraseAt = useRef(0);
  /** A book or chapter named without its verse lately, and what's been said since (lib/scripture/chapter-find.ts). */
  // asked: the chapter was asked for, so it went up at verse 1 (Auto on), and the verse described moves it on, once (moved).
  const passageAsk = useRef<{ book: number; chapter?: number; at: number; said: string[]; asked?: boolean; moved?: boolean } | null>(null);
  const cueLine = useRef<{ text: string; lines: number; at: number } | null>(null);
  const askParaphrase = useCallback((said: string, seq: number) => {
    // A word to the media desk isn't the verse ("The Bible says and media give it to me").
    const text = withoutDeskAsk(said);
    // The cue said at the end of a line ("The Bible says"): the words come in the next one,
    // or the next few when they come in short ("He says, I am close." "To the brokenhearted.").
    const cueHere = soundsLikeScripture(text);
    const held = cueLine.current && Date.now() - cueLine.current.at < CUE_WAIT_MS ? cueLine.current : null;
    cueLine.current = null;
    if (cueHere && wordsAfterCue(text) < 6) {
      cueLine.current = { text, lines: 1, at: Date.now() };
      return;
    }
    const waiting = held?.text ?? null;
    if (held && !cueHere && wordsAfterCue(`${held.text} ${text}`) < 6 && held.lines < CUE_LINES) {
      cueLine.current = { text: `${held.text} ${text}`, lines: held.lines + 1, at: Date.now() };
      return;
    }
    const cue = cueHere || !!waiting;
    // No words saying it's scripture: only a line very near a verse, and never in prayer
    // (prayer and worship sound like the psalms: "Mighty God, we give you praise").
    if (!cue && (prayingRef.current?.() || text.split(/\s+/).length < 6)) return;
    const heard = waiting ? `${waiting} ${text}` : text;
    // The passages in view rank first: the verse up, the chapter named, those shown lately.
    const ctx = ctxRef.current;
    const up = currentVerseRef.current?.() ?? null;
    const inView = [...(up ? [up] : []), ...(ctx.book !== undefined && ctx.chapter !== undefined ? [{ book: ctx.book, chapter: ctx.chapter }] : []), ...(recentPassagesRef.current?.() ?? [])];
    void matchVerse(heard, PARAPHRASE_CANDIDATES).then((hits) => {
      const b = bibleRef.current;
      if (!b) return;
      // The verses that sound like it, checked word for word once the words are indexed.
      const words = wordOverlap.current;
      const dets = paraphraseCards(hits, cue, inView, words ? (h) => words.cover(heard, h) : undefined)
        .filter((h) => b.books[h.book]?.[h.chapter - 1]?.[h.verse - 1])
        .map((h) => inPlannedTranslation({ ref: { book: h.book, chapter: h.chapter, verseStart: h.verse }, start: 0, end: heard.length, confidence: LOCAL_PARAPHRASE_CONFIDENCE, kind: "paraphrase" }, plannedTranslationsRef.current?.() ?? []));
      if (dets.length) addSuggestionsRef.current(dets, seq);
    });
    // The AI only for lines that say they're scripture.
    if (!cue) return;
    const now = Date.now();
    if (now - paraphraseAt.current < PARAPHRASE_EVERY_MS || !navigator.onLine) return;
    paraphraseAt.current = now;
    void fetch("/api/sermons/paraphrase", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ heard }) })
      .then((r) => (r.ok ? (r.json() as Promise<{ ref?: VerseRef | null }>) : null))
      .then((res) => {
        const ref = res?.ref;
        const b = bibleRef.current;
        // A verse this Bible has (a book outside it, or a verse it numbers differently, is left).
        if (!ref || !b || ref.verseStart === undefined || !b.books[ref.book]?.[ref.chapter - 1]?.[ref.verseStart - 1]) return;
        // A day's passage put in the preacher's words: in the translation chosen for it.
        const d = inPlannedTranslation({ ref, start: 0, end: heard.length, confidence: 0.7, kind: "paraphrase" }, plannedTranslationsRef.current?.() ?? []);
        addSuggestionsRef.current([d], seq);
        // With Auto on it goes up by itself as well (lib/live/auto-show.ts).
        onHeardRef.current?.([d], heard, true, 0);
      })
      .catch(() => {});
  }, []);

  // ---- Questions and stories ------------------------------------------------
  // For the operator only: neither ever reaches onHeard, so Auto never shows them.

  const questions = useRef(new QuestionWatch());
  const questionWait = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** When each answer was last given: one the operator has closed doesn't come back on the preacher's next line. */
  const answersGiven = useRef(new Map<string, number>());
  const storiesNamed = useRef(new Map<string, number>());
  const addAnswer = useCallback((a: Omit<Answer, "key" | "at">) => {
    const key = `${a.ref ? refKey(a.ref) : ""}|${a.answer.toLowerCase()}`;
    const now = Date.now();
    if (now - (answersGiven.current.get(key) ?? -Infinity) < ANSWER_FOR_MS) return;
    answersGiven.current.set(key, now);
    setAnswers((prev) => [{ ...a, key, at: now }, ...prev.filter((x) => x.key !== key)].slice(0, MAX_ANSWERS));
  }, []);
  const dismissAnswer = useCallback((key: string) => setAnswers((p) => p.filter((a) => a.key !== key)), []);

  /** A fact the preacher asks for or isn't sure of: from the facts here at once, else, online, from the AI. */
  const answerFor = useCallback((text: string) => {
    const now = Date.now();
    setAnswers((p) => (p.some((a) => now - a.at > ANSWER_FOR_MS) ? p.filter((a) => now - a.at <= ANSWER_FOR_MS) : p));
    clearTimeout(questionWait.current);
    const act = (h: Heard | null) => {
      if (h?.do === "show") return addAnswer({ asked: h.asked, answer: h.answer, ref: h.ref, mark: h.mark });
      if (h?.do === "wait") {
        questionWait.current = setTimeout(() => act(questions.current.due(Date.now())), HOLD_MS);
        return;
      }
      if (!h || !navigator.onLine) return;
      void fetch("/api/sermons/question", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ heard: h.heard, before: h.before }) })
        .then((r) => (r.ok ? (r.json() as Promise<{ found?: { asked: string; answer: string; ref: VerseRef | null } | null }>) : null))
        .then((res) => {
          const found = res?.found;
          if (found && (!found.ref || backedBy(found.answer, found.ref, verseIndexes.current.map((x) => x.bible)))) addAnswer(found);
        })
        .catch(() => {});
    };
    act(questions.current.hear(text, now, prayingRef.current?.()));
  }, [addAnswer]);

  /** "The story of the prodigal son": where it is, as a card; not one being read already. */
  const storyCard = useCallback((text: string, ctx: ParseContext, seq: number) => {
    const hit = storyIn(text);
    if (!hit || prayingRef.current?.()) return;
    const now = Date.now();
    const same = (p: { book?: number; chapter?: number } | null | undefined) => p?.book === hit.ref.book && p.chapter === hit.ref.chapter;
    if (now - (storiesNamed.current.get(hit.name) ?? 0) < STORY_AGAIN_MS || same(ctx) || same(currentVerseRef.current?.()) || recentPassagesRef.current?.().some(same)) return;
    storiesNamed.current.set(hit.name, now);
    addSuggestionsRef.current([inPlannedTranslation({ ref: hit.ref, start: 0, end: text.length, confidence: LOCAL_PARAPHRASE_CONFIDENCE, kind: "paraphrase", story: hit.name }, plannedTranslationsRef.current?.() ?? [])], seq);
  }, []);

  // Voice commands are acted on from the live (partial) text, the moment
  // they're heard. The partial grows and gets revised, so count how many
  // commands this stretch of speech has had and only act on new ones.
  const commandsFired = useRef(0);
  const fireCommands = (text: string) => {
    const cmds = commandsIn(text);
    for (let i = commandsFired.current; i < cmds.length; i++) onCommandRef.current?.(cmds[i]);
    commandsFired.current = Math.max(commandsFired.current, cmds.length);
  };

  // ---- Input devices -------------------------------------------------------

  const refreshInputs = useCallback(async () => {
    try {
      const list = await listInputs();
      setInputs(list);
      const saved = localStorage.getItem(DEVICE_KEY) ?? "";
      setDeviceIdState((cur) => {
        if (cur && list.some((d) => d.deviceId === cur)) return cur;
        if (saved && list.some((d) => d.deviceId === saved)) return saved;
        return list[0]?.deviceId ?? "";
      });
    } catch {
      setInputs([]);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the devices now, then on each change
    void refreshInputs();
    navigator.mediaDevices?.addEventListener("devicechange", refreshInputs);
    return () => navigator.mediaDevices?.removeEventListener("devicechange", refreshInputs);
  }, [refreshInputs]);

  // ---- Mic test ------------------------------------------------------------
  // Opens the chosen input for the level meter only (no transcription), so
  // the operator can check the desk feed before the service.
  const testCapture = useRef<Capture | null>(null);
  const [testing, setTesting] = useState(false);
  const stopTest = useCallback(() => {
    testCapture.current?.stop();
    testCapture.current = null;
    levelRef.current = { rms: 0, peak: 0 };
    setTesting(false);
  }, []);
  const toggleTest = useCallback(async () => {
    if (testCapture.current) {
      stopTest();
      return;
    }
    setError("");
    try {
      testCapture.current = await startCapture(deviceId || undefined, {
        onChunk: () => {},
        onLevel: (rms, peak) => {
          levelRef.current = { rms, peak };
        },
      });
      setTesting(true);
      // Permission is granted now, so the real device names can show.
      void refreshInputs();
    } catch {
      setError("Microphone blocked. Allow it from the address bar, then try again.");
    }
  }, [deviceId, refreshInputs, stopTest]);

  // The input's level, while listening: what the silent and clipping warnings and the sound check go by.
  const hearLevel = useCallback((rms: number, peak: number) => {
    levelRef.current = { rms, peak };
    soundCheck.current.level(rms);
    const now = Date.now();
    // Loud for a second or more (25 readings of 40 ms): music or a voice, not a door or a dropped mic.
    loudRun.current = rms >= LOUD_RMS ? loudRun.current + 1 : 0;
    if (loudRun.current >= 25) lastLoud.current = now;
    if (rms < SILENT_RMS) quietSince.current ??= now;
    else quietSince.current = null;
    setSilent(quietSince.current !== null && now - quietSince.current > WARN_AFTER_MS);
    if (peak >= 0.98) {
      clipSince.current ??= now;
      lastClip.current = now;
    } else if (now - lastClip.current > 1500) {
      clipSince.current = null;
    }
    setClipping(clipSince.current !== null && now - clipSince.current > WARN_AFTER_MS);
  }, []);

  const rememberInput = (id: string) => {
    setDeviceIdState(id);
    try {
      localStorage.setItem(DEVICE_KEY, id);
    } catch {}
  };

  // Another input during a service, with no need to end it. The new one opens
  // first and takes over when it's ready, so the transcription stays connected
  // and the service keeps listening on the old one if the new one won't open.
  const switchInput = async (id: string, before: string) => {
    const t = transcriber.current;
    if (!t) return;
    let taken = false;
    try {
      const next = await startCapture(id || undefined, {
        onChunk: (pcm) => {
          if (taken) t.send(pcm);
        },
        onLevel: hearLevel,
      });
      // The service ended while it was opening.
      if (transcriber.current !== t) {
        next.stop();
        return;
      }
      capture.current?.stop();
      capture.current = next;
      taken = true;
      quietSince.current = null;
      setSilent(false);
      // A fresh count for the new input.
      soundCheck.current.reset(Date.now());
      setPoorSound(false);
    } catch {
      rememberInput(before);
      setError("That input didn't open. Still listening on the previous one.");
    }
  };

  const setDeviceId = (id: string) => {
    // A test runs on one input; switching inputs ends it.
    stopTest();
    // Following: the console listening switches.
    if (followingRef.current) {
      rememberInput(id);
      followingRef.current.setDevice(id);
      return;
    }
    const before = deviceId;
    rememberInput(id);
    if (phase === "live") void switchInput(id, before);
    if (lead?.by === me.current) for (const f of followers) if (f !== me.current) f.device(id);
  };
  useEffect(() => {
    setDeviceRef.current = setDeviceId;
    phaseRef.current = phase;
  });

  const unlock = async () => {
    try {
      await unlockInputLabels();
      await refreshInputs();
    } catch {
      setError("Microphone blocked. Allow it from the address bar, then try again.");
    }
  };

  // ---- Network -------------------------------------------------------------

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  // ---- Suggestions ---------------------------------------------------------

  const addSuggestions = useCallback((dets: Detection[], seq?: number) => {
    if (dets.length === 0) return;
    const now = Date.now();
    setSuggestions((prev) => {
      let next = prev;
      const sameChapter = (a: VerseRef, b: VerseRef) => a.book === b.book && a.chapter === b.chapter;
      for (const d of dets) {
        // A whole chapter beside a verse of it ("Romans chapter eight verse twenty
        // seven. Romans chapter eight…"): only the verse is a card. At City of
        // Christ (2026-11-19) the chapter's card was clicked three times for the
        // verse, and a whole chapter went up.
        if (d.ref.verseStart === undefined && [...dets, ...next].some((x) => x.ref.verseStart !== undefined && sameChapter(x.ref, d.ref))) continue;
        if (d.ref.verseStart !== undefined) next = next.filter((x) => !(x.ref.verseStart === undefined && sameChapter(x.ref, d.ref)));
        const key = refKey(d.ref);
        const look = lookKept(next.find((x) => sameVerse(x.ref, d.ref)), d);
        const s: Suggestion = { key, ref: d.ref, confidence: d.confidence, kind: d.kind, at: now, seq, start: d.start, end: d.end, ...(d.translation && { translation: d.translation }), ...(d.story && { story: d.story }), ...(look && { look }) };
        next = [s, ...next.filter((x) => !sameVerse(x.ref, d.ref))];
      }
      return next.slice(0, MAX_SUGGESTIONS);
    });
  }, []);

  const addSuggestionsRef = useRef(addSuggestions);
  const dismiss = useCallback((key: string) => setSuggestions((p) => p.filter((s) => s.key !== key)), []);
  /** What the AI's second look said of a card (console.tsx secondLook), asked at `confidence`: its no means nothing to a verse named, or heard more surely, since. */
  const looked = useCallback((ref: VerseRef, look: "yes" | "no", confidence: number) => setSuggestions((p) => p.map((s) => (sameVerse(s.ref, ref) ? { ...s, look: lookKept({ look, confidence }, s) } : s))), []);

  // Newest first. One per book and chapter, so "2 Peter 4" said at a pause
  // becomes "2 Peter 4:7" once the verse arrives.
  const addNotFound = useCallback((list: Missing[]) => {
    if (list.length === 0) return;
    setNotFound((prev) => {
      let next = prev;
      for (const m of list) {
        const key = `${m.book}:${m.chapter}`;
        const label = formatRef({ book: m.book, chapter: m.chapter, verseStart: m.verse });
        next = [{ key, label, note: m.note }, ...next.filter((x) => x.key !== key)];
      }
      return next.slice(0, MAX_NOT_FOUND);
    });
  }, []);
  const dismissNotFound = useCallback((key: string) => setNotFound((p) => p.filter((n) => n.key !== key)), []);

  // ---- Saving the record -----------------------------------------------------
  // Transcript lines and the end of the service go through the outbox: stored
  // in this browser first, sent when the connection allows. See outbox.ts.

  const [unsaved, setUnsaved] = useState(0);
  useEffect(() => {
    const ob = outbox(supabaseBrowser());
    ob.onPending = setUnsaved;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- what's waiting now, then on each change
    setUnsaved(ob.pending);
    return () => {
      ob.onPending = undefined;
    };
  }, []);

  // ---- Transcription events ------------------------------------------------

  const onPartial = useCallback((text: string, lagMs: number, offline?: boolean) => {
    const b = bibleRef.current;
    // Read on this computer while the connection's down: the words, shown as they come; no commands, no verses (those come from its finished lines).
    if (offline && text) {
      if (segStart.current === 0 || !segOpen.current) segStart.current = Date.now();
      segOpen.current = true;
      lastSpeech.current = Date.now();
      setPartial({ text, detections: [] });
      return;
    }
    if (!text) {
      // Something was heard here, though its words were dropped as made up (withoutNonsense): the room isn't silent.
      if (offline) lastSpeech.current = Date.now();
      setPartial({ text: "", detections: [] });
      // The transcriber cleared what it had: a finished line follows, or
      // nothing does (it heard noise). Either way the next words start a
      // new line; without this, a line's start was the first noise heard
      // minutes before (History showed "Okay." as five minutes long).
      segOpen.current = false;
      return;
    }
    if (segStart.current === 0 || !segOpen.current) segStart.current = Date.now();
    segOpen.current = true;
    lastSpeech.current = Date.now();
    // Spoken commands from words said a while ago (sent once the connection came back) aren't acted on.
    if (lagMs <= LATE_MS) fireCommands(text);
    onTextRef.current?.(text, false, lagMs);
    const plan = plannedRef.current?.() ?? [];
    const inTranslation = plannedTranslationsRef.current?.() ?? [];
    let dets = b
      ? detectWithCarry(text, shapeOf(b), parseCtx(), carryRef.current).detections.map((d) => followupByWords(thatTextAgain(shakyFollowup(unsureFollowup(inPlannedTranslation(withPlan(d, plan), inTranslation), chaptersHeard.current, Date.now()), shaky.current, text), text, ctxRef.current.recent), text, ctxRef.current.recent, verseIn(b)))
      : [];
    if (b && !dets.length) {
      const quote = quoteDetection(text, false);
      if (quote) dets = [quote];
    }
    // Auto mode acts before React renders anything.
    if (dets.length) onHeardRef.current?.(dets, text, false, lagMs);
    setPartial({ text, detections: dets });
  }, [quoteDetection, setPartial, parseCtx]);

  /** The lines heard on this computer while the connection's down, until they're heard again (lib/live/rough-lines.ts). */
  const rough = useRef<RoughLines | null>(null);
  const onFinal = useCallback(
    (text: string, lagMs: number, heardAs?: number, offline = false) => {
      const b = bibleRef.current;
      // Following: the line's number in the service, from the console listening.
      const seq = heardAs ?? ++seqRef.current;
      const now = Date.now();
      lastSpeech.current = now;
      soundCheck.current.words(text);
      chatter.current?.line(text, now);
      aiVerdict.current.line(text);
      if (lagMs <= LATE_MS) {
        fireCommands(text);
        // The short ones ("Next.", "Twenty six.") only from a finished sentence that is nothing else.
        // (A number that finishes a reference begun in the last line, "Luke chapter" | "Twenty two.", isn't one.)
        const carried = !!carryRef.current && !/\b(?:and|to)\W*$/i.test(carryRef.current);
        for (const cue of cuesIn(text)) if (typeof cue === "string" || !carried) onCommandRef.current?.(cue);
      }
      onTextRef.current?.(text, true, lagMs);
      // The next stretch of speech starts counting from zero.
      commandsFired.current = 0;
      const res = b ? detectWithCarry(text, shapeOf(b), parseCtx(), carryRef.current) : { detections: [], context: ctxRef.current, missing: [] };
      if (res.detections.length) refAt.current = Date.now();
      const plan = plannedRef.current?.() ?? [];
      // A day's passage: clear when referred to, and in the translation chosen for it.
      const inTranslation = plannedTranslationsRef.current?.() ?? [];
      res.detections = res.detections.map((d) => thatTextAgain(shakyFollowup(unsureFollowup(inPlannedTranslation(withPlan(d, plan), inTranslation), chaptersHeard.current, now), shaky.current, text), text, ctxRef.current.recent));
      // "Verse N" whose words are another recent chapter's verse N: that chapter's, and the next "verse N" too.
      if (b) {
        let moved: Detection | undefined;
        res.detections = res.detections.map((d) => {
          const m = followupByWords(d, text, ctxRef.current.recent, verseIn(b));
          if (m !== d) moved = m;
          return m;
        });
        res.context = contextAfterWords(res.context, moved);
      }
      // Heard by this computer while offline: a verse number it may have misheard (Detection.offline).
      if (offline) res.detections = res.detections.map((d) => (d.kind === "explicit" || d.kind === "followup" ? { ...d, offline: true } : d));
      shaky.current = shakyAfter(shaky.current, ctxRef.current, res.detections);
      chaptersHeard.current = chaptersNamed(chaptersHeard.current, res.detections, now);
      // A verse named that doesn't exist: the words quoted next may say which was meant.
      const wrong = res.missing.findLast((m) => m.verse !== undefined);
      if (wrong) misspoke.current = { book: wrong.book, chapter: wrong.chapter, verse: wrong.verse!, at: now };
      // A chapter on its own, or a verse after it: the chapter is a guess until a verse is said.
      const named = res.detections.findLast((d) => d.kind === "explicit");
      if (named) misnamed.current = named.ref.verseStart === undefined ? { book: named.ref.book, chapter: named.ref.chapter, at: now } : null;
      // No reference named: maybe scripture read or quoted from memory.
      if (b && !res.detections.length) {
        const quote = quoteDetection(text, true);
        if (quote) res.detections = [quote];
        // Read word for word: "verse seven" next means this chapter, even if the one named was misheard.
        res.context = contextAfterReading(res.context, quote);
        // Found the verse meant: no need to say the one named doesn't exist.
        if (quote && wrong && quote.ref.book === wrong.book && quote.ref.verseStart === wrong.verse) res.missing = res.missing.filter((m) => m !== wrong);
      }
      // A book or chapter named without its verse ("Philippians two", "I think
      // it's in Philippians"): what's said next may describe the verse meant,
      // found there (lib/scripture/chapter-find.ts). Any book, any chapter.
      const asked = passageAsk.current;
      const fresh = asked && now - asked.at < PASSAGE_FIND_MS;
      const lookedIn = !res.detections.length ? bookLookedIn(text) : null;
      if (named && named.ref.verseStart === undefined) {
        // Asked for ("help me go there, Philippians two"), or the chapter of
        // the book just being looked in: with Auto on it goes up at verse 1
        // while the preacher finds the verse.
        const narrows = fresh && asked.book === named.ref.book && asked.chapter === undefined;
        if (chapterAsked(text) || chapterAsked(lastFinal.current) || narrows) named.asked = true;
        // The same book or chapter again, while describing the verse ("…further down in that same Philippians two"): it keeps what was said.
        if (fresh && asked.book === named.ref.book && (asked.chapter === undefined || asked.chapter === named.ref.chapter)) {
          asked.chapter = named.ref.chapter;
          asked.said.push(text);
          asked.at = now;
        } else passageAsk.current = { book: named.ref.book, chapter: named.ref.chapter, at: now, said: [text], asked: named.asked };
        if (named.asked && passageAsk.current) passageAsk.current.asked = true;
      } else if (lookedIn !== null) {
        if (fresh && asked.book === lookedIn) {
          asked.said.push(text);
          asked.at = now;
        } else passageAsk.current = { book: lookedIn, at: now, said: [text] };
      } else if (asked && res.detections.some((d) => d.ref.verseStart !== undefined && d.ref.book === asked.book && (asked.chapter === undefined || d.ref.chapter === asked.chapter))) passageAsk.current = null;
      else if (fresh) asked.said.push(text);
      else passageAsk.current = null;
      const find = passageAsk.current;
      if (b && find && find.said.join(" ").split(/\s+/).length >= PASSAGE_FIND_WORDS) {
        void findInPassage({ book: find.book, chapter: find.chapter }, [...find.said]).then((hits) => {
          // Found by now, or another passage named meanwhile: nothing to offer.
          if (!hits?.length || passageAsk.current !== find) return;
          // Only verses this Bible has (a book outside it, or numbered differently, is left).
          const dets = hits
            .filter((h) => b.books[h.book]?.[h.chapter - 1]?.[h.verse - 1])
            .map((h) => inPlannedTranslation({ ref: { book: h.book, chapter: h.chapter, verseStart: h.verse }, start: 0, end: text.length, confidence: LOCAL_PARAPHRASE_CONFIDENCE, kind: "paraphrase" }, plannedTranslationsRef.current?.() ?? []));
          if (dets.length) addSuggestionsRef.current(dets, seq);
          // The chapter asked for is up at verse 1, listening for the verse:
          // one clearly described moves it there (a verse number said, or the
          // verse read aloud, does already). Once; after that, cards.
          const one = clearOne(hits);
          if (find.asked && find.chapter !== undefined && !find.moved && one && dets.some((d) => d.ref.verseStart === one.verse)) {
            find.moved = true;
            onHeardRef.current?.([{ ref: { book: one.book, chapter: one.chapter, verseStart: one.verse }, start: 0, end: text.length, confidence: AUTO_PARAPHRASE_CONFIDENCE, kind: "paraphrase", inChapterUp: true }], text, true, 0);
          }
        });
      }
      if (b && lagMs <= LATE_MS) {
        answerFor(text);
        if (!res.detections.length) storyCard(text, res.context, seq);
      }
      // Nothing named or quoted word for word: maybe a verse in the preacher's own words.
      if (b && !res.detections.length) askParaphrase(text, seq);
      else cueLine.current = null;
      ctxRef.current = res.context;
      // Chained, so a reference cut twice ("second" | "Peter chapter four verse" | "seven") keeps its start.
      carryRef.current = unfinishedTail(carryRef.current ? `${carryRef.current} ${text}` : text);
      lastFinal.current = text;
      if (res.detections.length) onHeardRef.current?.(res.detections, text, true, lagMs);
      setSegments((p) => [...p.slice(-MAX_SEGMENTS_SHOWN + 1), { seq, text, detections: res.detections }]);
      // A line heard here may be saved in better words (RoughLines): History doesn't mark the verse's place in it.
      addSuggestions(res.detections, offline ? undefined : seq);
      addNotFound(res.missing);
      const begin = segStart.current || now;
      const service = serviceRef.current;
      if (service) {
        const row = {
          service_id: service,
          church_id: churchId,
          seq,
          start_ms: begin - startRef.current,
          end_ms: now - startRef.current,
          text,
        };
        if (offline && rough.current) rough.current.add(row, now - lagMs);
        else outbox(supabaseBrowser()).add("transcript_segments", row);
      }
      segStart.current = 0;
    },
    [addSuggestions, addNotFound, churchId, quoteDetection, askParaphrase, answerFor, storyCard, parseCtx],
  );

  // ---- Service time ---------------------------------------------------------
  // On Free: 8 hours of listening in all (migration 0050). Read when the
  // console opens and again after each service. Used up, a new service
  // doesn't start listening (the server refuses too); one already running
  // always goes on to its end.
  const [serviceTime, setServiceTime] = useState<ServiceTime | null>(null);
  useEffect(() => {
    if (phase !== "idle") return;
    let live = true;
    void supabaseBrowser()
      .rpc("service_time")
      .then(({ data }) => {
        if (live && data && typeof (data as ServiceTime).used === "number") setServiceTime(data as ServiceTime);
      });
    return () => {
      live = false;
    };
  }, [phase, churchId]);
  // Worship audio an earlier version recorded and hadn't sent yet: recording
  // has stopped, so it's cleared from this browser.
  useEffect(() => {
    try {
      indexedDB.deleteDatabase("reedark.recordings");
    } catch {}
  }, []);
  // Before the service open now: a page reloaded mid-service picks it back up.
  const timeUp = serviceTimeUp(serviceTime, "used_before_open");

  // ---- Gaps in listening ----------------------------------------------------
  // Stretches of a service when nothing was being heard, and why, for History
  // (listening_gaps, migration 0062): the transcription connection dropped,
  // or the service was ended and started again. Saved through the outbox, so
  // a gap from a dropped connection is kept even while it's still offline.
  const downAt = useRef<number | null>(null);
  /** This computer's own speech model, for the gap's record of how fast it kept up. */
  const localEars = useRef<LocalListener | null>(null);
  const logGap = useCallback(
    (serviceId: string | null, from: number, to: number, reason: "connection" | "restarted" | "poor_sound", detail?: string) => {
      if (!serviceId || to - from < GAP_MIN_MS) return;
      outbox(supabaseBrowser()).add("listening_gaps", {
        client_id: crypto.randomUUID(),
        service_id: serviceId,
        church_id: churchId,
        started_at: new Date(from).toISOString(),
        ended_at: new Date(to).toISOString(),
        reason,
        // Why, when it's known (migration 0087; the transcriber's downBecause).
        ...(detail ? { detail: detail.slice(0, 300) } : {}),
      });
    },
    [churchId],
  );
  /** Why the connection is down, as the transcriber last said (for the gap it makes). */
  const downWhy = useRef("");
  /** The gap's reason, and whether this computer heard the service meanwhile (lib/live/local-listen.ts). */
  const gapDetail = useCallback(() => {
    // And how fast this computer's model kept up: whether it could take a bigger one (lib/live/local-listen.ts).
    const speed = localEars.current?.speed();
    return `${downWhy.current}${transcriber.current?.listeningHere ? " (heard on this computer meanwhile)" : ""}${speed ? `; offline model ${speed}` : ""}`;
  }, []);
  const onStatusChange = useCallback(
    (st: TranscriberStatus, detail?: string) => {
      setStatus(st);
      if (st === "reconnecting" && detail) downWhy.current = detail;
      transcriberUp.current = st === "live";
      const now = Date.now();
      if (st === "reconnecting") {
        downAt.current ??= now;
        setDownSince((d) => d ?? now);
      } else if (st === "live" && downAt.current !== null) {
        logGap(serviceRef.current, downAt.current, now, "connection", gapDetail());
        downAt.current = null;
        downWhy.current = "";
        // The silence that ends a service counts from now: nothing could be heard while it was down.
        lastSpeech.current = now;
      }
      if (st !== "reconnecting") setDownSince(null);
    },
    [logGap, gapDetail],
  );

  // A connection that stays down is recorded as it goes, a stretch every few
  // minutes, not only once it's back: at The Habitat Church (2026-11-29) it
  // never came back in two hours (the service was heard on the computer) and
  // nothing said so, or why.
  useEffect(() => {
    if (status !== "reconnecting") return;
    const t = setInterval(() => {
      const from = downAt.current;
      const now = Date.now();
      if (from === null || now - from < GAP_CHUNK_MS) return;
      logGap(serviceRef.current, from, now, "connection", gapDetail());
      downAt.current = now;
    }, 30_000);
    return () => clearInterval(t);
  }, [status, logGap, gapDetail]);

  // ---- Start and end -------------------------------------------------------

  const start = useCallback(async (opts?: { takeOver?: boolean }) => {
    if (phase !== "idle") return;
    setElsewhere(null);
    setLeftOpen(null);
    // Another console here is listening to the service: follow it.
    if (lead && lead.by !== me.current) {
      me.current.join(lead.lead);
      return;
    }
    // Listening in another tab: two consoles would transcribe it twice.
    if (!(await holdListening(churchId))) {
      setError("Running in another tab. Use that tab, or close it and Start here.");
      return;
    }
    if (timeUp) {
      letGoListening();
      setError(`Free plan's ${FREE_SERVICE_HOURS} hours used. Upgrade to Pro; verses and slides by hand still work.`);
      return;
    }
    stopTest();
    setError("");
    setPhase("starting");
    const supabase = supabaseBrowser();

    // Stopping and starting again during the same service (a restart, a
    // switch between Scriptures and Song Lyrics) carries on the same History
    // entry: the church's last service is reopened if it ended moments ago
    // (RESUME_WITHIN_MS), today. Otherwise a new one starts.
    let svc: { id: string; started_at: string } | null = null;
    let resumed = false;
    let resumedSeq = 0;
    let resumedAudio = 0;
    // Listening in the other console: take it over, same service.
    if (listening && listening !== self.current) listening.suspend();
    const taken = handoff;
    if (taken) {
      clearTimeout(taken.timer);
      handoff = null;
      svc = { id: taken.serviceId, started_at: new Date(taken.startedAt).toISOString() };
      resumed = true;
      resumedSeq = taken.seq;
      resumedAudio = taken.audioSeconds;
    }
    // No internet at all: the service starts on this computer (it listens
    // for itself, lib/live/local-listen.ts) and its record goes up when the
    // connection's back, the service created first (lib/live/outbox.ts).
    // The checks below need the database, so they're skipped.
    const offlineStart = !svc && typeof navigator !== "undefined" && navigator.onLine === false;
    if (offlineStart) {
      // Always a new one: carrying on an earlier one would need its line numbers from the database.
      svc = { id: crypto.randomUUID(), started_at: new Date().toISOString() };
      outbox(supabase).createService({ id: svc.id, church_id: churchId, started_by: userId, started_at: svc.started_at });
    }
    // The one this browser was running (a refresh or crash cut it off), else
    // the church's latest.
    const mine = svc ? null : runningHere(churchId);
    const services = () => supabase.from("services").select("id, started_at, ended_at, end_reason, end_note, audio_seconds").eq("church_id", churchId);
    const { data: own } = mine ? await services().eq("id", mine).maybeSingle() : { data: null };
    const { data: last } = svc ? { data: null } : own ? { data: own } : await services().order("started_at", { ascending: false }).limit(1).maybeSingle();
    // Listening on another computer now (it named itself in listening_on and
    // has heard something lately): ask before taking it over, rather than
    // pulling the microphone away from a laptop that's running the service.
    const listeningElsewhere = async (row: { id: string; started_at: string }) => {
      if (opts?.takeOver) return false;
      const { data } = await supabase.from("services").select("*").eq("id", row.id).maybeSingle();
      const on = (data as { listening_on?: string | null; listening_at?: string | null; ended_at?: string | null } | null) ?? null;
      if (!on || on.ended_at || !on.listening_on || on.listening_on === listenerId) return false;
      // It says it's listening, connection or no, words or none (migration 0109).
      if (on.listening_at) return Date.now() - new Date(on.listening_at).getTime() < LISTENING_STALE_MS;
      const { data: lastSeg } = await supabase.from("transcript_segments").select("created_at").eq("service_id", row.id).order("seq", { ascending: false }).limit(1).maybeSingle();
      return Date.now() - new Date(lastSeg?.created_at ?? row.started_at).getTime() < LEFT_OPEN_MS;
    };
    const askFirst = (row: { id: string; started_at: string }) => {
      letGoListening();
      setPhase("idle");
      setElsewhere({ serviceId: row.id, startedAt: new Date(row.started_at).getTime() });
    };
    if (own && !own.ended_at && (await listeningElsewhere(own))) return askFirst(own);
    const endedAt = last?.ended_at ? new Date(last.ended_at) : null;
    const cutOff = !!own && !own.ended_at && Date.now() - new Date(own.started_at).getTime() < RUNNING_FOR_MS;
    const endedJustNow = !!endedAt && Date.now() - endedAt.getTime() < RESUME_WITHIN_MS && endedAt.toDateString() === new Date().toDateString();
    if (last && last.id !== saidOver.current && (cutOff || endedJustNow)) {
      const [{ error: reopenErr }, { data: lastSeg }] = await Promise.all([
        supabase.from("services").update({ ended_at: null, end_reason: null, end_note: null }).eq("id", last.id),
        supabase.from("transcript_segments").select("seq").eq("service_id", last.id).order("seq", { ascending: false }).limit(1).maybeSingle(),
      ]);
      if (!reopenErr) {
        // Ended and started again: the time between wasn't heard.
        // With what ended it (cleared on the row just now): silence, the operator, left open…
        if (endedAt) logGap(last.id, endedAt.getTime(), Date.now(), "restarted", last.end_reason ? `ended: ${last.end_reason}${last.end_note ? ` (${last.end_note})` : ""}` : undefined);
        svc = last;
        resumed = true;
        resumedSeq = lastSeg?.seq ?? 0;
        resumedAudio = last.audio_seconds ?? 0;
      }
    }
    // Running on another computer right now (heard in the last half hour):
    // take over listening for that same service, rather than end it and
    // start another (Habitat, 2026-11-15: two laptops, five services). The
    // other computer sees it's no longer the one listening and stops.
    if (!svc) {
      const { data: running } = await supabase.from("services").select("id, started_at, ended_at, audio_seconds, listening_at").eq("church_id", churchId).is("ended_at", null).order("started_at", { ascending: false }).limit(1).maybeSingle();
      if (running) {
        const { data: lastSeg } = await supabase.from("transcript_segments").select("seq, created_at").eq("service_id", running.id).order("seq", { ascending: false }).limit(1).maybeSingle();
        const heard = new Date(lastSeg?.created_at ?? running.started_at).getTime();
        const elsewhereNow = await listeningElsewhere(running);
        if (elsewhereNow) return askFirst(running);
        const beat = (running as { listening_at?: string | null }).listening_at;
        const alive = !!beat && Date.now() - new Date(beat).getTime() < LISTENING_STALE_MS;
        // Taking over one still listening elsewhere (quiet, or its connection down): the same service.
        if (Date.now() - heard < LEFT_OPEN_MS || (opts?.takeOver && alive)) {
          svc = running;
          resumed = true;
          resumedSeq = lastSeg?.seq ?? 0;
          resumedAudio = running.audio_seconds ?? 0;
        }
      }
    }
    if (!svc) {
      const { data, error: svcErr } = await supabase.from("services").insert({ church_id: churchId, started_by: userId }).select("id, started_at").single();
      if (svcErr || !data) {
        setError(svcErr?.message ?? "Could not start the service.");
        setPhase("idle");
        return;
      }
      svc = data;
    }

    // One service at a time: one still running from another computer ends
    // here, and that computer stops listening (below). One left open by a
    // console that closed (2026-11-01: a service "ran" for a day) ends when it
    // last heard anything, so History shows how long it really ran.
    // ("replaced" needs migration 0047; before it, "abandoned".)
    const { data: open } = offlineStart ? { data: [] } : await supabase.from("services").select("id, started_at").eq("church_id", churchId).is("ended_at", null).neq("id", svc.id);
    for (const o of open ?? []) {
      const { data: lastSeg } = await supabase.from("transcript_segments").select("created_at").eq("service_id", o.id).order("seq", { ascending: false }).limit(1).maybeSingle();
      const heard = new Date(lastSeg?.created_at ?? o.started_at).getTime();
      const leftOpen = Date.now() - heard > LEFT_OPEN_MS;
      const end = (reason: string) =>
        supabase.from("services").update({ ended_at: new Date(leftOpen ? heard : Date.now()).toISOString(), end_reason: reason }).eq("id", o.id).is("ended_at", null);
      const { error } = await end(leftOpen ? "abandoned" : "replaced");
      if (error) await end("abandoned");
      draftSummary(o.id);
    }

    // This computer listens now (missing before migration 0078: then nothing to claim).
    // And what it runs on: the window, the screen, touch or mouse (lib/live/console-info.ts, migration 0115).
    consoleRef.current = consoleInfo();
    void supabase.from("services").update({ listening_on: listenerId, console: consoleRef.current }).eq("id", svc.id).then(() => {});
    serviceRef.current = svc.id;
    rememberRunning(churchId, svc.id, name);
    // Times in the transcript count from the service's first start.
    startRef.current = resumed ? new Date(svc.started_at).getTime() : Date.now();
    seqRef.current = resumedSeq;
    audioBaseRef.current = resumedAudio;
    ctxRef.current = {};
    shaky.current = null;
    carryRef.current = null;
    lastFinal.current = "";
    lastSpeech.current = Date.now();
    setServiceId(svc.id);
    setStartedAt(startRef.current);
    setSegments([]);
    setSuggestions([]);
    setNotFound([]);
    setAnswers([]);
    clearTimeout(questionWait.current);
    questions.current = new QuestionWatch();
    answersGiven.current.clear();
    storiesNamed.current.clear();
    setPartial({ text: "", detections: [] });

    downAt.current = null;
    // Ready for verses put in the preacher's words (fetched once, then kept in this browser).
    startVerseMatch();
    rough.current = new RoughLines(outbox(supabaseBrowser()), svc.id);
    const lateRow = (text: string, spokenAt: number) => {
      const service = serviceRef.current;
      if (!service) return null;
      const start = Math.max(0, spokenAt - startRef.current);
      return { service_id: service, church_id: churchId, seq: ++seqRef.current, start_ms: start, end_ms: start + text.split(/\s+/).length * 350, text };
    };
    // Every word heard here goes to the consoles following too.
    const t = new Transcriber(
      {
        onPartial: (text, lagMs, offline) => {
          onPartial(text, lagMs, offline);
          // Provisional words read here aren't passed on: the other consoles follow finished lines.
          if (!offline) for (const f of followers) if (f !== me.current) f.heard(text, false, lagMs, 0);
        },
        onFinal: (text, lagMs, offline) => {
          onFinal(text, lagMs, undefined, offline);
          // For the Slides console's cues (lib/slides/cues.ts).
          heardLine({ serviceId: svc.id, text, at: Date.now() });
          const seq = seqRef.current;
          for (const f of followers) if (f !== me.current) f.heard(text, true, lagMs, seq, offline);
        },
        onStatus: onStatusChange,
        // Said while the connection was down (or by a socket that fell
        // behind), transcribed afterwards: kept in the service's record for
        // its summary and history, never acted on (no verses, no commands).
        onLate: (text, spokenAt, offline) => {
          const row = lateRow(text, spokenAt);
          if (!row) return;
          if (offline && rough.current) rough.current.add(row, spokenAt);
          else outbox(supabaseBrowser()).add("transcript_segments", row);
        },
        // Heard here while the connection was down, and now heard again online: those words are kept instead.
        onSettled: (from, to, lines) => {
          for (const l of rough.current?.settle(from, to, lines) ?? []) {
            const row = lateRow(l.text, l.at);
            if (row) outbox(supabaseBrowser()).add("transcript_segments", row);
          }
        },
      },
      sessionNow(),
      // With the internet down, the words are heard on this computer meanwhile.
      (localEars.current = new LocalListener()),
    );
    transcriber.current = t;
    try {
      await t.start();
      const cap = await startCapture(deviceId || undefined, {
        onChunk: (pcm) => t.send(pcm),
        onLevel: hearLevel,
      });
      capture.current = cap;
      setPhase("live");
      // The other consoles here follow this service.
      lead = {
        by: me.current,
        lead: {
          serviceId: svc.id,
          startedAt: startRef.current,
          levelRef,
          deviceId,
          end: (reason) => endRef.current(reason),
          setDevice: (id) => setDeviceRef.current(id),
          updateSession: () => updateSessionRef.current(),
        },
      };
      leadChanged();
      for (const f of followers) if (f !== me.current) f.join(lead.lead);
    } catch (e) {
      t.stop();
      capture.current?.stop();
      capture.current = null;
      await supabase.from("services").update({ ended_at: new Date().toISOString(), end_reason: "abandoned" }).eq("id", svc.id);
      rememberRunning(churchId, null);
      letGoListening();
      serviceRef.current = null;
      setServiceId(null);
      setStartedAt(null);
      setError((e as Error).message || "Could not start listening.");
      setPhase("idle");
    }
  }, [phase, timeUp, churchId, userId, deviceId, onPartial, onFinal, hearLevel, stopTest, logGap, onStatusChange, name, listenerId, setPartial]);

  // Reloaded mid-service: pick the running service back up without waiting
  // for Start, in the console that had it. Not if another tab has it, it has
  // ended since, or the browser would have to ask for the microphone. Gone
  // quiet, it asks first (lib/live/pick-up.ts).
  const [reconnecting, setReconnecting] = useState<false | "itself" | "asked">(false);
  const startLatest = useRef(start);
  useEffect(() => {
    startLatest.current = start;
  });
  const reconnectTried = useRef(false);
  useEffect(() => {
    if (!ready || reconnectTried.current) return;
    reconnectTried.current = true;
    const id = runningHere(churchId);
    if (!id || runningConsole(churchId) !== name) return;
    void (async () => {
      const supabase = supabaseBrowser();
      const [{ data }, { data: line }, { data: verse }] = await Promise.all([
        supabase.from("services").select("started_at, ended_at").eq("id", id).maybeSingle(),
        supabase.from("transcript_segments").select("created_at").eq("service_id", id).order("seq", { ascending: false }).limit(1).maybeSingle(),
        supabase.from("verses_shown").select("shown_at").eq("service_id", id).order("shown_at", { ascending: false }).limit(1).maybeSingle(),
      ]);
      if (!data || data.ended_at || Date.now() - new Date(data.started_at).getTime() >= RUNNING_FOR_MS) return;
      const lastSign = lastSignOfLife(data.started_at, line?.created_at, verse?.shown_at);
      if (askBeforePickingUp(lastSign, Date.now())) {
        // Started meanwhile, here or in the other console: nothing to ask.
        if (!listening && !serviceRef.current) setLeftOpen({ serviceId: id, startedAt: new Date(data.started_at).getTime(), lastSign });
        return;
      }
      const mic = await navigator.permissions?.query({ name: "microphone" as PermissionName }).catch(() => null);
      if (mic?.state !== "granted") return;
      if (!(await holdListening(churchId))) return;
      // The saved microphone first, then a moment for start() to have it.
      await refreshInputs();
      await new Promise((r) => setTimeout(r, 50));
      setReconnecting("itself");
      await startLatest.current();
      // No sound at all: the browser is waiting for a click (see startCapture).
      setTimeout(() => {
        if (serviceRef.current === id && levelRef.current.peak === 0) setSilent(true);
      }, WARN_AFTER_MS);
    })();
  }, [ready, churchId, name, refreshInputs]);

  /** Asked, and it's still going: listening again, the same service. */
  const continueLeftOpen = useCallback(() => {
    setReconnecting("asked");
    void startLatest.current();
  }, []);

  /** Asked, and it was over: it ended when it was last heard. */
  const endLeftOpen = useCallback(() => {
    if (!leftOpen) return;
    saidOver.current = leftOpen.serviceId;
    outbox(supabaseBrowser()).updateService(leftOpen.serviceId, { ended_at: new Date(leftOpen.lastSign).toISOString(), end_reason: "operator" });
    rememberRunning(churchId, null);
    draftSummary(leftOpen.serviceId);
    setLeftOpen(null);
  }, [leftOpen, churchId]);

  const end = useCallback(
    // `at`: when it really ended, if earlier than now (silence: the last sound heard).
    async (reason: "operator" | "silence" | "chatter", at?: number, note?: string) => {
      const endedAt = Math.min(Date.now(), at ?? Date.now());
      // Following: End ends the service for every console.
      if (followingRef.current) return followingRef.current.end(reason);
      const service = serviceRef.current;
      if (!service) return;
      stopLeading(me.current);
      // Ended while the connection was down: that stretch wasn't heard either.
      if (downAt.current !== null) {
        logGap(service, Math.min(downAt.current, endedAt), endedAt, "connection", downWhy.current);
        downAt.current = null;
      }
      setPhase("ending");
      capture.current?.stop();
      capture.current = null;
      transcriber.current?.stop();
      // Give the transcriber a moment to send its last words.
      await new Promise((r) => setTimeout(r, 1200));
      // Queued, so ending during an outage still closes the service later.
      outbox(supabaseBrowser()).updateService(service, {
        ended_at: new Date(endedAt).toISOString(),
        end_reason: reason,
        // Why it ended, when there's more to say (migration 0120): read back in History's gaps.
        ...(note && { end_note: note.slice(0, 200) }),
        audio_seconds: Math.round(audioBaseRef.current + (transcriber.current?.audioSeconds ?? 0)),
        ...(stallsRef.current && { ui_stalls: stallsRef.current.read() }),
      });
      rememberRunning(churchId, null);
      letGoListening();
      // The AI drafts the sermon summary for approval (church.reedark.com).
      draftSummary(service);
      transcriber.current = null;
      serviceRef.current = null;
      setServiceId(null);
      setStartedAt(null);
      levelRef.current = { rms: 0, peak: 0 };
      setSilent(false);
      setClipping(false);
      setPartial({ text: "", detections: [] });
      setReconnecting(false);
      setPhase("idle");
    },
    [churchId, logGap, setPartial],
  );

  useEffect(() => {
    endRef.current = end;
  }, [end]);

  /** Sends the transcriber fresh hints (from `session`) while listening: a playlist chosen after Start. */
  const updateSession = useCallback(() => {
    if (followingRef.current) return followingRef.current.updateSession();
    const t = transcriber.current;
    if (t && serviceRef.current) void t.update(sessionNow());
  }, []);

  // Hidden mid-service: stop listening here and leave the service for the
  // console that's now on screen (see Handoff).
  const suspend = useCallback(() => {
    const service = serviceRef.current;
    if (!service) return;
    stopLeading(me.current);
    capture.current?.stop();
    capture.current = null;
    const t = transcriber.current;
    t?.stop();
    transcriber.current = null;
    closeHandoff("abandoned");
    handoff = {
      serviceId: service,
      startedAt: startRef.current,
      seq: seqRef.current,
      audioSeconds: audioBaseRef.current + (t?.audioSeconds ?? 0),
      timer: setTimeout(() => {
        closeHandoff("silence");
        letGoListening();
      }, silenceEndMinutes * 60_000),
    };
    serviceRef.current = null;
    setServiceId(null);
    setStartedAt(null);
    levelRef.current = { rms: 0, peak: 0 };
    setSilent(false);
    setClipping(false);
    setPartial({ text: "", detections: [] });
    setReconnecting(false);
    setPhase("idle");
  }, [silenceEndMinutes, setPartial]);

  useEffect(() => {
    suspendFn.current = suspend;
    updateSessionRef.current = updateSession;
  });

  // ---- Following another console's service ---------------------------------

  useEffect(() => {
    followerImpl.current = {
      join: (l) => {
        // Listening here already, or starting: nothing to follow.
        if (serviceRef.current || followingRef.current || phaseRef.current !== "idle") return;
        stopTest();
        followingRef.current = l;
        setFollowing(l);
        setLeftOpen(null);
        ctxRef.current = {};
        shaky.current = null;
        carryRef.current = null;
        lastFinal.current = "";
        lastSpeech.current = Date.now();
        startRef.current = l.startedAt;
        setServiceId(l.serviceId);
        setStartedAt(l.startedAt);
        setSegments([]);
        setSuggestions([]);
        setNotFound([]);
        setAnswers([]);
        setPartial({ text: "", detections: [] });
        setDeviceIdState(l.deviceId);
        setStatus("live");
        setError("");
        setPhase("live");
      },
      heard: (text, final, lagMs, seq, offline) => {
        if (!followingRef.current) return;
        if (final) onFinal(text, lagMs, seq, offline);
        else onPartial(text, lagMs);
      },
      device: (id) => setDeviceIdState(id),
      leave: () => {
        if (!followingRef.current) return;
        followingRef.current = null;
        setFollowing(null);
        setServiceId(null);
        setStartedAt(null);
        setPartial({ text: "", detections: [] });
        setStatus("closed");
        setPhase("idle");
      },
      session: () => sessionRef.current?.(),
    };
  });
  // Here from the start, and following a service already being listened to.
  useEffect(() => {
    const mine = me.current;
    followers.add(mine);
    if (lead && lead.by !== mine) mine.join(lead.lead);
    return () => {
      followers.delete(mine);
    };
  }, []);

  // This computer's service was ended by another computer starting one:
  // stop here without touching the service (it's ended already).
  const stopReplacedRef = useRef<() => void>(() => {});
  useEffect(() => {
    stopReplacedRef.current = () => {
      stopLeading(me.current);
      capture.current?.stop();
      capture.current = null;
      transcriber.current?.stop();
      transcriber.current = null;
      rememberRunning(churchId, null);
      letGoListening();
      serviceRef.current = null;
      setServiceId(null);
      setStartedAt(null);
      levelRef.current = { rms: 0, peak: 0 };
      setSilent(false);
      setClipping(false);
      setPartial({ text: "", detections: [] });
      setPhase("idle");
      setError("Listening moved to another computer. Press Start to listen here.");
    };
  });
  // Registered while listening, for the other console's Start.
  useEffect(() => {
    if (phase !== "live" || following) return;
    const mine = self.current;
    listening = mine;
    return () => {
      if (listening === mine) listening = null;
    };
  }, [phase, following]);

  // ---- While live: save, track usage, end after long silence ---------------

  // The tab or the browser closing while this console listens: the server
  // is told as the page goes, and the service ends if nothing more is heard
  // (api/services/closing, migration 0113). Most churches never press End.
  // A reload says the same, then picks the service back up within seconds.
  useEffect(() => {
    if (phase !== "live" || following) return;
    const onHide = (e: PageTransitionEvent) => {
      const service = serviceRef.current;
      if (e.persisted || !service) return;
      navigator.sendBeacon?.("/api/services/closing", new Blob([JSON.stringify({ service_id: service })], { type: "application/json" }));
    };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [phase, following]);

  useEffect(() => {
    if (phase !== "live") return;
    // Watched by the console listening (one per tab: the consoles share it).
    const stalls = followingRef.current ? null : watchStalls();
    stallsRef.current = stalls;
    const usage = setInterval(() => {
      const service = serviceRef.current;
      if (!service || !transcriber.current) return;
      // .then() sends it: a Supabase query does nothing until it's awaited.
      void supabaseBrowser()
        .from("services")
        .update({
          audio_seconds: Math.round(audioBaseRef.current + transcriber.current.audioSeconds),
          listening_at: new Date().toISOString(),
          ...(stalls && { ui_stalls: stalls.read() }),
          // The window now, and the narrowest it's been.
          console: (consoleRef.current = consoleInfo(consoleRef.current?.minW)),
        })
        .eq("id", service)
        .then(() => {});
    }, LISTENING_BEAT_MS);
    // Another computer took over listening (or, before migration 0078, ended
    // this service to start its own): stop here, so the two never transcribe
    // the same service for long.
    const takenOver = setInterval(() => {
      const service = serviceRef.current;
      if (!service) return;
      void supabaseBrowser()
        .from("services")
        .select("*")
        .eq("id", service)
        .maybeSingle()
        .then(({ data }) => {
          const row = data as { ended_at?: string | null; end_reason?: string | null; listening_on?: string | null } | null;
          if (serviceRef.current !== service || !row) return;
          // Ended elsewhere too (another computer started its own, or it was closed from History):
          // still listening here, it went on paying for a service no one saw (Harvesting Faith, 2026-12-06).
          if (row.ended_at || row.end_reason === "replaced" || (row.listening_on && row.listening_on !== listenerId)) stopReplacedRef.current();
        });
    }, 10_000);
    // Talk that isn't a service (lib/live/chatter.ts), judged from now.
    chatter.current = new ChatterWatch(Date.now());
    aiVerdict.current.clear();
    nextAiCheck.current = 0;
    lastDownAt.current = Date.now();
    // Minutes of low or unclear sound (lib/live/sound-check.ts). A dropped
    // connection has its own notice and starts the count again.
    soundCheck.current.reset(Date.now());
    let poorSince: number | null = null;
    const sound = setInterval(() => {
      const now = Date.now();
      if (!transcriberUp.current) lastDownAt.current = now;
      if (!transcriberUp.current) soundCheck.current.reset(now);
      const poor = soundCheck.current.isPoor(now);
      setPoorSound(soundCheck.current.isPoor(now, SAY_LOW_MS));
      if (poor) poorSince ??= now;
      else if (poorSince !== null) {
        logGap(serviceRef.current, poorSince, now, "poor_sound");
        poorSince = null;
      }
    }, 5_000);
    // Gone quiet: asked whether it's still going on, then ended if nobody answers (lib/live/quiet-ask.ts).
    quiet.current = new QuietAsk(Date.now());
    const quietCheck = setInterval(() => {
      // The listening console ends it; one following only hears.
      if (followingRef.current) return askQuiet(null);
      // With the connection down and nothing heard on this computer, it's the connection that's
      // quiet, not (yet) the church: at Habitat (2026-11-22) three services ended themselves ten
      // minutes into a drop, and someone had to press Start again. So then only after an hour.
      // With the offline model hearing the room, its quiet is the church's: at Harvesting Faith
      // (2026-12-06) the cloud kept failing, the service ended at 17:47, and the console stayed
      // live, retrying, for over an hour. Ended, it's started again if needed.
      const hearsRoom = transcriberUp.current || !!transcriber.current?.listeningHere;
      const state = quiet.current!.check(
        Date.now(),
        { words: lastSpeech.current, sound: lastLoud.current },
        { quietMs: Math.max(silenceEndMinutes, hearsRoom ? 0 : DOWN_SILENCE_MINUTES) * 60_000, wordlessMs: Math.max(silenceEndMinutes, WORDLESS_END_MINUTES) * 60_000 },
      );
      // Ended as of the last sound heard, not now: a laptop that slept for hours and woke (RCCG LP70,
      // 2026-12-07) ended its service on waking, and History showed it running for 13 hours.
      if (state === "end") return void endRef.current("silence", Math.max(lastSpeech.current, lastLoud.current));
      const since = state === "on" ? null : state.asked;
      if (quietAskRef.current !== since) askQuiet(since);
    }, 5_000);
    let aiAsking = false;
    const silence = setInterval(() => {
      // The listening console ends it; one following only hears.
      if (followingRef.current) return;
      // One question at a time: gone quiet, it's that one.
      if (quietAskRef.current !== null) return setChatterAsk(null);
      if (!transcriberUp.current) return;
      // Only talk, no service, for half an hour: asked; no answer in 5 minutes and still talk, listening
      // stops (end_reason "chatter", migration 0108). A service's words heard meanwhile, and it isn't asked.
      const now = Date.now();
      // Once a service has run an hour, then hourly, the AI reads the last 20 minutes and says whether
      // a service is still going (lib/live/still-going.ts); only with the connection up all that time.
      const service = serviceRef.current;
      if (service && !aiAsking && now - startRef.current >= FIRST_CHECK_MS && now >= nextAiCheck.current && now - lastDownAt.current >= LOOK_BACK_MS) {
        aiAsking = true;
        nextAiCheck.current = now + CHECK_EVERY_MS;
        void fetch("/api/services/still-going", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ service_id: service }) })
          .then((r) => (r.ok ? r.json() : null))
          .then((a: { going?: boolean; why?: string } | null) => {
            if (serviceRef.current === service) aiVerdict.current.answer(a?.going !== false, typeof a?.why === "string" ? a.why : "");
          })
          .catch(() => {})
          .finally(() => (aiAsking = false));
      }
      const onlyTalk = !!chatter.current?.chatter(now);
      if (!onlyTalk && !aiVerdict.current.notService) return setChatterAsk((a) => (a === null ? a : null));
      if (chatterAskRef.current === null) return setChatterAsk(now);
      // Why, for History: the AI's reason, or only talk heard for half an hour.
      if (now - chatterAskRef.current >= CHATTER_ANSWER_MS) void endRef.current("chatter", undefined, onlyTalk ? "only talk heard for 30 minutes" : `AI: ${aiVerdict.current.why || "no service going on"}`);
    }, 30_000);
    // Anything put on screen from this tab (lyrics, a slide, a verse) counts as the service going on, as
    // a loud sound does: a pulpit mic that doesn't hear the band hears worship as silence, and listening
    // stopped mid-worship at The Hope Nation Church (2026-12-13) while lyrics went up every minute. Not as
    // words: the 45 minutes without any (WORDLESS_END_MINUTES) still end a service left on.
    const projecting = () => {
      lastLoud.current = Date.now();
      chatter.current?.shown(Date.now());
    };
    window.addEventListener(SCREEN_SENT, projecting);
    // Someone using Settings in another tab counts as the service going on.
    const others = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CONSOLE_CHANNEL);
    if (others) {
      others.onmessage = (e: MessageEvent<ConsoleMessage>) => {
        if (e.data?.type === "activity") lastSpeech.current = Date.now();
      };
    }
    return () => {
      stalls?.stop();
      clearInterval(usage);
      clearInterval(takenOver);
      clearInterval(quietCheck);
      clearInterval(silence);
      clearInterval(sound);
      if (poorSince !== null) logGap(serviceRef.current, poorSince, Date.now(), "poor_sound");
      setPoorSound(false);
      setChatterAsk(null);
      askQuiet(null);
      others?.close();
      window.removeEventListener(SCREEN_SENT, projecting);
    };
  }, [phase, silenceEndMinutes, logGap, listenerId, askQuiet]);

  // Ask before a refresh or close while a service is starting, live or ending.
  useLeaveWarning(phase !== "idle");

  // Stop everything if the console unmounts mid-service (switching between
  // Scriptures and Song Lyrics, say), and close the service: otherwise it
  // stays "Live now" until the History page tidies it up.
  useEffect(
    () => () => {
      stopLeading(me.current);
      if (handoff || serviceRef.current) letGoListening();
      closeHandoff("abandoned");
      capture.current?.stop();
      testCapture.current?.stop();
      transcriber.current?.stop();
      const service = serviceRef.current;
      if (service) {
        outbox(supabaseBrowser()).updateService(service, {
          ended_at: new Date().toISOString(),
          end_reason: "abandoned",
          audio_seconds: Math.round(audioBaseRef.current + (transcriber.current?.audioSeconds ?? 0)),
        });
        rememberRunning(churchId, null);
        draftSummary(service);
        serviceRef.current = null;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on leaving: the church never changes here
    [],
  );

  return {
    phase,
    status,
    error,
    setError,
    serviceId,
    startedAt,
    segments,
    /** The references in the words being heard now. */
    partial: { detections: partialDetections },
    /** The words being heard now: read with useLiveValue, where they're shown. */
    partialText,
    suggestions,
    dismiss,
    looked,
    quoteBible,
    quoteBibles,
    notFound,
    dismissNotFound,
    answers,
    dismissAnswer,
    levelRef: following ? following.levelRef : levelRef,
    /** `notHearingSince`: the connection to the transcriber is down, since then (NotHearingNotice). */
    warnings: { silent, clipping, offline, poorSound, notHearingSince: downSince },
    /** Following the service another console here listens to: its End and level are that one's. */
    following: !!following,
    /** Records stored in this browser, waiting for the connection. */
    unsaved,
    inputs,
    deviceId,
    setDeviceId,
    unlock,
    testing,
    toggleTest,
    start,
    end,
    /** Start found the service running on another computer (ServiceElsewhere asks what to do). */
    elsewhere,
    /** Take the service over from the other computer, and continue it here. */
    takeOver: () => void start({ takeOver: true }),
    /** Leave it running on the other computer. */
    leaveElsewhere: () => setElsewhere(null),
    /** This service was picked back up after a reload… */
    reconnected: !!reconnecting && phase === "live",
    /** …by itself, without asking. */
    pickedUp: reconnecting === "itself" && phase === "live",
    /** After a reload: this computer's service is still open but has gone quiet (StartOverlay asks). */
    leftOpen,
    continueLeftOpen,
    endLeftOpen,
    /** The church's service time (null until known, or before migration 0050), and whether Free's is used up. */
    serviceTime,
    timeUp,
    /** When the console asked whether the service is still going (only talk heard for half an hour), or null (lib/live/chatter.ts). */
    chatterAsk,
    /** "Keep listening": it is a service; judged afresh from now. */
    keepListening,
    /** When the console asked whether a service gone quiet is still going on, or null (lib/live/quiet-ask.ts). */
    quietAsk,
    /** "Yes": it is, asked again after as long a quiet. */
    stillOn,
    /** "No": ended, as of the last sound heard. */
    quietOver,
    updateSession,
    setContext,
    context,
  };
}

const SCREEN_LIVE_KEY = "reedark.screenLive";

/**
 * Live on the output, remembered in this tab: a console that picks its service
 * back up after a reload goes on following it on the screen, without sending
 * anything until there's something new to show.
 */
export function useLiveAfterReload(name: ListeningConsole, isLive: boolean, reconnected: boolean): boolean {
  const [wasLive, setWasLive] = useState(false);
  const read = useRef(false);
  const key = `${SCREEN_LIVE_KEY}:${name}`;
  useEffect(() => {
    try {
      if (!read.current) {
        read.current = true;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- this tab's own record, known only in the browser
        setWasLive(sessionStorage.getItem(key) === "1");
      }
      sessionStorage.setItem(key, isLive ? "1" : "0");
    } catch {}
  }, [key, isLive]);
  return reconnected && wasLive;
}
