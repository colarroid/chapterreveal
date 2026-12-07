"use client";

import { BibleArt } from "@/components/console-art";
import { ScreenReceipts, screensFollowing } from "@/components/screen-receipts";
import { ArrowUp, AudioLines, BookOpen, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Circle, CircleCheck, CircleOff, ExternalLink, Eye, EyeOff, Languages, Laptop, ListOrdered, LoaderCircle, Maximize, Mic, Pencil, Pin, Play, Plus, Presentation, Square, Timer, TriangleAlert, Undo2, WifiOff, X } from "lucide-react";
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { confirmDialog } from "@/components/confirm";
import { askToGoLive, mayProjectHere } from "@/lib/live/present-check";
import { ListeningOrb } from "@/components/listening-orb";
import { DisplayQuick } from "@/components/display-quick";
import { Dropdown } from "@/components/dropdown";
import { SlideView, type WordLinks } from "@/components/slide-view";
import { cleanDisplay, sameDisplay, type DisplaySettings } from "@/lib/display/theme";
import { Button, Chip, Dots, IconButton, Kbd, PixelLoader, SignalBars } from "@/components/ui";
import { AUTO_MIN_CONFIDENCE, AutoShow, eligible, HAND_HOLD_MS, LATE_MS, TakeDowns } from "@/lib/live/auto-show";
import { PRAYER_HOLD_MS, PrayerWatch } from "@/lib/live/prayer";
import { outbox } from "@/lib/live/outbox";
import { OPEN_VERSE_EVENT, takeOpenVerse } from "@/lib/live/open-verse";
import { asksForScreen, BRING_BACK_MS, cleanTakeDown, PUT_BACK_MS, isReading, isTalkedAbout, verseKeywords, versePhrases, waitingSince, type TakeDown } from "@/lib/live/take-down";
import { lastSpokenTranslation, matchSpokenTranslation } from "@/lib/scripture/spoken-translations";
import { findTranslation, starredFirst, type TranslationInfo } from "@/lib/scripture/translations";
import { useLoaded } from "../load-steps";
import { useFreshTranslations } from "@/lib/scripture/use-fresh-translations";
import { closeProjector, fillProjectorScreen, presentOnProjector, useProjectorOpen } from "@/lib/live/present";
import { CONSOLE_CHANNEL, SCREEN_TAKEN, ScreenSender, screenHeldByOther, TAKEN_ELSEWHERE, type ConsoleMessage } from "@/lib/live/screen";
import { joinEntry, planKeyterms, readPlanned, splitEntry, type Planned } from "@/lib/scripture/plan";
import type { SessionRequest } from "@/lib/live/transcriber";
import { MAX_PLAN, useScripturePlan } from "./use-scripture-plan";
import { buildSlides, loadTranslation, mergedAt, warmTranslation, shapeOf, slideForVerse, stepVerse, versesFor, type Slide, type Translation } from "@/lib/scripture/bible";
import { SearchField, focusSearch } from "@/components/search-field";
import { formatRef, parseSearch, refKey, type Detection, type VerseRef } from "@/lib/scripture/parser";
import { bookLabel, completeOnSpace, exactRef, suggestBooks, typingBook } from "@/lib/scripture/search-complete";
import { findTyped, scopeOf, warmWords } from "@/lib/scripture/word-search";
import { lexiconSlide, loadWordStudy, warmWordStudy, wordSlide, type WordStudy } from "@/lib/scripture/words";
import { formatServiceTime, FREE_SERVICE_HOURS } from "@/lib/plans";
import { findLexiconRequest, findWordRequest } from "@/lib/live/word-request";
import { FollowReading } from "@/lib/live/read-along";
import { LiveValue, useLiveValue } from "@/lib/live/live-value";
import { readTo } from "@/lib/live/read-to";
import { allPointsSlide, nextLabel } from "@/lib/live/point-list";
import { scripturesBetween, SermonContext, type SermonState } from "@/lib/live/sermon-context";
import { scriptureIntent } from "@/lib/live/scripture-intent";
import { PointTracker, pointWords } from "@/lib/live/sermon-points";
import { supabaseBrowser } from "@/lib/supabase/client";
import { SIDE_ACTIONS_ID, SIDE_BUTTON, SideLabel } from "../../header";
import { CLEAR_SCREEN, clearScreen, isClearKey, isNextKey, isPrevKey } from "../shortcuts";
import { useUpgrade } from "../../upgrade";
import { useConsoleActive } from "../active";
import { SideColumn, useMemberQr } from "../member-card";
import { LiveTakenNotice, type TakenFrom } from "../live-taken";
import { InfoTip, SwitchTrack, Tooltip } from "@/components/motion";
import { useOrigin } from "@/lib/use-origin";
import { NotHearingNotice, ChatterNotice, SoundNotice } from "./sound-notice";
import { listeningHere } from "@/lib/live/local-listen";
import { isListening, useLiveAfterReload, useLiveService, type HeardHandler, type NotFound, type Suggestion, type VoiceCommand } from "./use-live-service";
import { onSite } from "@/lib/app-host";

/**
 * What's on screen, for Auto: the verse, or a word card from it (another
 * key, so the verse itself can come back when it's read again).
 */
const shownKey = (sel: Selection, slide: Slide) => (slide.kind === "word" ? `word:${refKey(sel.ref)}` : refKey(sel.ref));

/** Words heard this recently still count as the verse being read. */
const READING_HOLD_MS = 4000;
/** Auto's pick replaced or cleared by the operator within this long: a correction, for the service report. */
const CORRECTED_MS = 20_000;
/** The same decision about the same verse is recorded again only after this long. */
const DECIDED_AGAIN_MS = 30_000;
/** The AI's yes to a Likely verse later than this after asking: the moment has passed, it stays a card. */
const VERIFY_LATE_MS = 6000;
/**
 * A spoken "next" or "back" this soon after the operator moved the verse by
 * hand is what they just did: it isn't done again. The words reach the
 * console a second or two after they're said, often just after the click.
 */
const VOICE_AFTER_HAND_MS = 4000;
/**
 * Whether the AI's yes puts a Likely verse up by itself. On since its
 * replay over past services (2026-11-19, the first 40 of 285): all 26 of its
 * yes were the verse the preacher was on, and its no kept the chance
 * matches (Joshua 7:15, 2 Samuel 13:32…) as cards. Its answers are kept with
 * the service either way (auto_decisions).
 */
const SECOND_LOOK_SHOWS = true;
const TRANSLATION_KEY = "scripture.translation";
/** How long a chapter that was on screen stays a place a reading may go back to. */
const RECENT_PASSAGE_MS = 6 * 60_000;

interface Props {
  churchId: string;
  userId: string;
  screenToken: string;
  translationId: string;
  /** Built-in translations plus the ones added on the admin site. */
  translations: TranslationInfo[];
  /** The ids this user starred: they sit at the top of the picker. */
  starred: string[];
  /** How the projector looks (Settings → Display). */
  display: DisplaySettings;
  /** Church admins can change the look from the console. */
  canEditDisplay: boolean;
  silenceEndMinutes: number;
  /** When verses come off the screen on their own (Settings → Church). */
  takeDown: TakeDown;
}

/** What the operator has put up: a reference laid out as slides, and which slide is showing. */
interface Selection {
  ref: VerseRef;
  slides: Slide[];
  index: number;
  /** A range shown one verse at a time (read along): each slide holds one verse, or part of a long one. */
  oneByOne?: boolean;
}

/**
 * A reference's slides: verses grouped to fill each slide, or (a range read
 * along) one verse to a slide, a long verse still split in parts.
 */
function slidesFor(bible: Translation, r: VerseRef, oneByOne: boolean): Slide[] {
  if (!oneByOne || r.verseStart === undefined || r.verseEnd === undefined || r.verseEnd <= r.verseStart) return buildSlides(bible, r);
  const out: Slide[] = [];
  for (let v = r.verseStart; v <= r.verseEnd; v++) {
    const slides = buildSlides(bible, { ...r, verseStart: v, verseEnd: v });
    out.push(...slides);
    // A block printed as one ("1-5", The Message): its slides once, then the verse after it.
    v = Math.max(v, ...slides.map((sl) => sl.lines[0]?.through ?? v));
  }
  return out;
}

type ShowSource = "detected" | "search" | "step";

/** How a sermon point got on screen, kept with the service. */
type PointShownHow = "auto" | "operator" | "edited" | "live_on";

/** A point the preacher numbered out loud, and the title the AI wrote for it (or the operator's edit of it). */
interface SermonPoint {
  label: string;
  title: string;
  /** No title from the AI: why. The title is then the words as heard, for the operator to check. */
  untitled?: string;
  /**
   * Titled, but waiting for the operator (Auto on): why, said calmly on the
   * card. On 2026-11-15 Hope Nation's first point waited, its title not
   * sure ("the leader or the foreigner"), and looked like any other row
   * until the pastor pointed it out.
   */
  waiting?: string;
  /**
   * Points named in one breath ("Points 1–3"): each one's label and words,
   * up together on one slide. `title` then holds them joined, for the card.
   */
  points?: { label: string; title: string }[];
  /** The verse up when it was heard ("Philippians 2:3"), for the list of all points. */
  scripture?: string;
  /** Added or edited by the operator: the AI hearing the same label again doesn't replace it. */
  byHand?: boolean;
  /** When the preacher signposted it (ms): the scriptures from then until the next point are its. */
  heardAt?: number;
}

/** `pointUp` while every point is up together (Show all). */
const ALL_POINTS = "\u0000all";

/** Between the points of a run-through, in its card's title and its edit box. */
const POINTS_JOIN = " / ";

/** A sermon point as a slide. `point`: every output scripture goes to shows it too (output.tsx). */
const pointSlideOf = (p: SermonPoint): Slide =>
  p.points?.length
    ? { kind: "text", point: true, label: p.label, points: p.points.map((x) => ({ label: x.label, text: x.title })), lines: p.points.map((x) => ({ verse: 0, text: x.title })), translation: "" }
    : { kind: "text", point: true, label: p.label, heading: p.label, lines: [{ verse: 0, text: p.title }], translation: "" };

/** The time now (a function, so the console's handlers can read the clock). */
const timeNow = () => Date.now();

/** A verse up for less than this when a point is heard is the point's verse, in the list of all points. */
const POINT_SCRIPTURE_MS = 5 * 60_000;

/** Since a verse was last heard being read: a point heard now waits rather than cut the reading off. */
const POINT_AFTER_READING_MS = 8_000;

/** Two references (by refKey) starting at the same verse: "Acts 19:2" and "Acts 19:2" picked again, or "Luke 11:13-54" and "Luke 11:13". */
const sameStart = (a: string, b: string) => a.split(".").slice(0, 3).join(".") === b.split(".").slice(0, 3).join(".");

export function Console({ churchId, userId, screenToken, translationId, translations: loadedTranslations, starred: initialStars, silenceEndMinutes, display: initialDisplay, canEditDisplay, takeDown: initialTakeDown }: Props) {
  // A Bible uploaded again on the admin site (a new NLT) reaches an open
  // console without a reload: its new version's address replaces the old.
  const translations = useFreshTranslations(loadedTranslations);
  const active = useConsoleActive();
  const [bible, setBible] = useState<Translation | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  // Live: whether selections go to the screen. Off, the screen is blank and
  // selecting a verse only previews it here. Starts off, so nothing reaches the
  // screen until the operator chooses. L toggles it.
  const [isLive, setIsLive] = useState(false);
  const liveRef = useRef(false);
  // Esc: the words come off the screen, the background stays and Live stays
  // on, so the next verse goes straight up.
  const [cleared, setCleared] = useState(false);
  /** The sermon point on screen now, by its label ("Pillar 3"). */
  const [pointUp, setPointUp] = useState<string | null>(null);
  /**
   * A point heard with Auto on while Live was off: it waits in the preview,
   * so turning Live on puts it up (not the verse that was there before).
   */
  const [pointNext, setPointNextState] = useState<SermonPoint | null>(null);
  const pointNextRef = useRef<SermonPoint | null>(null);
  const setPointNext = useCallback((p: SermonPoint | null) => {
    pointNextRef.current = p;
    setPointNextState(p);
  }, []);
  const clearedRef = useRef(false);
  const markCleared = useCallback((on: boolean) => {
    clearedRef.current = on;
    setCleared(on);
  }, []);
  // The words on screen, for taking them down on their own (see the
  // take-down section below): their phrases and words, when they went up, and
  // when they were last read, named again or talked about. Keep up pins them
  // until the next verse.
  const onScreen = useRef({ phrases: new Set<number>(), keywords: new Set<string>(), since: 0, readAt: 0, namedAt: 0, talkedAt: 0 });
  const [kept, setKept] = useState(false);
  const wentUp = useCallback((slide: Slide) => {
    onScreen.current = { phrases: versePhrases(slide.lines), keywords: verseKeywords(slide.lines), since: Date.now(), readAt: 0, namedAt: 0, talkedAt: 0 };
    setKept(false);
  }, []);
  const selectionRef = useRef<Selection | null>(null);
  // The chapter the arrows above the chapter list moved to; any verse going up clears it.
  const [moved, setMoved] = useState<{ book: number; chapter: number; from: Selection | null } | null>(null);
  const selectedSlide = selection ? (selection.slides[selection.index] ?? null) : null;
  const onAir = isLive && !cleared ? selectedSlide : null;
  const [query, setQuery] = useState("");
  const searchBox = useRef<HTMLInputElement>(null);
  const screen = useRef<ScreenSender | null>(null);
  // Both consoles hear the service; only the one on the screen acts by
  // itself. Not live here while Song Lyrics or Slides (or another computer)
  // has the screen: verses heard are cards, nothing moves in the preview.
  // (Not live with nothing else up: Auto still fills the preview, and says so.)
  const actsAlone = () => liveRef.current || !screenHeldByOther(screen.current);
  // What auto mode last put up, by key, as the screen has it now.
  const shownRef = useRef<{ key: string; ref: VerseRef } | null>(null);
  // The member card's QR code, when it's on screen from this console (member-card.tsx).
  const qrBefore = useRef<{ live: boolean } | null>(null);
  const goLiveRef = useRef<(on: boolean) => void>(() => {});
  const takeQr = useCallback((slide: Slide) => {
    qrBefore.current ??= { live: liveRef.current };
    liveRef.current = true;
    setIsLive(true);
    void screen.current?.show(slide);
    setCleared(false);
    shownRef.current = null;
    setPointUp(null);
  }, []);
  const giveQr = useCallback(() => {
    const before = qrBefore.current;
    qrBefore.current = null;
    if (before) goLiveRef.current(before.live);
  }, []);
  const { qr, drop: dropQr } = useMemberQr(active, takeQr, giveQr);
  // Something else going up: the code is off, and isn't put back.
  const leaveQr = useCallback(() => {
    qrBefore.current = null;
    dropQr();
  }, [dropQr]);

  // The hook reports detections the instant they're heard; auto mode (below)
  // installs the real handler once showRef exists.
  const heardRef = useRef<HeardHandler | null>(null);
  const onHeard = useCallback<HeardHandler>((d, t, f, lag) => heardRef.current?.(d, t, f, lag), []);
  // "Next verse" / "previous verse" spoken, acted on while Auto is on.
  const commandRef = useRef<((cmd: VoiceCommand) => void) | null>(null);
  const onCommand = useCallback((cmd: VoiceCommand) => commandRef.current?.(cmd), []);
  // Everything heard, for translations named aloud ("…in the KJV").
  const textRef = useRef<((text: string) => void) | null>(null);
  // …and to tell whether the verse on screen is being read.
  const readRef = useRef<((text: string) => void) | null>(null);
  // The verse that came off by itself (take-down, not Esc), for bringing it
  // back when the preacher asks for it: "look at the screen", "where is it?".
  const takenDown = useRef<{ at: number; sel: Selection | null } | null>(null);
  const backRef = useRef<((text: string) => void) | null>(null);
  // …and for "what does this word mean in the Hebrew?".
  const wordRef = useRef<((text: string) => void) | null>(null);
  // …and to move a range read along on to its next verse.
  const alongRef = useRef<((text: string) => void) | null>(null);
  // …and for points the preacher numbers out loud ("Pillar number one…").
  const pointRef = useRef<((text: string) => void) | null>(null);
  /** The last couple of minutes' words, for the AI to read a point in context. */
  const recentWords = useRef<string[]>([]);
  /** The last finished line, for following a reading across lines ("…in the sight" | "of God."). */
  const lastLine = useRef("");
  /** The finished line before the last, for what a passage named in the last one is for. */
  const lineBefore = useRef("");
  /** Whether the service is in prayer (lib/live/prayer.ts): verses heard then stay cards. */
  const prayerWatch = useRef(new PrayerWatch());
  const isPraying = useCallback(() => prayerWatch.current.praying(Date.now()), []);
  /** The sermon as it's understood so far (lib/live/sermon-context.ts): its points, their scriptures, stories, the close. */
  const sermon = useRef(new SermonContext());
  /** Changes when the outline does, for what the points list shows of it. */
  const [outline, setOutline] = useState<SermonState | null>(null);
  const outlineChanged = useCallback(() => setOutline(sermon.current.state()), []);
  const [praying, setPraying] = useState(false);
  // The prayer label goes once the prayer is over, even with nothing more heard.
  useEffect(() => {
    if (!praying) return;
    const t = setInterval(() => setPraying(prayerWatch.current.praying(Date.now())), Math.min(5000, PRAYER_HOLD_MS));
    return () => clearInterval(t);
  }, [praying]);
  const onText = useCallback((text: string, final: boolean, lagMs = 0) => {
    // Words from a while ago (sent after the connection came back, LATE_MS): the
    // reading has moved on, so they don't move the screen through it.
    const late = lagMs > LATE_MS;
    // The reading goes on across the transcriber's lines: a line can start on the verse's second-to-last word.
    if (!late) alongRef.current?.(`${lastLine.current} ${text}`);
    if (final) {
      lineBefore.current = lastLine.current;
      lastLine.current = text;
    }
    if (final && !late) {
      prayerWatch.current.hear(text, Date.now());
      setPraying(prayerWatch.current.praying(Date.now()));
    }
    if (final) {
      recentWords.current = [...recentWords.current, ...text.split(/\s+/).filter(Boolean)].slice(-200);
      pointRef.current?.(text);
      // The sermon's outline, after the tracker (it heard this line with the outline as it was before it).
      const now = Date.now();
      sermon.current.praying(prayerWatch.current.praying(now), now);
      sermon.current.heard(text, now);
    }
    textRef.current?.(text);
    readRef.current?.(text);
    if (!late) backRef.current?.(text);
    wordRef.current?.(text);
  }, []);
  // The last verse on screen, so a passage read aloud is followed from it.
  const currentVerse = useCallback(() => {
    const sel = selectionRef.current;
    if (!sel) return null;
    const lines = sel.slides[sel.index]?.lines ?? [];
    return { book: sel.ref.book, chapter: sel.ref.chapter, verse: lines[lines.length - 1]?.verse ?? sel.ref.verseStart ?? 1 };
  }, []);
  // The chapters on screen lately, so a reading that goes back to one of
  // them (the sermon's text, after a verse quoted from elsewhere) is
  // followed there and not mistaken for the chapter up now.
  const recentRef = useRef<{ book: number; chapter: number; at: number }[]>([]);
  const recentPassages = useCallback(() => {
    const since = Date.now() - RECENT_PASSAGE_MS;
    recentRef.current = recentRef.current.filter((r) => r.at >= since);
    return recentRef.current.map(({ book, chapter }) => ({ book, chapter }));
  }, []);
  // The day's scriptures, entered before the service (lib/scripture/plan.ts):
  // expected by the transcriber, clear when referred to or read, and buttons.
  const plan = useScripturePlan(churchId, userId);
  // Each with the translation chosen for it, if one was: a reference to it shows in that one.
  const plannedList = useMemo(() => (bible ? readPlanned(plan.refs, shapeOf(bible)) : []), [bible, plan.refs]);
  const planRefs = useMemo(() => plannedList.map((p) => p.ref), [plannedList]);
  const planRef = useRef<VerseRef[]>([]);
  const plannedListRef = useRef<Planned[]>([]);
  useEffect(() => {
    planRef.current = planRefs;
    plannedListRef.current = plannedList;
  }, [planRefs, plannedList]);
  const planned = useCallback(() => planRef.current, []);
  const plannedTranslations = useCallback(() => plannedListRef.current, []);
  const session = useCallback((): SessionRequest => ({ mode: "sermon", keyterms: bible ? planKeyterms(planRef.current, bible) : [] }), [bible]);
  // The KJV from the church's own list, wherever it's stored, for recognising verses read in another translation.
  const kjvInfo = useMemo(() => translations.find((t) => t.id === "kjv"), [translations]);
  // Translations a verse may be quoted in, listened for as well as the one up:
  // the KJV (most quoted from memory), this person's starred ones, the church's own.
  // The translations chosen for the day's scriptures come first: loaded, so a
  // planned verse can be shown in its own, and listened for when it's read.
  const plannedIds = useMemo(() => [...new Set(plannedList.map((p) => p.translation).filter((t): t is string => !!t))].join(","), [plannedList]);
  const quoteIn = useMemo(
    () =>
      [...(plannedIds ? plannedIds.split(",") : []).map((id) => translations.find((t) => t.id === id)), kjvInfo, ...initialStars.map((id) => translations.find((t) => t.id === id)), translations.find((t) => t.id === translationId)].filter(
        (t): t is TranslationInfo => !!t,
      ),
    [plannedIds, kjvInfo, initialStars, translations, translationId],
  );
  const live = useLiveService({ churchId, userId, bible, silenceEndMinutes, onHeard, onCommand, onText, currentVerse, recentPassages, praying: isPraying, planned, plannedTranslations, session, quoteIn, name: "/scriptures", ready: !!bible });
  // Not started yet: the Design button sits on the mic row (below the preview once started).
  const notStarted = live.phase === "idle" || live.phase === "starting";
  const backLive = useLiveAfterReload("/scriptures", isLive, live.reconnected);
  useEffect(() => {
    if (!backLive || screen.current?.otherOnScreen()) return;
    liveRef.current = true;
    setIsLive(true);
  }, [backLive]);
  const { setContext, context } = live;

  // ---- Translation ----------------------------------------------------------
  // The church's default (Settings), unless this computer has picked another.
  const [translation, setTranslation] = useState(translationId);
  // The translation whose text is loaded (or failed to): switching until it's the one chosen.
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const switching = loadedFor !== translation;
  useEffect(() => {
    try {
      const saved = localStorage.getItem(TRANSLATION_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- this computer's choice, known only in the browser
      if (saved && translations.some((t) => t.id === saved)) setTranslation(saved);
    } catch {}
  }, [translations]);
  // Locked (Free's service time used, ../../upgrade.tsx): no Bible is downloaded.
  const { locked } = useUpgrade();
  // For the loader shown while the console opens (../console-loader.tsx).
  useLoaded("/scriptures", "bible", !!bible || locked);
  // A translation that can't be loaded yet (not kept on this computer, and
  // no internet) is never an error: the console stays on the Bible it has.
  // With none at all yet, it uses any Bible this computer keeps (the
  // built-in KJV first), and moves to the church's own once that arrives,
  // if nothing is up. Only a computer that has never had a Bible and has no
  // internet waits, trying again quietly.
  const bibleNow = useRef<Translation | null>(null);
  useEffect(() => {
    bibleNow.current = bible;
  }, [bible]);
  /** The short name of a translation asked for that isn't on this computer yet. */
  const [unavailable, setUnavailable] = useState<string | null>(null);
  /** The translation wanted while another stands in for it. */
  const [standIn, setStandIn] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (locked) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wanted = findTranslation(translations, translation);
    loadTranslation(wanted).then(
      (b) => {
        if (cancelled) return;
        setBible(b);
        setLoadedFor(translation);
      },
      async () => {
        if (cancelled) return;
        const have = bibleNow.current;
        if (have) {
          // Stay on the one in use; the background download carries on.
          setUnavailable(wanted.short);
          setLoadedFor(have.id);
          setTranslation(have.id);
          return;
        }
        for (const info of [kjvInfo, ...translations]) {
          if (!info || info.id === wanted.id) continue;
          const b = await loadTranslation(info).catch(() => null);
          if (cancelled) return;
          if (b) {
            setStandIn(wanted.id);
            setBible(b);
            setLoadedFor(info.id);
            setTranslation(info.id);
            return;
          }
        }
        timer = setTimeout(() => setRetry((n) => n + 1), 15_000);
      },
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [translation, translations, locked, retry, kjvInfo]);
  // Standing in for the church's own translation: move to it once it's here, while nothing is up.
  useEffect(() => {
    if (!standIn) return;
    const info = translations.find((t) => t.id === standIn);
    if (!info) return;
    let cancelled = false;
    const timer = setInterval(() => {
      if (selectionRef.current) return;
      void loadTranslation(info).then(
        () => {
          if (cancelled) return;
          setStandIn(null);
          setTranslation(info.id);
        },
        () => {},
      );
    }, 30_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [standIn, translations]);
  // Every translation the church can pick, fetched into the offline store
  // in the background, so "give me the TPT" mid-sermon is a switch and not
  // a download. Only the likely ones, so a church with many translations
  // doesn't fill the computer or slow the console: this person's starred
  // ones, then the first 10 in the order the admin set. Anything else loads
  // when it's first asked for, and stays. One at a time; each is downloaded
  // once per computer, after that it's already there.
  // Stars: per user, saved to their account so they follow them to any computer.
  const [stars, setStars] = useState<ReadonlySet<string>>(() => new Set(initialStars));
  /** How many of the admin's list are fetched ahead, besides the starred ones. */
  const WARM_FIRST = 10;
  const warmed = useRef(false);
  useEffect(() => {
    if (!bible || warmed.current || typeof navigator !== "undefined" && !navigator.onLine) return;
    warmed.current = true;
    let live = true;
    const run = async () => {
      // The list arrives in the admin's order (hidden ones left out).
      const ids = [...stars, translationId, ...translations.slice(0, WARM_FIRST).map((t) => t.id)].filter((id, i, all) => id !== bible.id && all.indexOf(id) === i);
      for (const id of ids) {
        const info = translations.find((t) => t.id === id);
        if (!info || !live) continue;
        if (!navigator.onLine) return;
        await warmTranslation(info).catch(() => {});
        // Further apart while a service is being listened to.
        await new Promise((r) => setTimeout(r, isListening() ? 5000 : 500));
      }
      // And the Hebrew and Greek for word study, so it works offline too.
      if (live && navigator.onLine) await warmWordStudy().catch(() => {});
    };
    const t = setTimeout(() => void run(), 3000);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // Once, after the first Bible is up: the lists at that moment are what counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bible]);
  const pickerList = useMemo(() => starredFirst(translations, stars), [translations, stars]);
  const toggleStar = useCallback(
    async (id: string) => {
      const on = !stars.has(id);
      const flip = (add: boolean) =>
        setStars((s) => {
          const next = new Set(s);
          if (add) next.add(id);
          else next.delete(id);
          return next;
        });
      flip(on);
      const table = supabaseBrowser().from("translation_stars");
      const { error } = on ? await table.insert({ user_id: userId, translation_id: id }) : await table.delete().eq("user_id", userId).eq("translation_id", id);
      if (error) flip(!on);
    },
    [stars, userId],
  );
  const chooseTranslation = useCallback((id: string) => {
    setUnavailable(null);
    setStandIn(null);
    setTranslation(id);
    try {
      localStorage.setItem(TRANSLATION_KEY, id);
    } catch {}
  }, []);

  // The output link's token. Follows "Replace link" in Settings straight away
  // when that happens in this browser.
  const [token, setToken] = useState(screenToken);
  const [display, setDisplay] = useState(initialDisplay);
  const [takeDown, setTakeDown] = useState(initialTakeDown);
  // Saved in Settings, here or on another computer: used straight away.
  const onMessage = useCallback(
    (m: ConsoleMessage) => {
      if (m?.type === "screen-token" && m.token) setToken(m.token);
      else if (m?.type === "display") setDisplay((d) => sameDisplay(d, cleanDisplay(m.display)));
      else if (m?.type === "settings") {
        setTakeDown(cleanTakeDown(m));
        if (m.translation) chooseTranslation(m.translation);
      }
    },
    [chooseTranslation],
  );
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const bc = new BroadcastChannel(CONSOLE_CHANNEL);
    bc.onmessage = (e: MessageEvent<ConsoleMessage>) => onMessage(e.data);
    return () => bc.close();
  }, [onMessage]);

  useEffect(() => {
    if (!token) return;
    const s = new ScreenSender(supabaseBrowser(), churchId, token);
    s.onMessage = onMessage;
    screen.current = s;
    return () => s.close();
  }, [churchId, token, onMessage]);

  // Live went off because another computer took the screen.
  const [elsewhere, setElsewhere] = useState(false);
  /** Live went off here because something else took the screen: told in a pill. */
  const [takenFrom, setTakenFrom] = useState<TakenFrom | null>(null);
  // Live stays on while another console is open (Auto keeps following the
  // sermon), until another console puts something on the screen: then this
  // one's Live goes off, so it can't knock that off again.
  useEffect(() => {
    const onTaken = (e: Event) => {
      const by = (e as CustomEvent).detail;
      if (by === screen.current) return;
      // Only when it was live here and another computer took it: then say so,
      // plainly (../live-taken.tsx). Another console on this computer was the
      // operator's own move: nothing to tell them.
      if (liveRef.current && by === TAKEN_ELSEWHERE) setTakenFrom("computer");
      liveRef.current = false;
      setIsLive(false);
      setElsewhere(by === TAKEN_ELSEWHERE);
    };
    window.addEventListener(SCREEN_TAKEN, onTaken);
    return () => window.removeEventListener(SCREEN_TAKEN, onTaken);
  }, []);

  // Every slide goes out in the scripture look. When the look changes, the
  // verse on screen is sent again so the projector shows it straight away.
  const shownDisplay = useRef(display);
  useEffect(() => {
    if (!screen.current) return;
    screen.current.theme = display.scripture;
    if (shownDisplay.current === display) return;
    shownDisplay.current = display;
    const sel = selectionRef.current;
    const slide = sel?.slides[sel.index];
    if (liveRef.current && slide) void (clearedRef.current ? screen.current.clearWords() : screen.current.show(slide));
  }, [display, token]);

  // ---- Present on projector -----------------------------------------------
  const [presenting, setPresenting] = useState(false);
  const [presentBlocked, setPresentBlocked] = useState(false);
  async function present() {
    if (!outputUrl) return;
    if (!liveRef.current) {
      // Another computer projecting: ask about that; Cancel still opens the
      // projector, showing what they have up.
      if (screen.current?.otherOnScreen()) await liveOn();
      else if (await askToGoLive("verses")) goLive(true);
    }
    setPresenting(true);
    setPresentBlocked(false);
    const result = await presentOnProjector(outputUrl);
    setPresenting(false);
    setPresentBlocked(result === "blocked");
    syncProjector();
  }
  const [projectorOpen, syncProjector, projectorFull] = useProjectorOpen();
  function stopPresenting() {
    closeProjector();
    syncProjector();
  }

  // Empty on the server, which doesn't know the address (lib/use-origin.ts).
  const origin = useOrigin();
  const outputUrl = token && origin ? `${origin}/screen/${token}` : "";

  // ---- Putting verses on screen -------------------------------------------

  // The same verse put up again within seconds (a second click, Auto and a
  // click together) is one showing, not three lines in History.
  const lastLogged = useRef({ key: "", at: 0 });
  // Speech to screen for the verse Auto is putting up now, saved with it (migration 0062).
  const toScreenMs = useRef<number | null>(null);
  const logShown = useCallback(
    (slide: Slide, ref: VerseRef, source: ShowSource, s?: Suggestion) => {
      // History lists verses; a word from one isn't another verse.
      if (!live.serviceId || !bible || slide.kind === "word") return;
      const key = `${slide.label}|${bible.id}`;
      if (lastLogged.current.key === key && Date.now() - lastLogged.current.at < 15_000) return;
      lastLogged.current = { key, at: Date.now() };
      // Stored in this browser first and sent when the connection allows, so
      // verses shown during an outage still reach the service history.
      outbox(supabaseBrowser()).add("verses_shown", {
        client_id: crypto.randomUUID(),
        shown_at: new Date().toISOString(),
        service_id: live.serviceId,
        church_id: churchId,
        label: slide.label,
        book: ref.book,
        chapter: ref.chapter,
        verse_start: slide.lines[0].verse,
        verse_end: slide.lines[slide.lines.length - 1].verse,
        translation: bible.id,
        source,
        to_screen_ms: toScreenMs.current,
        confidence: s?.confidence ?? null,
        segment_seq: s?.seq ?? null,
        char_start: s?.start ?? null,
        char_end: s?.end ?? null,
      });
    },
    [live.serviceId, bible, churchId],
  );

  // The selection before this one, for going back to it (Backspace): a
  // preacher returns to the text all through the sermon.
  const previousRef = useRef<Selection | null>(null);
  const [previous, setPrevious] = useState<Selection | null>(null);
  // When the operator last put a verse up by hand (searched or stepped):
  // following the reading by its words holds off for a moment, so the two
  // don't take turns (Habitat, 2026-11-15: seven changes in a minute over
  // Matthew 18:1-4). A reference said aloud still goes up at once.
  const handAt = useRef(0);
  // ---- What Auto did, kept with the service (auto_decisions, migration 0081) --
  // For the daily service report: what went up, what was held back and why,
  // what was heard while Auto or Live was off, and what the operator put
  // right soon after. Through the outbox, like verses shown.
  const serviceIdRef = useRef(live.serviceId);
  useEffect(() => {
    serviceIdRef.current = live.serviceId;
  }, [live.serviceId]);
  const decided = useRef(new Map<string, number>());
  const heardLine = useRef("");
  const logDecision = useCallback(
    (ref: string, outcome: "shown" | "preview" | "held" | "card" | "auto_off" | "corrected" | "wrong", more: { kind?: string; confidence?: number; reason?: string } = {}) => {
      const serviceId = serviceIdRef.current;
      if (!serviceId) return;
      // The same thing again from the next lines: once in a while is enough.
      const key = `${ref}|${outcome}|${more.reason ?? ""}`;
      const now = Date.now();
      if (now - (decided.current.get(key) ?? 0) < DECIDED_AGAIN_MS) return;
      decided.current.set(key, now);
      if (decided.current.size > 200) decided.current.delete(decided.current.keys().next().value!);
      const row = {
        client_id: crypto.randomUUID(),
        at: new Date(now).toISOString(),
        service_id: serviceId,
        church_id: churchId,
        ref: ref.slice(0, 60),
        kind: more.kind?.slice(0, 20) ?? null,
        confidence: more.confidence ?? null,
        outcome,
        reason: more.reason?.slice(0, 60) ?? null,
        heard: heardLine.current.slice(-300) || null,
      };
      // After whatever is going to the screen right now: keeping the record never delays it.
      setTimeout(() => outbox(supabaseBrowser()).add("auto_decisions", row), 0);
    },
    [churchId],
  );
  /** Auto's last pick on the screen: replaced or cleared by the operator soon after, it's a correction. */
  const lastAuto = useRef<{ key: string; label: string; at: number; kind?: Detection["kind"] } | null>(null);
  /** The operator's quick take-downs of recognised verses: two, and they stay cards (lib/live/auto-show.ts). */
  const takeDowns = useRef(new TakeDowns());
  /** A card clicked: the operator's choice, though it goes up as "detected". */
  const byOperator = useRef(false);
  /** A verse Auto put in the preview while Live was off: the operator is told. */
  /** A verse heard with Live off here; `ref` when it isn't in the preview (another console had the screen). */
  const [heardOff, setHeardOff] = useState<{ label: string; ref: VerseRef | null } | null>(null);

  const putUp = useCallback(
    (sel: Selection, source: ShowSource, s?: Suggestion) => {
      const slide = sel.slides[sel.index];
      if (!slide) return;
      if (source !== "detected") handAt.current = Date.now();
      // The operator replacing Auto's pick soon after: it was wrong.
      const auto0 = lastAuto.current;
      // (The same verse picked again, or the passage narrowed to its first verse, isn't a correction: at
      // SOGIZ on 2026-11-29, Acts 19:2 picked again counted as a take-down, and with the next one Auto stopped
      // putting quotes up for the rest of the service; the operator then put four up by hand.)
      if (auto0 && (source !== "detected" || byOperator.current) && Date.now() - auto0.at < CORRECTED_MS && !sameStart(refKey(sel.ref), auto0.key)) {
        logDecision(auto0.label, "corrected", { reason: formatRef(sel.ref) });
        takeDowns.current.record(serviceIdRef.current, auto0.kind, Date.now() - auto0.at);
        lastAuto.current = null;
      }
      const was = selectionRef.current;
      if (was && refKey(was.ref) !== refKey(sel.ref)) {
        previousRef.current = was;
        setPrevious(was);
      }
      // A verse picked after the point: the verse is the preview now.
      setPointNext(null);
      if (liveRef.current) {
        // The screen first: the broadcast leaves before React re-renders here.
        void screen.current?.show(slide);
        setPointUp(null);
        leaveQr();
        markCleared(false);
        // Put back by hand soon after it came off by itself: it came off too early, so it stays up now.
        const off = takenDown.current;
        const putBack = source !== "detected" && !!off && Date.now() - off.at < PUT_BACK_MS && off.sel?.slides[off.sel.index]?.label === slide.label;
        wentUp(slide);
        if (putBack) {
          takenDown.current = null;
          setKept(true);
        }
        shownRef.current = { key: shownKey(sel, slide), ref: sel.ref };
        // A range read along goes into History once, as the range, not a
        // line per verse as the reading moves through it.
        if (!sel.oneByOne) logShown(slide, sel.ref, source, s);
        else if (!(was?.oneByOne && refKey(was.ref) === refKey(sel.ref)))
          logShown({ ...slide, label: formatRef(sel.ref), lines: [{ verse: sel.ref.verseStart ?? 1, text: "" }, { verse: sel.ref.verseEnd ?? sel.ref.verseStart ?? 1, text: "" }] }, sel.ref, source, s);
      }
      selectionRef.current = sel;
      setSelection(sel);
      setMoved(null);
      // Follow-ups like "verse 17" now mean this chapter.
      setContext({ book: sel.ref.book, chapter: sel.ref.chapter });
      const { book, chapter } = sel.ref;
      recentRef.current = [{ book, chapter, at: Date.now() }, ...recentRef.current.filter((r) => r.book !== book || r.chapter !== chapter)].slice(0, 6);
    },
    [logShown, setContext, markCleared, wentUp, leaveQr, setPointNext, logDecision],
  );

  const showRef = useCallback(
    // False when it let the reference pass (see the range read along below).
    (ref: VerseRef, source: ShowSource, s?: Suggestion): boolean => {
      if (!bible) return false;
      // Quoted word for word in another translation: shown in it, and the console moves to it.
      const quoted = s?.translation && s.translation !== bible.id ? live.quoteBible(s.translation) : null;
      if (quoted) {
        const r = ref.verseStart === undefined ? { ...ref, verseStart: 1 } : ref;
        // A verse of the passage being read along: the passage, in that wording, at that verse.
        const cur = selectionRef.current;
        const inRange =
          !!cur?.oneByOne && cur.ref.book === r.book && cur.ref.chapter === r.chapter && (cur.ref.verseStart ?? 0) <= r.verseStart! && r.verseStart! <= (cur.ref.verseEnd ?? 0);
        const slides = inRange ? slidesFor(quoted, cur!.ref, true) : slidesFor(quoted, r, false);
        if (!slides.length) return false;
        const at = inRange ? Math.max(0, slideForVerse(slides, r.verseStart!)) : 0;
        putUp(inRange ? { ref: cur!.ref, slides, index: at, oneByOne: true } : { ref: r, slides, index: 0 }, source, s);
        setTranslation(quoted.id);
        return true;
      }
      // A chapter on its own opens at verse 1, as a reading: followed verse by
      // verse as it's read ("Psalm one thirty six", then read aloud, at Hope
      // Nation, 2026-11-15).
      const r = ref.verseStart === undefined ? { ...ref, verseStart: 1, verseEnd: Math.max(1, shapeOf(bible).verses(ref.book, ref.chapter)) } : ref;
      // A verse of the range being read along (found from its words, or
      // "verse 14"): that verse's slide in the range, so the range carries on.
      const cur = selectionRef.current;
      const sameChapter = !!cur && cur.ref.book === r.book && cur.ref.chapter === r.chapter;
      if (cur?.oneByOne && sameChapter && (r.verseEnd ?? r.verseStart) === r.verseStart) {
        const at = slideForVerse(cur.slides, r.verseStart!);
        if (at >= 0) {
          // Recognised from its words, a verse only moves the range on: the
          // end of the line just read can still be matching the one before.
          if (s?.kind === "quote" && at < cur.index) return false;
          if (at !== cur.index) putUp({ ...cur, index: at }, source, s);
          return true;
        }
      }
      // A range named always goes up a verse at a time, followed as it's read.
      const oneByOne = r.verseEnd !== undefined && r.verseStart !== undefined && r.verseEnd > r.verseStart;
      const slides = slidesFor(bible, r, oneByOne);
      // Widened ("13 to 15", then "to 17") while being read: it stays on the verse up now.
      const upNow = cur?.slides[cur.index];
      const verseUp = upNow ? (upNow.at ?? upNow.lines[0]?.verse) : undefined;
      const widened = oneByOne && sameChapter && cur!.ref.verseStart === r.verseStart && verseUp !== undefined;
      const from = widened ? Math.max(0, slideForVerse(slides, verseUp)) : 0;
      if (!slides.length) return false;
      putUp({ ref: r, slides, index: from, oneByOne }, source, s);
      return true;
    },
    [bible, putUp, live],
  );

  // Stable across renders so memoised cards don't re-render on every partial.
  const showRefLatest = useRef(showRef);

  // ---- Sermon points --------------------------------------------------------
  // The point the preacher has just numbered out loud, as a card with a short
  // title from the AI (api/sermons/point). Every point of the sermon stays in
  // a list at the top of Heard references, in the order heard, and any of them
  // can be put on screen again. A point only shows once the AI has a title, so
  // what turns out not to be a point (an aside, a story) never appears.
  const [points, setPoints] = useState<SermonPoint[]>([]);
  const pointsRef = useRef<SermonPoint[]>([]);
  /** Every point titled this service, for the AI to keep the wording consistent. */
  const titled = useRef<string[]>([]);
  const tracker = useRef<PointTracker | null>(null);
  // Put up by the point tracker's callback (set below, once showPoint exists).
  const showPointRef = useRef<(p: SermonPoint, how: PointShownHow) => void>(() => {});
  // Every point heard, its title, and what was done with it are kept with the
  // service (sermon_point_events), for its History page and for checking how
  // well points are heard. Through the outbox, like verses shown.
  const logPoint = useCallback(
    (kind: "heard" | "titled" | "shown" | "edited" | "added" | "dismissed" | "taken_back", label: string, more: { strong?: boolean; heard?: string; title?: string | null; sure?: boolean; why?: string; how?: string } = {}) => {
      const serviceId = serviceIdRef.current;
      if (!serviceId) return;
      outbox(supabaseBrowser()).add("sermon_point_events", {
        client_id: crypto.randomUUID(),
        at: new Date().toISOString(),
        service_id: serviceId,
        church_id: churchId,
        kind,
        label: label.slice(0, 40),
        strong: more.strong ?? null,
        heard: more.heard?.slice(0, 1500) ?? null,
        title: more.title?.slice(0, 120) ?? null,
        sure: more.sure ?? null,
        why: more.why?.slice(0, 40) ?? null,
        how: more.how?.slice(0, 20) ?? null,
      });
    },
    [churchId],
  );
  const logPointRef = useRef(logPoint);
  useEffect(() => {
    logPointRef.current = logPoint;
  }, [logPoint]);
  useEffect(() => {
    const change = (f: (list: SermonPoint[]) => SermonPoint[]) => {
      pointsRef.current = f(pointsRef.current);
      setPoints(pointsRef.current);
    };
    const t = new PointTracker(
      (p) => {
        const earlier = titled.current;
        logPointRef.current("heard", p.label, { strong: p.strong, heard: p.text });
        const heardAt = p.at ?? Date.now();
        sermon.current.point({ label: p.label, number: p.number, restart: p.restart }, heardAt);
        outlineChanged();
        // What came just before the signpost, and the verse up, for the AI to read the point by.
        const all = recentWords.current.join(" ");
        const at = all.lastIndexOf(p.text.slice(0, 40));
        const before = at > 0 ? all.slice(Math.max(0, at - 500), at).trim() : "";
        const up = shownRef.current && selectionRef.current?.slides[selectionRef.current.index];
        const verse = up ? `${up.label}: ${up.lines.map((l) => l.text).join(" ")}`.slice(0, 400) : "";
        // The verse it came with, for the list of all points: one put up in the last few minutes.
        const scripture = up && !up.kind && Date.now() - onScreen.current.since < POINT_SCRIPTURE_MS ? up.label.replace(/\s*\(\d+\/\d+\)$/, "") : "";
        void (async () => {
          const asked = Date.now();
          const res = await fetch("/api/sermons/point", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ label: p.label, text: p.text, earlier, before, verse, overview: !!p.overview, announced: p.announced, question: p.question }),
          }).catch(() => null);
          const data = (await res?.json().catch(() => null)) as { title?: string | null; sure?: boolean; why?: string; points?: string[] } | null;
          if (!data?.title) {
            // Never lost: the point as heard waits on its row, with why the AI
            // gave no title, for the operator to check and show. Never up by itself.
            const why = !res
              ? "No connection"
              : data?.why === "not-a-point"
                ? "AI said it isn't a point"
                : res.ok
                  ? "AI gave no title"
                  : Date.now() - asked > 14_000
                    ? "AI took too long"
                    : "AI couldn't be reached";
            logPointRef.current("titled", p.label, { title: null, sure: false, why });
            const heard = pointWords(p.said);
            if (!heard) return;
            const untitled: SermonPoint = { label: p.label, title: heard, untitled: why, heardAt, ...(scripture && { scripture }) };
            change((list) => (list.some((x) => x.label === untitled.label) ? list.map((x) => (x.label === untitled.label && !x.byHand ? { ...untitled, heardAt: x.heardAt ?? heardAt } : x)) : [...list, untitled]));
            return;
          }
          // A new set of points, confirmed as a point: the earlier ones were the last speaker's.
          if (p.restart) {
            change(() => []);
            titled.current = [];
          }
          // Named in one breath: one card and one slide for them all ("Points 1–3").
          const named = data.points && data.points.length >= 2 ? data.points.map((title, i) => ({ label: `${p.series[0].toUpperCase()}${p.series.slice(1)} ${p.number + i}`, title })) : null;
          logPointRef.current("titled", p.label, { title: named ? named.map((x) => x.title).join(POINTS_JOIN) : data.title, sure: !!data.sure, strong: p.strong });
          titled.current = [...titled.current, ...(named ? named.map((x) => `${x.label}: ${x.title}`) : [`${p.label}: ${data.title}`])].slice(-12);
          // Auto: a title the AI is sure of, every word as heard, goes up,
          // unless a verse is being read right now. Points come in order
          // ("Number one", then "the second thing…"); a plain "first thing"
          // after a set of points, which may be a new set or may be an aside,
          // waits for the operator. With Live off it waits in the preview, for
          // Live to put it up.
          const auto = autoRef.current;
          const goes = auto && !!data.sure && (p.strong || !p.restart);
          const reading = Date.now() - onScreen.current.readAt <= POINT_AFTER_READING_MS;
          const waiting = !auto
            ? undefined
            : !data.sure
              ? "Check the words, then show it"
              : !goes
                ? "First point of a new set. Show it if you want it up"
                : liveRef.current && reading
                  ? "Held while a verse was read. Show it when ready"
                  : undefined;
          const point: SermonPoint = named
            ? { label: `${p.series[0].toUpperCase()}${p.series.slice(1)}s ${p.number}–${p.number + named.length - 1}`, title: named.map((x) => x.title).join(POINTS_JOIN), points: named, heardAt, ...(waiting && { waiting }), ...(scripture && { scripture }) }
            : { label: p.label, title: data.title, heardAt, ...(waiting && { waiting }), ...(scripture && { scripture }) };
          // Every point of the sermon, in the order heard; one said again replaces its title
          // (not one the operator added or edited: theirs stands, and isn't put up over).
          const mine = pointsRef.current.find((x) => x.label === point.label && x.byHand);
          if (mine) return;
          sermon.current.titled(p.label, point.title);
          outlineChanged();
          change((list) => (list.some((x) => x.label === point.label) ? list.map((x) => (x.label === point.label ? { ...point, heardAt: x.heardAt ?? heardAt } : x)) : [...list, point]));
          if (!goes) return;
          if (!liveRef.current) setPointNext(point);
          else if (!reading) showPointRef.current(point, "auto");
        })();
      },
      (label) => {
        logPointRef.current("taken_back", label);
        change((list) => list.filter((x) => x.label !== label || x.byHand));
        sermon.current.dismissed(label);
        outlineChanged();
      },
      // A new set of points (a second speaker) clears the list once its first is titled (p.restart, above).
      () => {
        sermon.current.newSet(Date.now());
        outlineChanged();
      },
      // An item of a list passed over: a sub-point of the point being preached, or a recap.
      (kind, _n, text) => {
        sermon.current.side(kind, text, Date.now());
        outlineChanged();
      },
      // A short set taken back: it was the point's sub-points ("Number one, is the delay…?" inside point 3).
      (labels) => {
        for (const l of labels) logPointRef.current("taken_back", l);
        change((list) => list.filter((x) => !labels.includes(x.label) || x.byHand));
        sermon.current.resume(labels, Date.now());
        outlineChanged();
      },
    );
    tracker.current = t;
    // The tracker hears with the sermon's context: in prayer, in a story, or after the close.
    pointRef.current = (text) => {
      const now = Date.now();
      const st = sermon.current.state();
      t.heard(text, now, { praying: prayerWatch.current.praying(now), story: st.activity === "illustration", closed: st.conclusionAt !== null });
    };
    const tick = setInterval(() => t.tick(Date.now()), 1000);
    return () => {
      clearInterval(tick);
      pointRef.current = null;
    };
  }, [setPointNext, outlineChanged]);
  // A new service starts with no points.
  useEffect(() => {
    tracker.current?.reset();
    sermon.current.reset();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a new service, known only from the live service
    setOutline(null);
    pointsRef.current = [];
    titled.current = [];
    setPoints([]);
    setPointUp(null);
  }, [live.serviceId]);
  // The outline kept with the service (services.outline), for the summary, History and the Companion:
  // every minute while it changes, and once more as the service ends. Through the outbox, so offline is fine.
  const savedOutline = useRef("");
  useEffect(() => {
    const id = live.serviceId;
    if (!id) return;
    const save = () => {
      const o = sermon.current.outline();
      if (!o.points.length && !o.scriptures.length) return;
      const json = JSON.stringify(o);
      if (json === savedOutline.current || json.length > 90_000) return;
      savedOutline.current = json;
      outbox(supabaseBrowser()).updateService(id, { outline: o });
    };
    const t = setInterval(save, 60_000);
    return () => {
      clearInterval(t);
      save();
      savedOutline.current = "";
    };
  }, [live.serviceId]);
  const showPoint = (p: SermonPoint, how: PointShownHow = "operator") => {
    if (!liveRef.current) return;
    logPoint("shown", p.label, { title: p.title, how });
    // Shown: no longer waiting.
    if (pointsRef.current.some((x) => x.label === p.label && x.waiting)) {
      pointsRef.current = pointsRef.current.map((x) => {
        if (x.label !== p.label) return x;
        const rest = { ...x };
        delete rest.waiting;
        return rest;
      });
      setPoints(pointsRef.current);
    }
    const slide = pointSlideOf(p);
    void screen.current?.show(slide);
    markCleared(false);
    // Nothing from the Bible is up now, so the next verse heard goes up.
    shownRef.current = null;
    setPointUp(p.label);
    // The take-down timer follows the point like a verse: it stays up while the preacher talks about it.
    wentUp(slide);
  };
  useEffect(() => {
    showPointRef.current = showPoint;
  });
  /**
   * A point's scriptures from the outline (one per chapter, its text first):
   * those heard from its signpost until the next point in the list. Simpler
   * than the outline's own grouping, and better on sermons the context's
   * rules weren't tuned on (30 transcripts, 2026-11-29).
   */
  const scripturesOf = (o: SermonState | null, list: SermonPoint[], label: string): string[] => {
    const from = list.find((x) => x.label === label)?.heardAt;
    if (!o || from === undefined) return [];
    const to = Math.min(...list.map((x) => x.heardAt ?? -1).filter((t) => t > from));
    const uses = scripturesBetween(o, from, to);
    const first = [...uses.filter((u) => u.role === "introduces"), ...uses];
    const seen = new Set<string>();
    return first.filter((u) => !seen.has(`${u.book}:${u.chapter}`) && seen.add(`${u.book}:${u.chapter}`)).map((u) => u.label).slice(0, 4);
  };
  /** The points with the scripture each went with, for the list of all points: the outline's, else the verse up when heard. */
  const withScriptures = (list: SermonPoint[], o: SermonState | null) => list.map((p) => ({ ...p, scripture: scripturesOf(o, list, p.label)[0] ?? p.scripture }));
  // Every point so far, up together as one list (Show all).
  const showAllPoints = () => {
    if (!liveRef.current || !pointsRef.current.length) return;
    logPoint("shown", "All points", { how: "operator" });
    const slide = allPointsSlide(withScriptures(pointsRef.current, sermon.current.state()));
    void screen.current?.show(slide);
    markCleared(false);
    shownRef.current = null;
    setPointUp(ALL_POINTS);
    wentUp(slide);
    // The list stays until the operator moves on: not taken down when the preacher talks of something else.
    setKept(true);
  };
  // Adding a point by hand, or editing one on its card: its label ("Point 4",
  // renamed from "Step 4") and its words. One on screen changes there too.
  // `key`: the point's label before the edit; null while adding a new one.
  const [editingPoint, setEditingPointState] = useState<{ key: string | null; label: string; title: string } | null>(null);
  // Read by savePoint, not the render's copy: Esc, then the box's blur as it goes, mustn't save what was left.
  const editingPointRef = useRef<{ key: string | null; label: string; title: string } | null>(null);
  const setEditingPoint = (e: { key: string | null; label: string; title: string } | null) => {
    editingPointRef.current = e;
    setEditingPointState(e);
  };
  const addPoint = () => setEditingPoint({ key: null, label: nextLabel(pointsRef.current), title: "" });
  /** The operator's order for the list (and Show all): one point moved to another's place. New ones still come in at the end. */
  const movePoint = (from: number, to: number) => {
    const list = [...pointsRef.current];
    if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return;
    const [p] = list.splice(from, 1);
    list.splice(to, 0, p);
    pointsRef.current = list;
    setPoints(list);
  };
  /** The point being dragged, and the one it's over (the line shows where it lands). */
  const [dragging, setDragging] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const savePoint = () => {
    const e = editingPointRef.current;
    setEditingPoint(null);
    const title = e?.title.replace(/\s+/g, " ").trim();
    if (!e || !title) return;
    const was = e.key === null ? undefined : pointsRef.current.find((x) => x.label === e.key);
    if (e.key !== null && !was) return;
    // A label another point has already: this one keeps its own (a new one, the next free).
    const wanted = e.label.replace(/\s+/g, " ").trim().slice(0, 40);
    const clash = (l: string) => pointsRef.current.some((x) => x !== was && x.label.toLowerCase() === l.toLowerCase());
    const label = wanted && !clash(wanted) ? wanted : (was?.label ?? nextLabel(pointsRef.current));
    // A run-through keeps one point per part between the slashes.
    const parts = was?.points ? title.split("/").map((t) => t.trim()).filter(Boolean) : [];
    const edited: SermonPoint = was?.points && parts.length
      ? { label, title: parts.join(POINTS_JOIN), points: parts.map((t, i) => ({ label: was.points![i]?.label ?? `${was.points![0].label.replace(/\d+$/, "")}${Number(was.points![0].label.match(/\d+$/)?.[0] ?? 1) + i}`, title: t })), byHand: true, ...(was.scripture && { scripture: was.scripture }) }
      : { label, title, byHand: true, ...(was?.scripture && { scripture: was.scripture }) };
    pointsRef.current = was ? pointsRef.current.map((x) => (x === was ? edited : x)) : [...pointsRef.current, edited];
    setPoints(pointsRef.current);
    // The AI's memory of the sermon's points, for its wording: this one as it now is.
    const old = was?.label;
    titled.current = old ? titled.current.filter((t) => !t.startsWith(`${old}: `)) : titled.current;
    if (edited.points) for (const x of edited.points) titled.current = [...titled.current.filter((t) => !t.startsWith(`${x.label}: `)), `${x.label}: ${x.title}`];
    else titled.current = [...titled.current, `${label}: ${title}`];
    titled.current = titled.current.slice(-12);
    logPoint(was ? "edited" : "added", label, { title: edited.title, ...(old && old !== label && { why: `was ${old}`.slice(0, 40) }) });
    // The outline follows: a point added here opens from now; an edit renames or retitles it.
    if (old) sermon.current.titled(old, edited.title, old !== label ? label : undefined);
    else {
      sermon.current.point({ label, number: Number(label.match(/(\d+)\s*$/)?.[1] ?? pointsRef.current.length) }, timeNow());
      sermon.current.titled(label, edited.title);
    }
    outlineChanged();
    if (old && pointUp === old) showPoint(edited, "edited");
    else if (pointUp === ALL_POINTS) showAllPoints();
    if (old && pointNextRef.current?.label === old) setPointNext(edited);
  };
  useEffect(() => {
    showRefLatest.current = showRef;
  }, [showRef]);
  const showCard = useCallback((s: Suggestion) => {
    byOperator.current = true;
    // Quote cards put up by hand while Auto keeps them as cards: the church wants them after all (TakeDowns).
    takeDowns.current.shownByHand(serviceIdRef.current, s.kind);
    try {
      return showRefLatest.current(s.ref, "detected", s);
    } finally {
      byOperator.current = false;
    }
  }, []);

  const step = useCallback(
    (dir: 1 | -1) => {
      if (!bible || !selection) return;
      const i = selection.index + dir;
      if (i >= 0 && i < selection.slides.length) {
        putUp({ ...selection, index: i }, "step");
        return;
      }
      // Past the end of this selection: move one verse on, or back.
      const cur = selection.slides[selection.index];
      const edge = dir === 1 ? cur.lines[cur.lines.length - 1].verse : cur.lines[0].verse;
      const next = stepVerse(bible, selection.ref.book, selection.ref.chapter, edge, dir);
      if (!next) return;
      const slides = buildSlides(bible, next);
      putUp({ ref: next, slides, index: dir === 1 ? 0 : slides.length - 1 }, "step");
    },
    [bible, selection, putUp],
  );

  // ---- Word study ----------------------------------------------------------
  // On, the preview's words that have a Hebrew or Greek word behind them
  // (dotted underneath) can be clicked: the word's card goes up like a verse,
  // and Back (Backspace) returns to the verse.
  const [studyOn, setStudyOn] = useState(false);
  const [study, setStudy] = useState<WordStudy | null>(null);
  const [studyError, setStudyError] = useState(false);
  const toggleStudy = useCallback(() => {
    // Off with a word's card up: back to the verse it came from. A church
    // (2026-11-29) turned Words off and the Hebrew stayed on the screen.
    const sel = selectionRef.current;
    if (studyOn && sel?.slides[sel.index]?.kind === "word" && previousRef.current) putUp(previousRef.current, "step");
    setStudyOn(!studyOn);
    setStudyError(false);
    if (!study) loadWordStudy().then(setStudy, () => setStudyError(true));
  }, [study, studyOn, putUp]);
  const showWord = useCallback(
    // `byName`: asked about by its Hebrew or Greek name, not a word of the verse.
    (english: string, verse: number, strong: string, byName = false) => {
      const was = selectionRef.current;
      const e = study?.entry(strong);
      if (!was || !study || !e) return;
      const { book, chapter } = was.ref;
      // From another word's card, Back still goes to the verse.
      const verseSel = was.slides[was.index]?.kind === "word" ? previousRef.current : was;
      const card = byName ? lexiconSlide(e, verse, study.credit) : wordSlide(e, english, book, chapter, verse, study.credit);
      putUp({ ref: was.ref, slides: [card], index: 0 }, "step");
      // Back goes to the verse the word came from.
      if (verseSel) {
        previousRef.current = verseSel;
        setPrevious(verseSel);
      }
    },
    [study, putUp],
  );
  // Asked for aloud ("what does hunger mean in the Hebrew?"), about a word
  // of the verse on screen: with Auto on, its card goes up; with Auto off, a
  // note offers it. Needs the data, loaded once a service is being listened to.
  const [wordAsked, setWordAsked] = useState<{ english: string; strong: string; verse: number; lang: string; byName?: boolean } | null>(null);
  const lastWordAsked = useRef({ strong: "", at: 0 });
  useEffect(() => {
    if (live.phase === "live" && !study) loadWordStudy().then(setStudy, () => {});
  }, [live.phase, study]);
  useEffect(() => {
    wordRef.current = (text) => {
      const sel = selectionRef.current;
      const slide = sel?.slides[sel.index];
      if (!study || !sel || !slide) return;
      // The verse on screen first, then (a range read along) the rest of the
      // range: "the lamp of God in Hebrew" said with verse 5 up finds verse 3.
      const nums = slide.lines.map((l) => l.verse);
      if (sel.oneByOne && sel.ref.verseStart !== undefined && sel.ref.verseEnd !== undefined)
        for (let v = sel.ref.verseStart; v <= sel.ref.verseEnd; v++) if (!nums.includes(v)) nums.push(v);
      const verses = nums.map((v) => ({ verse: v, words: study.wordsIn(sel.ref.book, sel.ref.chapter, v) }));
      // A word of the verse; else a Hebrew or Greek word asked about by name
      // ("Exousia, in Greek"), from the whole lexicon.
      let req: { english: string; strong: string; verse: number; byName?: boolean } | null = findWordRequest(text, verses, study.entry);
      if (!req) {
        const strong = findLexiconRequest(text, (w) => study.bySaid(w, sel.ref.book < 39 ? "H" : "G"));
        const e = strong ? study.entry(strong) : null;
        if (strong && e) req = { english: e.xlit, strong, verse: slide.lines[0]?.verse ?? 1, byName: true };
      }
      if (!req) return;
      // A partial transcript repeats itself as it grows: act once per request.
      const now = Date.now();
      if (lastWordAsked.current.strong === req.strong && now - lastWordAsked.current.at < 20_000) return;
      lastWordAsked.current = { strong: req.strong, at: now };
      if (autoRef.current) {
        showWord(req.english, req.verse, req.strong, req.byName);
        setWordAsked(null);
      } else setWordAsked({ ...req, lang: req.strong.startsWith("H") ? "Hebrew" : "Greek" });
    };
  }, [study, showWord]);
  useEffect(() => {
    if (!wordAsked) return;
    const t = setTimeout(() => setWordAsked(null), 20_000);
    return () => clearTimeout(t);
  }, [wordAsked]);

  const studyRef = selection?.ref;
  const wordLinks = useMemo<WordLinks | undefined>(
    () =>
      studyOn && study && studyRef
        ? { words: (verse) => study.wordsIn(studyRef.book, studyRef.chapter, verse), onWord: showWord }
        : undefined,
    [studyOn, study, studyRef, showWord],
  );

  const goLive = useCallback(
    (on: boolean) => {
      liveRef.current = on;
      setIsLive(on);
      if (on) setHeardOff(null);
      markCleared(false);
      setPointUp(null);
      leaveQr();
      if (!on) {
        void screen.current?.show(null);
        shownRef.current = null;
        return;
      }
      // A sermon point waiting in the preview goes up first.
      const next = pointNextRef.current;
      if (next) {
        setPointNext(null);
        logPoint("shown", next.label, { title: next.title, how: "live_on" });
        const slide = pointSlideOf(next);
        void screen.current?.show(slide);
        shownRef.current = null;
        setPointUp(next.label);
        wentUp(slide);
        return;
      }
      // Going live sends whatever is selected (the preview) to the screen.
      const sel = selectionRef.current;
      const slide = sel?.slides[sel.index] ?? null;
      // Nothing selected yet: the background, ready for the first verse (not a black screen).
      void (slide ? screen.current?.show(slide) : screen.current?.clearWords());
      if (sel && slide) {
        wentUp(slide);
        shownRef.current = { key: shownKey(sel, slide), ref: sel.ref };
        logShown(slide, sel.ref, "step");
      }
    },
    [logShown, logPoint, markCleared, wentUp, leaveQr, setPointNext],
  );
  useEffect(() => {
    goLiveRef.current = goLive;
  }, [goLive]);
  // Going live asks first when another computer (or tab) has something on
  // the screen (lib/live/present-check.ts); going off never asks.
  const liveOn = useCallback(async () => {
    if (!(await mayProjectHere(screen.current))) return;
    setElsewhere(false);
    setTakenFrom(null);
    goLive(true);
  }, [goLive]);
  const toggleLive = useCallback(() => {
    if (liveRef.current) goLive(false);
    else void liveOn();
  }, [goLive, liveOn]);
  /** The words back up after Hide content (Esc): the same verse. */
  const showAgain = useCallback(() => {
    if (clearedRef.current && selectionRef.current) putUp(selectionRef.current, "step");
  }, [putUp]);
  const clear = useCallback(() => {
    if (!liveRef.current) return;
    const auto0 = lastAuto.current;
    if (auto0 && Date.now() - auto0.at < CORRECTED_MS) {
      logDecision(auto0.label, "corrected", { reason: "cleared" });
      takeDowns.current.record(serviceIdRef.current, auto0.kind, Date.now() - auto0.at);
      lastAuto.current = null;
    }
    void screen.current?.clearWords();
    shownRef.current = null;
    markCleared(true);
    setPointUp(null);
    leaveQr();
  }, [markCleared, leaveQr, logDecision]);

  // Switching translation redraws what's selected in the new wording, and
  // updates the screen when live.
  useEffect(() => {
    const sel = selectionRef.current;
    if (!bible || !sel || sel.slides[0]?.translation === (bible.short ?? bible.id.toUpperCase())) return;
    // A Deuterocanonical book the new Bible doesn't have: what's showing stays.
    if (!bible.books[sel.ref.book]?.length) return;
    const slides = slidesFor(bible, sel.ref, !!sel.oneByOne);
    if (!slides.length) return;
    // Read along: the same verse in the new wording (its parts may differ).
    const up = sel.slides[sel.index];
    const verse = up ? (up.at ?? up.lines[0]?.verse) : undefined;
    const same = sel.oneByOne && verse !== undefined ? slideForVerse(slides, verse) : -1;
    const next = { ref: sel.ref, slides, index: same >= 0 ? same : Math.min(sel.index, slides.length - 1), oneByOne: sel.oneByOne };
    // Words cleared: the new wording waits here, off the screen.
    if (clearedRef.current) {
      selectionRef.current = next;
      setSelection(next);
    } else putUp(next, "step");
  }, [bible, putUp]);

  // ---- Chapter list and verse jumps ----------------------------------------
  // The chapter being browsed follows the selection; the arrows above the
  // list move it without changing what's selected.
  // The arrows' chapter while the selection is the one they moved from; else the selection's.
  const browse = useMemo(() => (moved && moved.from === selection ? moved : selection ? { book: selection.ref.book, chapter: selection.ref.chapter } : moved), [moved, selection]);

  const moveChapter = useCallback(
    (dir: 1 | -1) => {
      if (!bible || !browse) return;
      let { book, chapter } = browse;
      chapter += dir;
      if (chapter < 1) {
        if (book === 0) return;
        book -= 1;
        chapter = bible.books[book]?.length ?? 1;
      } else if (chapter > (bible.books[book]?.length ?? 0)) {
        if (book === bible.books.length - 1) return;
        book += 1;
        chapter = 1;
      }
      setMoved({ book, chapter, from: selection });
    },
    [bible, browse, selection],
  );

  const pickVerse = useCallback(
    (book: number, chapter: number, verse: number) => showRef({ book, chapter, verseStart: verse, verseEnd: verse }, "search"),
    [showRef],
  );

  // A verse opened from Song Lyrics (said in prayer there; lib/live/open-verse.ts).
  useEffect(() => {
    if (!bible) return;
    const take = () => {
      const r = takeOpenVerse();
      if (!r) return;
      // Into the preview, then (asked for) onto the screen with it.
      showRef(r.ref, "search");
      if (r.live) void liveOn();
    };
    take();
    window.addEventListener(OPEN_VERSE_EVENT, take);
    return () => window.removeEventListener(OPEN_VERSE_EVENT, take);
  }, [bible, showRef, liveOn]);

  // Typing a number (not in a text box) jumps to that verse in the chapter.
  // It waits briefly for a second digit, unless no longer number can exist.
  const [typedVerse, setTypedVerse] = useState("");
  // Shown for a moment after a jump, so the operator sees where it landed.
  const [jumpNote, setJumpNote] = useState<{ text: string; ok: boolean } | null>(null);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typedRef = useRef("");
  const typedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typeDigit = useCallback(
    (digit: string) => {
      if (!bible || !browse) return;
      const max = bible.books[browse.book]?.[browse.chapter - 1]?.length ?? 0;
      if (!max) return;
      const next = (typedRef.current + digit).replace(/^0+/, "");
      if (!next) return;
      if (typedTimer.current) clearTimeout(typedTimer.current);
      const jump = (n: string) => {
        typedRef.current = "";
        setTypedVerse("");
        const v = Number(n);
        const ok = v >= 1 && v <= max;
        if (ok) pickVerse(browse.book, browse.chapter, v);
        setJumpNote({ ok, text: ok ? `Verse ${v}` : `No verse ${v} in ${formatRef({ book: browse.book, chapter: browse.chapter })}` });
        if (noteTimer.current) clearTimeout(noteTimer.current);
        noteTimer.current = setTimeout(() => setJumpNote(null), ok ? 1000 : 2000);
      };
      if (Number(next) * 10 > max) {
        jump(next);
        return;
      }
      typedRef.current = next;
      setJumpNote(null);
      setTypedVerse(next);
      typedTimer.current = setTimeout(() => jump(next), 600);
    },
    [bible, browse, pickVerse],
  );

  // Voice commands step through verses, only while Auto is on.
  const stepRef = useRef(step);
  /** When a spoken "next" or "back" last moved the screen (it counts as by hand too, in handAt). */
  const voiceStepAt = useRef(0);
  useEffect(() => {
    stepRef.current = step;
  }, [step]);
  useEffect(() => {
    commandRef.current = (cmd) => {
      if (!autoRef.current || !actsAlone()) return;
      if (cmd === "next" || cmd === "prev") {
        // The operator moved it by hand just now: that was the preacher's
        // "next", already done. Stepping as well skipped a verse at The
        // Habitat Church (2026-11-25: 42 clicked to 43 as "Next" was said,
        // and the screen went on to 44, twice). Its own step isn't the hand.
        const byHand = handAt.current - voiceStepAt.current > 500;
        if (byHand && Date.now() - handAt.current < VOICE_AFTER_HAND_MS) return;
        voiceStepAt.current = Date.now();
        return stepRef.current(cmd === "next" ? 1 : -1);
      }
      // A verse named on its own ("Twenty six."): only within the passage being read.
      const sel = selectionRef.current;
      if (!sel?.oneByOne) return;
      const index = slideForVerse(sel.slides, cmd.verse);
      if (index >= 0 && index !== sel.index) putUp({ ...sel, index }, "detected");
    };
  });

  // ---- Auto mode ----------------------------------------------------------
  // Clear, explicit references go straight to the screen as they are heard,
  // without waiting for a click. See src/lib/live/auto-show.ts for when a
  // reference counts as finished.

  // Always on: putting verses up as they're heard is what ReedArk is for (the switch, its A key and the saved choice are gone).
  const auto = true;
  /**
   * Last measured time from the words being spoken to the verse being sent
   * to the screens, shown on the preview beside LIVE.
   */
  const [speechToScreen, setSpeechToScreen] = useState<number | null>(null);
  const autoRef = useRef(auto);
  // The decision (src/lib/live/auto-show.ts, AutoShow), one per Bible loaded.
  const autoShow = useRef<AutoShow | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability -- a ref kept up to date for the callbacks, never read while rendering
    autoRef.current = auto;
  }, [auto]);

  useEffect(() => {
    if (!bible) return;
    const a = new AutoShow(shapeOf(bible), {
      handAt: () => handAt.current,
      quotesAsCards: () => takeDowns.current.cardsOnly(serviceIdRef.current),
      inPrayer: () => prayerWatch.current.praying(Date.now()),
      current: () => shownRef.current,
      // The verse up is being read: heard since it went up (take-down's reading check).
      reading: () => onScreen.current.readAt > onScreen.current.since,
      readingNow: () => onScreen.current.readAt > onScreen.current.since && Date.now() - onScreen.current.readAt < READING_HOLD_MS,
      // Named to talk about rather than to read: stays a card (lib/live/scripture-intent.ts).
      intent: (d, text, final) => {
        const b = bible;
        const verses: string[] = [];
        for (let v = d.ref.verseStart ?? 1; v <= (d.ref.verseEnd ?? d.ref.verseStart ?? 1) && verses.length < 4; v++) {
          const t = b?.books[d.ref.book]?.[d.ref.chapter - 1]?.[v - 1];
          if (t) verses.push(t);
        }
        return scriptureIntent({ before: final ? lineBefore.current : lastLine.current, line: text, start: d.start, end: d.end, verses: [verses.join(" ")] });
      },
      onDecision: (d, outcome, reason) => {
        const label = formatRef(d.ref);
        const more = { kind: d.kind, confidence: d.confidence, reason: d.checked && outcome === "shown" ? "AI checked" : reason };
        // Likely: a second look by the AI, and up by itself if it agrees.
        if (outcome === "card" && !d.checked) void secondLook(d);
        if (outcome !== "shown") return logDecision(label, outcome, more);
        if (!liveRef.current) {
          // In the preview only: say so, plainly, where it can't be missed.
          logDecision(label, "preview", { ...more, reason: "Live was off" });
          setHeardOff({ label, ref: null });
          return;
        }
        logDecision(label, "shown", more);
        const sel = selectionRef.current;
        lastAuto.current = { key: refKey(sel?.ref ?? d.ref), label, at: Date.now(), kind: d.kind };
      },
      show: (d, lagMs, heardAt) => {
        const key = refKey(d.ref);
        // Transcription lag, plus our own time (including any hold) up to the send.
        const ms = Math.round(lagMs + (performance.now() - heardAt));
        toScreenMs.current = ms;
        const shown = showRefLatest.current(d.ref, "detected", { key, ref: d.ref, confidence: d.confidence, kind: d.kind, at: Date.now(), start: d.start, end: d.end, ...(d.translation && { translation: d.translation }) });
        toScreenMs.current = null;
        if (!shown) return false;
        if (liveRef.current) setSpeechToScreen(ms);
        return true;
      },
    });
    autoShow.current = a;
    // The AI's second look at a Likely verse (lib/live/verify.ts): one at a
    // time, each verse once in a while, the last minute's words beside the
    // verse's. Yes, in time: back through Auto, its checks and all. No, or no
    // answer: it stays a card.
    let looking = false;
    const lookedAt = new Map<string, number>();
    const secondLook = async (d: Detection) => {
      const key = refKey(d.ref);
      const now = Date.now();
      if (!autoRef.current || looking || now - (lookedAt.get(key) ?? 0) < DECIDED_AGAIN_MS || !navigator.onLine) return;
      const text = versesFor(bible, d.ref)
        .map((v) => v.text)
        .join(" ")
        .slice(0, 700);
      if (!text) return;
      lookedAt.set(key, now);
      looking = true;
      const label = formatRef(d.ref);
      try {
        const res = await fetch("/api/sermons/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ heard: recentWords.current.slice(-70).join(" "), ref: label, text }),
        }).catch(() => null);
        const body = (res ? await res.json().catch(() => null) : null) as { yes?: boolean; error?: string } | null;
        const data = res?.ok ? body : null;
        if (data?.yes !== true) {
          // Why there was no answer, for History and for tuning: too slow, an
          // error from the AI or our server, or no connection (about 4 in 10
          // checks over 2026-11-12 to 25 had none, reason unknown).
          const took = `${((Date.now() - now) / 1000).toFixed(1)} s`;
          const why = !res ? (navigator.onLine ? "the request failed" : "offline") : !res.ok ? `${res.status}${body?.error ? ` ${body.error}` : ""}` : !body ? "unreadable reply" : "";
          return logDecision(label, "card", { kind: d.kind, confidence: d.confidence, reason: data ? "AI said no" : `AI didn't answer: ${why}, ${took}`.slice(0, 200) });
        }
        if (Date.now() - now > VERIFY_LATE_MS) return logDecision(label, "card", { kind: d.kind, confidence: d.confidence, reason: "AI said yes, too late" });
        // Recorded only, until its replay over past services (api/sermons/verify/replay) shows its yes can be trusted.
        if (!SECOND_LOOK_SHOWS) return logDecision(label, "card", { kind: d.kind, confidence: d.confidence, reason: "AI said yes (not shown yet)" });
        a.heard([{ ...d, confidence: 0.9, checked: true }], heardLine.current, true, 0, performance.now());
      } finally {
        looking = false;
      }
    };
    heardRef.current = (dets, text, final, lagMs) => {
      heardLine.current = text;
      // The sermon's outline: each scripture named, read on or quoted, with the point it goes with.
      if (final && lagMs <= LATE_MS) {
        const named = dets.filter((d) => d.kind === "explicit").length;
        for (const d of dets) {
          if (d.kind === "paraphrase") continue;
          sermon.current.scripture({ book: d.ref.book, chapter: d.ref.chapter, verse: d.ref.verseStart }, formatRef(d.ref), d.kind === "quote" ? "quoted" : d.kind === "followup" ? "read" : "named", Date.now(), d.kind === "explicit" ? named : 1);
        }
        if (dets.some((d) => d.kind !== "paraphrase")) setOutline(sermon.current.state());
      }
      // A verse named in full is a reading: prayer is over (lib/live/prayer.ts).
      if (lagMs <= LATE_MS && dets.some((d) => d.kind !== "quote" && d.kind !== "paraphrase" && d.ref.verseStart !== undefined && d.confidence >= AUTO_MIN_CONFIDENCE)) {
        prayerWatch.current.named();
        setPraying(false);
      }
      if (!actsAlone()) {
        // A reference named in full while worship is on the screen: the
        // sermon may have started with Live still off here. Said plainly;
        // the verse waits as a card.
        const named = final && autoRef.current ? dets.find((d) => d.kind === "explicit" && d.ref.verseStart !== undefined && d.confidence >= AUTO_MIN_CONFIDENCE) : undefined;
        if (named) setHeardOff({ label: formatRef(named.ref), ref: named.ref });
        return;
      }
      if (!autoRef.current) {
        // A reference that would have gone up: heard with Auto off.
        if (final) for (const d of dets) if (eligible(d)) logDecision(formatRef(d.ref), "auto_off", { kind: d.kind, confidence: d.confidence });
        return;
      }
      // The verse up named again ("Acts twenty thirty five says…"): still the subject, for take-down.
      const sel = selectionRef.current;
      const v = sel?.slides[sel.index]?.lines[0]?.verse;
      if (sel && v !== undefined && dets.some((d) => d.ref.book === sel.ref.book && d.ref.chapter === sel.ref.chapter && d.ref.verseStart !== undefined && d.ref.verseStart <= v && v <= (d.ref.verseEnd ?? d.ref.verseStart)))
        onScreen.current.namedAt = Date.now();
      // "Read to verse 27" with verse 25 up: 25 to 27 (lib/live/read-to.ts).
      const up = selectionRef.current?.ref ?? null;
      a.heard(dets.map((d) => readTo(d, text, up)), text, final, lagMs, performance.now());
    };
    return () => {
      a.cancel();
      if (autoShow.current === a) autoShow.current = null;
    };
  }, [bible, logDecision]);

  // ---- Translations named aloud ---------------------------------------------
  // "Mark 13:4 in the KJV": with Auto on, the console switches to it (just for
  // now, not as this computer's choice) and the verse redraws in it. With
  // Auto off, or a translation the church doesn't have, a note says what was
  // asked for.
  const [asked, setAsked] = useState<{ short: string; id: string | null; switched: boolean } | null>(null);
  const lastAsked = useRef({ short: "", at: 0 });
  const translationRef = useRef(translation);
  useEffect(() => {
    translationRef.current = translation;
  }, [translation]);
  useEffect(() => {
    textRef.current = (text) => {
      const said = lastSpokenTranslation(text);
      if (!said) return;
      // A partial transcript repeats itself as it grows: act once per request.
      const now = Date.now();
      if (lastAsked.current.short === said.short && now - lastAsked.current.at < 15_000) return;
      lastAsked.current = { short: said.short, at: now };
      const match = matchSpokenTranslation(translations, said.short);
      if (match && autoRef.current) {
        setUnavailable(null);
        if (match.id !== translationRef.current) setTranslation(match.id);
        setAsked({ short: said.short, id: match.id, switched: true });
      } else {
        setAsked({ short: said.short, id: match?.id ?? null, switched: false });
      }
    };
  }, [translations]);
  useEffect(() => {
    // While the translation is still downloading, the note stays up.
    if (!asked || (asked.switched && switching)) return;
    const t = setTimeout(() => setAsked(null), asked.switched ? 6000 : 15000);
    return () => clearTimeout(t);
  }, [asked, switching]);

  // ---- Manual search ------------------------------------------------------

  const searchRef = useMemo(() => (bible && query.trim() ? parseSearch(query, shapeOf(bible), context()) : null), [bible, query, context]);

  // Type-ahead (lib/scripture/search-complete.ts): "ps" then Space becomes
  // "Psalm ", "23" then Space "Psalm 23:". While a book is being typed, the
  // books it could be are listed; ↑ ↓ choose, Space or Tab takes one.
  // Backspace straight after a completion puts back what was typed.
  const [pick, setPick] = useState(0);
  const [undo, setUndo] = useState<{ before: string; after: string } | null>(null);
  const [searchNote, setSearchNote] = useState<string | null>(null);
  // Not once the book is done ("Psalm " waits for the chapter).
  const bookChoices = useMemo(() => (bible && typingBook(query) && !/\s$/.test(query) ? suggestBooks(query, shapeOf(bible)) : []), [bible, query]);

  // Words, not a verse: "the lord is my shepherd", or "John 3 so loved the
  // world" (in that chapter), "Romans where it says more than conquerors"
  // (in that book). A whole reference ("John 3 16") stays a reference.
  const searching = useDeferredValue(query);
  useEffect(() => {
    if (bible) void warmWords(bible);
  }, [bible]);
  const wordHits = useMemo(() => {
    if (!bible || !searching.trim() || (bible && typingBook(searching) && !/\s$/.test(searching))) return [];
    const ref = parseSearch(searching, shapeOf(bible), {});
    if (ref?.verseStart) return [];
    const scoped = scopeOf(searching, bible);
    if (!/[a-z]{2,}/i.test(scoped ? scoped.words : searching)) return [];
    const here = findTyped(searching, bible, 6);
    if (here.length) return here;
    // Not in this translation's words: the verse in another the church uses ("close to the
    // brokenhearted" is the NIV; the NKJV says "near to those who have a broken heart"),
    // shown in this one.
    for (const other of live.quoteBibles) {
      if (other.id === bible.id) continue;
      const there = findTyped(searching, other, 6)
        .map((h) => ({ ref: h.ref, text: bible.books[h.ref.book]?.[h.ref.chapter - 1]?.[(h.ref.verseStart ?? 1) - 1] ?? "" }))
        .filter((h) => h.text);
      if (there.length) return there;
    }
    return [];
  }, [bible, searching, live.quoteBibles]);
  const wordPick = Math.min(pick, Math.max(0, wordHits.length - 1));

  // Searches by words during a service, kept (verse_searches, migration
  // 0112): the one picked, or one that found nothing and was given up on,
  // so the after-service check sees what the box couldn't find.
  const searchesLogged = useRef(new Set<string>());
  function logSearch(q: string, found: number, picked?: VerseRef) {
    const serviceId = serviceIdRef.current;
    const text = q.replace(/\s+/g, " ").trim().slice(0, 200);
    if (!serviceId || !text || !bible) return;
    if (!found && parseSearch(text, shapeOf(bible), {})?.verseStart) return;
    const scoped = scopeOf(text, bible);
    if (!(scoped ? /[a-z]{2,}/i.test(scoped.words) : /[a-z]{2,}\s+[a-z]{2,}/i.test(text))) return;
    const label = picked ? formatRef(picked).slice(0, 60) : null;
    const key = `${text.toLowerCase()}|${label ?? ""}`;
    if (searchesLogged.current.has(key)) return;
    searchesLogged.current.add(key);
    const row = { client_id: crypto.randomUUID(), at: new Date().toISOString(), service_id: serviceId, church_id: churchId, query: text, found, picked: label };
    setTimeout(() => outbox(supabaseBrowser()).add("verse_searches", row), 0);
  }
  /** Leaving the box with words that found nothing. */
  const gaveUp = () => {
    if (query.trim() && searching === query && !wordHits.length && !searchRef?.verseStart) logSearch(query, 0);
  };

  function typeQuery(text: string, completedFrom?: string) {
    if (!text) gaveUp();
    setQuery(text);
    setPick(0);
    setSearchNote(null);
    setUndo(completedFrom === undefined ? null : { before: completedFrom, after: text });
  }

  function complete(choice = pick): boolean {
    if (!bible) return false;
    const done = completeOnSpace(query, shapeOf(bible), choice);
    if (done.text === null) {
      setSearchNote(done.note ?? null);
      return false;
    }
    typeQuery(done.text, query);
    return true;
  }

  function onSearchKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === " " || (e.key === "Tab" && bookChoices.length > 0)) {
      // Space after a finished step completes it; Space elsewhere types a space.
      if (complete()) e.preventDefault();
      else if (e.key === "Tab") e.preventDefault();
    } else if (e.key === "Backspace" && undo && query === undo.after) {
      e.preventDefault();
      typeQuery(undo.before);
    } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && bookChoices.length > 1) {
      e.preventDefault();
      setPick((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + bookChoices.length) % bookChoices.length);
    } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && wordHits.length > 1) {
      e.preventDefault();
      setPick((i) => (Math.min(i, wordHits.length - 1) + (e.key === "ArrowDown" ? 1 : -1) + wordHits.length) % wordHits.length);
    } else if (e.key === "Escape") {
      typeQuery("");
      searchBox.current?.blur();
    }
  }

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    // Enter on a book still being typed takes the highlighted one, rather
    // than putting chapter 1 of it on screen.
    if (bookChoices.length > 0) {
      complete();
      return;
    }
    const hit = wordHits[wordPick];
    if (hit) {
      logSearch(query, wordHits.length, hit.ref);
      showRef(hit.ref, "search");
    } else if (searchRef) showRef(searchRef, "search");
    else return gaveUp();
    typeQuery("");
    searchBox.current?.blur();
  }

  // ---- Keyboard -----------------------------------------------------------

  // ---- Taking verses down --------------------------------------------------
  // With Auto on, the words come off on their own (the background stays, as
  // with Esc): a set time after the preacher stops reading them, or after
  // they went up. See src/lib/live/take-down.ts. The countdown shows on the
  // preview; Keep up (K) pins the verse until the next one.
  useEffect(() => {
    readRef.current = (text) => {
      const o = onScreen.current;
      if (isReading(o.phrases, text)) o.readAt = Date.now();
      else if (isTalkedAbout(o.keywords, text)) o.talkedAt = Date.now();
    };
  }, []);
  // ---- Reading along a range --------------------------------------------------
  // "Matthew 3:13-15" goes up a verse at a time (slidesFor, above). With Auto
  // on, it follows the reading (lib/live/read-along.ts):
  // - the next verse goes up as the reader reaches the second-to-last word
  //   of the one on screen, so it's there as they start it;
  // - one the reader stopped part way through (to explain it) stays up, and
  //   the next goes up when they start reading it.
  // The last stays. In whichever translation is up: a switch redraws the
  // range in it and the reading is followed in its words.
  const along = useRef<{ key: string; follow: FollowReading } | null>(null);
  useEffect(() => {
    alongRef.current = (text) => {
      const sel = selectionRef.current;
      if (!autoRef.current || !actsAlone() || !sel?.oneByOne || clearedRef.current) return;
      // The operator is driving: leave it to them for a moment.
      if (Date.now() - handAt.current < HAND_HOLD_MS) return;
      const slide = sel.slides[sel.index];
      if (!slide || slide.kind === "word" || sel.index >= sel.slides.length - 1) return;
      const key = `${slide.label}|${slide.translation}`;
      const words = (i: number) => (sel.slides[i]?.lines ?? []).map((l) => l.text).join(" ");
      if (along.current?.key !== key) {
        const hasNextButOne = sel.index + 2 < sel.slides.length;
        along.current = { key, follow: new FollowReading(words(sel.index), words(sel.index + 1), hasNextButOne ? words(sel.index + 2) : null, sel.index > 0 ? words(sel.index - 1) : null) };
      }
      const on = along.current.follow.heard(text);
      if (on) {
        along.current = null;
        putUp({ ...sel, index: sel.index + on }, "detected");
      }
    };
  }, [putUp]);

  useEffect(() => {
    backRef.current = (text) => {
      const t = takenDown.current;
      if (!t?.sel || !autoRef.current || !actsAlone() || !clearedRef.current || Date.now() - t.at > BRING_BACK_MS) return;
      // Only the verse that came off, if nothing else was picked since.
      if (selectionRef.current !== t.sel || !asksForScreen(text)) return;
      takenDown.current = null;
      putUp(t.sel, "detected");
    };
  }, [putUp]);
  const armed = takeDown.mode !== "manual" && auto && (!!onAir || (isLive && !!pointUp)) && !kept;
  const [takeDownLeftNow, setTakeDownLeft] = useState<number | null>(null);
  const [readingNow, setReading] = useState(false);
  const takeDownLeft = armed ? takeDownLeftNow : null;
  const reading = armed && readingNow;
  useEffect(() => {
    if (!armed) return;
    const tick = () => {
      const { readAt } = onScreen.current;
      const now = Date.now();
      const follow = takeDown.mode === "moves_on";
      // Words matching in the last few seconds: still being read.
      setReading(follow && now - readAt < READING_HOLD_MS);
      const left = takeDown.seconds - (now - waitingSince(onScreen.current, takeDown.mode)) / 1000;
      if (left <= 0) {
        clear();
        takenDown.current = { at: now, sel: selectionRef.current };
      } else setTakeDownLeft(Math.ceil(left));
    };
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [armed, takeDown, clear]);

  // A verse of the passage being read along, heard (from its words, or "verse 4"):
  // with Auto on the reading moves the screen to it, so it isn't a card of its
  // own. Shown as one, it never said "On screen" (that's the passage, "Mark
  // 3:2-8") and looked like it was waiting for a click (Grace Assembly, 2026-11-18).
  const inReading = (r: VerseRef) =>
    auto &&
    !!selection?.oneByOne &&
    r.book === selection.ref.book &&
    r.chapter === selection.ref.chapter &&
    r.verseStart !== undefined &&
    (r.verseEnd ?? r.verseStart) === r.verseStart &&
    r.verseStart >= (selection.ref.verseStart ?? 0) &&
    r.verseStart <= (selection.ref.verseEnd ?? 0);
  const cards = live.suggestions.filter((s) => !inReading(s.ref));
  useEffect(() => {
    // Only the console on screen answers the keyboard (see ../active.ts).
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      // Already handled, e.g. by an open dropdown using the arrows or Esc.
      if (e.defaultPrevented) return;
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement;
      if (e.key === "Escape") {
        if (typing) (e.target as HTMLElement).blur();
        // Not live here: whatever another console put up comes off (../shortcuts.tsx).
        if (liveRef.current) clear();
        else clearScreen();
        return;
      }
      // Alt + 1 to 9 shows the matching suggestion card.
      if (e.altKey && !typing && /^[1-9]$/.test(e.key)) {
        e.preventDefault();
        const s = cards[Number(e.key) - 1];
        if (s) showRef(s.ref, "detected", s);
        return;
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "l" || e.key === "L") {
        toggleLive();
      } else if (e.key === "Enter" && clearedRef.current && selectionRef.current) {
        // Words cleared: Enter puts the same verse back up.
        e.preventDefault();
        putUp(selectionRef.current, "step");
      } else if (/^[0-9]$/.test(e.key)) {
        typeDigit(e.key);
      } else if (e.key === "Backspace" && previousRef.current) {
        // Back to the verse before this one (and Backspace again returns).
        e.preventDefault();
        putUp(previousRef.current, "step");
      } else if (e.key === " " && (e.target as HTMLElement).closest("button, a, [role=button], [role=switch]")) {
        // Space on a focused button presses it, as it always does.
      } else if (isNextKey(e.key)) {
        // The same keys in every console, a presenter remote's included (../shortcuts.tsx).
        e.preventDefault();
        step(1);
      } else if (isPrevKey(e.key)) {
        e.preventDefault();
        step(-1);
      } else if (isClearKey(e.key)) {
        if (liveRef.current) clear();
        else clearScreen();
      } else if ((e.key === "k" || e.key === "K") && (armed || kept)) {
        setKept((v) => !v);
      } else focusSearch(e, searchBox.current);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, clear, step, showRef, cards, typeDigit, putUp, armed, kept, toggleLive]);
  // Esc or B in another console: the words come off here if they're up.
  useEffect(() => {
    const off = () => liveRef.current && clear();
    window.addEventListener(CLEAR_SCREEN, off);
    return () => window.removeEventListener(CLEAR_SCREEN, off);
  }, [clear]);

  // ---- Render -------------------------------------------------------------

  // (A whole chapter beside a verse of it is only the verse: see addSuggestions.)
  const verseOf = (r: VerseRef) => [...live.partial.detections, ...live.suggestions].some((x) => x.ref.verseStart !== undefined && x.ref.book === r.book && x.ref.chapter === r.chapter);
  const liveCards = live.partial.detections.filter(
    (d) => !inReading(d.ref) && !live.suggestions.some((s) => s.key === refKey(d.ref)) && !(d.ref.verseStart === undefined && verseOf(d.ref)),
  );
  const onAirKey = selection && onAir ? refKey(selection.ref) : null;
  // The preview shows what the screens show: the QR code, a sermon point, or the verse.
  const pointShown = points.find((p) => p.label === pointUp);
  const pointOnAir = !isLive || cleared ? null : pointUp === ALL_POINTS && points.length ? allPointsSlide(withScriptures(points, outline)) : pointShown ? pointSlideOf(pointShown) : null;
  const pointWaiting = !isLive && pointNext ? pointSlideOf(pointNext) : null;
  const previewSlide = qr ?? pointOnAir ?? pointWaiting ?? selectedSlide;
  const previewLive = !!onAir || (isLive && !!qr) || !!pointOnAir;

  const hearingHere = useSyncExternalStore(listeningHere.subscribe, listeningHere.get, () => false);
  const warnings: { icon: typeof TriangleAlert; text: string }[] = [];
  if (studyOn && studyError) warnings.push({ icon: TriangleAlert, text: "Word study didn't load. Try Hebrew/Greek again." });
  if (presentBlocked)
    warnings.push({
      icon: TriangleAlert,
      text: "Pop-up blocked. Allow pop-ups from the address bar, then Project again.",
    });
  if (live.error) warnings.push({ icon: TriangleAlert, text: live.error });
  // Offline: the notice at the bottom of the page says so (../../offline-notice.tsx).
  if (live.phase === "live" && live.status === "reconnecting" && !live.warnings.offline)
    warnings.push({ icon: WifiOff, text: hearingHere ? (navigator.onLine ? "Transcriber unreachable · listening here" : "Offline · still listening") : "Reconnecting…" });
  if (live.phase === "live" && live.warnings.silent) warnings.push({ icon: TriangleAlert, text: "No sound for 10 seconds. Check the desk feed." });
  if (live.phase === "live" && live.warnings.clipping) warnings.push({ icon: TriangleAlert, text: "Input clipping. Turn the desk feed down." });

  return (
    // Two columns: the console on the left, the Bible (search and the
    // chapter) in a sidebar on the right, both filling the window, from 640
    // wide (half a screen, in split screen: a narrower sidebar, the panels
    // one above the other, so every control is in view with no scrolling).
    // Narrower than that, everything stacks and the page scrolls.
    <div className="flex flex-col gap-4 py-4 pr-4 sm:grid sm:h-dvh sm:min-h-[540px] sm:grid-cols-[minmax(0,1fr)_240px] sm:gap-3 sm:py-3 sm:pr-3 lg:min-h-[600px] lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-4 lg:py-4 lg:pr-4 xl:grid-cols-[minmax(0,1fr)_340px] 2xl:grid-cols-[minmax(0,1fr)_400px]">
      <div className="flex min-h-0 flex-col gap-4 sm:gap-3 lg:gap-4">
        <ControlBar
          live={live}
          praying={praying && auto && live.phase === "live"}
          // Before the service starts, Design sits on the mic row; once it starts, below the preview.
          design={canEditDisplay && notStarted ? <DisplayQuick churchId={churchId} kind="scripture" display={display} onChange={setDisplay} drop="down" /> : null}
        />
        <LiveTakenNotice from={takenFrom} onGoLive={() => void liveOn()} onDismiss={() => setTakenFrom(null)} />
  
        {warnings.length > 0 && (
          <div className="space-y-1">
            {warnings.map(({ icon: Icon, text }) => (
              <div key={text} className="flex items-center gap-2.5 rounded-lg bg-warning/12 px-4 py-2.5 text-sm font-semibold text-warning">
                <Icon size={17} className="shrink-0" />
                {text}
              </div>
            ))}
          </div>
        )}
  
        {/* Auto put a verse in the preview while Live was off: it isn't on the screen. */}
        {heardOff && !isLive && live.phase === "live" && (
          <div role="alert" className="flex flex-wrap items-center gap-2.5 rounded-lg bg-negative/10 px-4 py-2.5 text-sm font-semibold text-negative">
            <TriangleAlert size={17} className="shrink-0" />
            <span className="min-w-0 flex-1">Live is off: {heardOff.label} was heard but isn&apos;t on the screen.</span>
            {/* Heard while worship had the screen: one click puts the verse up and takes the screen, as Go live. */}
            <Button
              size="sm"
              onClick={() => {
                if (heardOff.ref) showRef(heardOff.ref, "search");
                void liveOn();
              }}
            >
              {/* The verse is named in the note: the button stays short ("1 Thessalonians 5:16" would crowd it). */}
              Go live
            </Button>
            <IconButton label="Dismiss" onClick={() => setHeardOff(null)} className="h-8 w-8">
              <X size={15} />
            </IconButton>
          </div>
        )}
        <EndServiceButton live={live} />
        <SoundNotice show={live.phase === "live" && live.warnings.poorSound} serviceId={live.serviceId} />
        {/* The console listening (the other only follows): the connection to the transcriber down for more than a moment. */}
        {!live.following && live.phase === "live" && <NotHearingNotice since={live.warnings.notHearingSince} />}
        {!live.following && live.phase === "live" && <ChatterNotice since={live.chatterAsk} onKeep={live.keepListening} onStop={() => void live.end("operator")} />}
        {/* The panels and the transcript under them, covered together until the service starts. */}
        <div className="relative flex min-h-0 flex-1 flex-col gap-4">
        {notStarted && (
          <StartOverlay
            live={live}
            ready={!!bible}
            checks={<PreServiceChecks live={live} projectorOpen={projectorOpen} projectorFull={projectorFull} presenting={presenting} onPresent={() => void present()} onFill={fillProjectorScreen} />}
          />
        )}
        <div className="grid min-h-0 flex-1 gap-4 sm:grid-rows-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:grid-rows-1 lg:gap-4">
          {/* Suggestions */}
          <section className="flex min-h-0 flex-col card">
            <PanelTitle
              title="Heard references"
              right={
                <span className="flex items-center gap-3">
                  <span className="hidden items-center gap-1.5 text-xs whitespace-nowrap text-faint 2xl:flex"><Kbd>Alt</Kbd> + <Kbd>1</Kbd> to <Kbd>9</Kbd> to show</span>
                  {/* No points yet, so no list: a point the console didn't hear can still be added. */}
                  {live.phase === "live" && points.length === 0 && editingPoint?.key !== null && (
                    <button type="button" onClick={addPoint} title="Add a sermon point the console didn't hear" className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 console-action text-accent transition hover:bg-accent-fill/15">
                      <Plus size={13} /> Point
                    </button>
                  )}
                </span>
              }
            />
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-3">
              {/* The sermon's points, in the order heard (or as the operator moves them): any can go up,
                  edited or renamed first if need be, or all of them at once; and the operator can add one
                  the console missed. Only once there's a point (or one being added). */}
              {(points.length > 0 || editingPoint?.key === null) && (
                <div className="overflow-hidden rounded-lg bg-accent-fill/10">
                  <div className="flex items-center gap-1 pt-1.5 pr-1 pb-0.5 pl-3">
                    <p className="console-action flex min-w-0 flex-1 items-center gap-2 text-accent">
                      <ListOrdered size={14} aria-hidden /> Sermon points
                      {points.length > 0 && <span className="console-label text-faint tabular-nums">{points.length}</span>}
                    </p>
                    {points.length > 1 &&
                      (pointUp === ALL_POINTS ? (
                        <button type="button" onClick={clear} title="Take the list off the screen (Esc)" className="shrink-0 rounded-md px-2 py-1 console-action text-accent transition hover:bg-accent-fill/15">
                          Take off all
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!isLive}
                          title={isLive ? "Every point so far on the screen, as a list" : "Turn on Live to show them"}
                          onClick={showAllPoints}
                          className="shrink-0 rounded-md px-2 py-1 console-action text-accent transition hover:bg-accent-fill/15 disabled:opacity-40 disabled:hover:bg-transparent"
                        >
                          Show all
                        </button>
                      ))}
                    <button
                      type="button"
                      onClick={addPoint}
                      disabled={editingPoint?.key === null}
                      title="Add a point the console didn't hear"
                      className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 console-action text-accent transition hover:bg-accent-fill/15 disabled:opacity-40"
                    >
                      <Plus size={13} /> Add
                    </button>
                  </div>
                  <ol className="divide-y divide-accent-fill/15 pb-1">
                    {[...points, ...(editingPoint?.key === null ? [null] : [])].map((p, i) => {
                      const editing = editingPoint && (p ? editingPoint.key === p.label : editingPoint.key === null) ? editingPoint : null;
                      const isUp = !!p && pointUp === p.label;
                      const movable = !!p && !editing && points.length > 1;
                      // Where a dragged point lands: a line above this one (or below, dragging down).
                      const landing = dragging !== null && dragOver === i && dragging !== i ? (dragging < i ? "shadow-[inset_0_-2px_0_var(--color-accent)]" : "shadow-[inset_0_2px_0_var(--color-accent)]") : "";
                      return (
                        <li
                          key={p?.label ?? "\u0000new"}
                          className={`flex items-center gap-2 py-1.5 pr-1 text-sm ${movable ? "pl-1" : "pl-3"} ${isUp ? "bg-accent-fill/15" : ""} ${dragging === i ? "opacity-40" : ""} ${landing}`}
                          draggable={movable}
                          onDragStart={(e) => {
                            e.dataTransfer.effectAllowed = "move";
                            e.dataTransfer.setData("text/plain", p?.label ?? "");
                            setDragging(i);
                          }}
                          onDragOver={(e) => {
                            if (dragging === null || !p) return;
                            e.preventDefault();
                            if (dragOver !== i) setDragOver(i);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (dragging !== null && p) movePoint(dragging, i);
                            setDragging(null);
                            setDragOver(null);
                          }}
                          onDragEnd={() => {
                            setDragging(null);
                            setDragOver(null);
                          }}
                        >
                          {movable && (
                            // Up and down one place, or grab here to drag it anywhere.
                            <span className="flex shrink-0 cursor-grab flex-col text-faint active:cursor-grabbing" title="Move: the arrows, or drag">
                              <button type="button" aria-label={`Move ${p.label} up`} disabled={i === 0} onClick={() => movePoint(i, i - 1)} className="rounded px-0.5 leading-none transition hover:bg-accent-fill/15 hover:text-accent disabled:opacity-30 disabled:hover:bg-transparent">
                                <ChevronUp size={13} />
                              </button>
                              <button
                                type="button"
                                aria-label={`Move ${p.label} down`}
                                disabled={i === points.length - 1}
                                onClick={() => movePoint(i, i + 1)}
                                className="rounded px-0.5 leading-none transition hover:bg-accent-fill/15 hover:text-accent disabled:opacity-30 disabled:hover:bg-transparent"
                              >
                                <ChevronDown size={13} />
                              </button>
                            </span>
                          )}
                          {editing ? (
                            // The label (rename it: "Step 4" to "Point 4") and the words. Enter saves, Esc leaves it as it was.
                            <div
                              className="flex min-w-0 flex-1 gap-1.5"
                              onBlur={(e) => {
                                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) savePoint();
                              }}
                            >
                              <input
                                aria-label="Point label"
                                value={editing.label}
                                maxLength={40}
                                placeholder="Point 1"
                                onChange={(e) => setEditingPoint({ ...editing, label: e.target.value })}
                                onKeyDown={(e) => {
                                  e.stopPropagation();
                                  if (e.key === "Enter") savePoint();
                                  if (e.key === "Escape") setEditingPoint(null);
                                }}
                                className="h-8 w-24 shrink-0 rounded-md bg-bg px-2 text-sm font-bold ring-1 ring-line outline-none field-glow"
                              />
                              <input
                                autoFocus
                                aria-label="Point words"
                                value={editing.title}
                                maxLength={p?.points ? 400 : 120}
                                placeholder="What the point says"
                                title={p?.points ? "One point between each slash" : undefined}
                                onChange={(e) => setEditingPoint({ ...editing, title: e.target.value })}
                                onKeyDown={(e) => {
                                  e.stopPropagation();
                                  if (e.key === "Enter") savePoint();
                                  if (e.key === "Escape") setEditingPoint(null);
                                }}
                                className="h-8 min-w-0 flex-1 rounded-md bg-bg px-2 text-sm ring-1 ring-line outline-none field-glow"
                              />
                            </div>
                          ) : (
                            p && (
                              <span className="min-w-0 flex-1 leading-snug">
                                <b>{p.label}</b>
                                {" · "}
                                {p.title}
                                {/* What it's being preached from, as the outline has it. */}
                                {scripturesOf(outline, points, p.label).length > 0 && <span className="mt-0.5 block text-xs text-muted">{scripturesOf(outline, points, p.label).join(" · ")}</span>}
                                {p.untitled && <span className="mt-0.5 block text-xs text-muted">Not titled · {p.untitled}. Check the words, then show it.</span>}
                                {!p.untitled && p.waiting && <span className="mt-0.5 block text-xs font-semibold text-accent">{p.waiting}.</span>}
                              </span>
                            )
                          )}
                          {p && !editing && (
                            <>
                              <IconButton label={`Edit or rename ${p.label}`} onClick={() => setEditingPoint({ key: p.label, label: p.label, title: p.title })}>
                                <Pencil size={13} />
                              </IconButton>
                              {isUp ? (
                                <button type="button" onClick={clear} title="Take it off the screen (Esc)" className="shrink-0 rounded-md px-2 py-1 console-action text-accent transition hover:bg-accent-fill/15">
                                  Take off
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!isLive}
                                  title={isLive ? undefined : "Turn on Live to show it"}
                                  onClick={() => showPoint(p)}
                                  className="shrink-0 rounded-md px-2 py-1 console-action text-accent transition hover:bg-accent-fill/15 disabled:opacity-40 disabled:hover:bg-transparent"
                                >
                                  Show
                                </button>
                              )}
                              <IconButton
                                label={`Dismiss ${p.label}`}
                                onClick={() => {
                                  logPoint("dismissed", p.label, { title: p.title });
                                  sermon.current.dismissed(p.label);
                                  outlineChanged();
                                  pointsRef.current = pointsRef.current.filter((x) => x.label !== p.label);
                                  setPoints(pointsRef.current);
                                  if (pointNextRef.current?.label === p.label) setPointNext(null);
                                }}
                              >
                                <X size={14} />
                              </IconButton>
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </div>
              )}
              {wordAsked && (
                <button
                  type="button"
                  onClick={() => {
                    showWord(wordAsked.english, wordAsked.verse, wordAsked.strong, wordAsked.byName);
                    setWordAsked(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg bg-accent-fill/10 px-3 py-2.5 text-left text-sm transition hover:bg-accent-fill/20"
                >
                  <Languages size={15} className="shrink-0 text-accent" />
                  <span className="flex-1">
                    Preacher asked about <b>{wordAsked.english}</b> in the {wordAsked.lang}
                  </span>
                  <span className="console-action text-accent">Show</span>
                </button>
              )}
              {live.notFound.map((n) => (
                <NotFoundCard key={n.key} n={n} onDismiss={live.dismissNotFound} />
              ))}
              {liveCards.map((d) => (
                <SuggestionCard
                  key={`live-${refKey(d.ref)}`}
                  bible={bible}
                  s={{ key: refKey(d.ref), ref: d.ref, confidence: d.confidence, kind: d.kind, at: 0, ...(d.translation && { translation: d.translation }) }}
                  quoteBible={live.quoteBible}
                  hearing
                  onShow={showCard}
                />
              ))}
              {cards.map((s, i) => (
                <SuggestionCard
                  key={s.key}
                  bible={bible}
                  s={s}
                  hotkey={i < 9 ? i + 1 : undefined}
                  onAir={onAirKey === s.key}
                  onShow={showCard}
                  onDismiss={live.dismiss}
                  quoteBible={live.quoteBible}
                />
              ))}
              {liveCards.length === 0 && cards.length === 0 && live.notFound.length === 0 && points.length === 0 && <EmptyState phase={live.phase} levelRef={live.levelRef} />}
            </div>
          </section>
  
          {/* Screen control */}
          {/* @container: the buttons below go icon-only when this panel is narrow. */}
          <section className="@container flex min-h-0 flex-col card">
            {/* Header: "Preview" on the left (Hide content in its place while live), the Live switch on the right. */}
            <div className="flex h-14 shrink-0 items-center gap-3 px-4">
              {isLive ? (
                <>
                  <h2 className="sr-only">Preview</h2>
                  {/* Hide content: the words off, the background kept (Esc); Show puts the same words back (Enter). */}
                  <button
                    type="button"
                    aria-label={cleared ? "Show content" : "Hide content"}
                    onClick={cleared ? showAgain : clear}
                    className="console-action inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-surface-2 px-2.5 transition hover:bg-surface-3 active:scale-[0.97]"
                  >
                    {cleared ? <Eye size={13} aria-hidden /> : <EyeOff size={13} aria-hidden />}
                    <span className="hidden @md:inline">{cleared ? "Show content" : "Hide content"}</span>
                    <Kbd>{cleared ? "Enter" : "Esc"}</Kbd>
                  </button>
                </>
              ) : (
                <h2 className="console-title whitespace-nowrap">Preview</h2>
              )}
              {/* The screens following the output, and how quickly. */}
              <ScreenReceipts token={token} />
              <div className="ml-auto flex items-center gap-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={isLive}
                  onClick={toggleLive}
                  className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-surface-2 pr-1.5 pl-2.5 font-mono text-[11px] font-medium tracking-[0.06em] uppercase transition hover:bg-surface-3 active:scale-[0.97]"
                >
                  Live
                  <Kbd>L</Kbd>
                  <SwitchTrack on={isLive} tone="live" small />
                </button>
                <InfoTip label="What Live does" attention={!isLive && elsewhere}>
                  {isLive
                    ? "Live: the verses you pick go straight to the screen. Hide content (Esc) takes the words off and keeps the background; turning Live off (L) blanks the screen."
                    : elsewhere
                      ? "Not live here: another computer is projecting. Turn on Live to project from this one instead (you're asked first)."
                      : "Not live: the screen is blank, and the verses you pick show in the preview only. Turn on Live, or press L, to put them on the screen."}
                </InfoTip>
              </div>
            </div>
  
          {/* The preview fills the panel at 16:9, with the stepper under it. */}
          <div className="flex min-h-0 flex-1 flex-col px-4 pb-4">
            <div className="flex min-h-0 flex-col sm:flex-1">
              <div className="flex h-[60vw] items-center justify-center [container-type:size] sm:h-auto sm:min-h-[110px] sm:flex-1 lg:min-h-[150px]">
                  <div className="flex w-[min(100cqw,calc(100cqh*16/9))] flex-col">
                  {/* Like a broadcast monitor: red outline and LIVE when it is on
                      the screen, PREVIEW when it is not. */}
                  <div
                    className={`relative aspect-video w-full overflow-hidden rounded-lg shadow-pop ${
                      previewLive ? "ring-2 ring-negative" : "ring-1 ring-line"
                    }`}
                  >
                    <SlideView slide={previewSlide} theme={qr ? undefined : display.scripture} study={pointOnAir || qr ? undefined : wordLinks} />
                    {!previewSlide && (
                      <span className="absolute inset-0 grid place-items-center text-xs font-semibold text-white/30">Screen is clear</span>
                    )}
                    {previewSlide && (
                      <span className="absolute top-2 left-2 flex items-center gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wider uppercase ${
                            previewLive ? "bg-negative text-white" : "bg-white/15 text-white/80"
                          }`}
                        >
                          {previewLive ? "Live" : "Preview"}
                        </span>
                        {/* How fast the last auto-shown verse went up, from the words being spoken. */}
                        {onAir && !pointOnAir && !qr && speechToScreen !== null && (
                          <Tooltip label="Last auto-shown verse: time from the words being spoken to the screens" side="bottom">
                            <span
                              className={`inline-flex h-[19px] items-center gap-1 rounded bg-black/55 px-1.5 text-[10px] font-bold tabular-nums ring-1 ring-white/15 backdrop-blur-sm ${
                                speechToScreen < 1000 ? "text-accent-fill" : "text-warning"
                              }`}
                            >
                              <Timer size={11} /> {(speechToScreen / 1000).toFixed(2)} s
                            </span>
                          </Tooltip>
                        )}
                      </span>
                    )}
                    {/* The take-down countdown: on this preview only, never on the projector. */}
                    {(onAir || pointOnAir) && !qr && auto && takeDown.mode !== "manual" && (
                      <TakeDownBadge kept={kept} reading={reading} left={takeDownLeft} total={takeDown.seconds} onToggle={() => setKept((v) => !v)} />
                    )}
                  </div>
                  </div>
                </div>
            </div>
            {/* Under the preview: the stepper on the left, sending the output to
                the projector on the right; on a narrow panel the buttons wrap
                below (outside the preview's box, which shrinks to make room). */}
            <div className="mt-3 flex shrink-0 flex-wrap items-center gap-2">
              <div className="flex min-w-0 items-center gap-2 overflow-x-auto">
                  {/* The stepper and word study only once there's a verse to move from or study. */}
                  {selectedSlide && (
                  <div className="inline-flex h-10 shrink-0 items-center rounded-full bg-surface-2 p-0.5">
                    <IconButton label="Previous verse (←)" onClick={() => step(-1)} className="h-9 w-9 text-ink hover:bg-surface-3">
                      <ChevronLeft size={18} />
                    </IconButton>
                    <span className="min-w-28 px-2 text-center text-sm font-bold text-ink tabular-nums">{selectedSlide.label}</span>
                    <IconButton label="Next verse (→)" onClick={() => step(1)} className="h-9 w-9 text-ink hover:bg-surface-3">
                      <ChevronRight size={18} />
                    </IconButton>
                  </div>
                  )}
                  {previous && selectedSlide?.kind === "word" ? (
                    // A word's card up: the way back to the verse, said plainly.
                    <Tooltip label={`Back to ${previous.slides[previous.index]?.label ?? "the verse"} (Backspace)`}>
                      <button
                        type="button"
                        onClick={() => putUp(previous, "step")}
                        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-accent-fill/15 px-3 text-sm font-semibold text-accent transition hover:bg-accent-fill/25"
                      >
                        <Undo2 size={15} /> Back to verse
                      </button>
                    </Tooltip>
                  ) : previous ? (
                    <Tooltip label={`Back to ${previous.slides[previous.index]?.label ?? "the last verse"} (Backspace)`}>
                      <IconButton label="Back to the previous verse (Backspace)" onClick={() => putUp(previous, "step")} className="h-10 w-10 text-muted hover:bg-surface-2 hover:text-ink">
                        <Undo2 size={16} />
                      </IconButton>
                    </Tooltip>
                  ) : null}
                  {selectedSlide && (
                  <Tooltip label={studyOn ? "Word study on: clicking a dotted word in the preview puts its Hebrew or Greek on the screen. Click to turn off (and go back to the verse)" : "Word study: the Hebrew or Greek behind the verse's words"}>
                    <button
                      type="button"
                      aria-pressed={studyOn}
                      onClick={toggleStudy}
                      className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition ${
                        studyOn ? "bg-accent-fill/15 text-accent" : "text-muted hover:bg-surface-2 hover:text-ink"
                      }`}
                    >
                      {studyOn && !study && !studyError ? <Dots /> : <Languages size={15} />}
                      <span className={BUTTON_LABEL}>{studyOn ? "Hebrew/Greek on" : "Hebrew/Greek"}</span>
                    </button>
                  </Tooltip>
                  )}
                  {selection && selection.slides.length > 1 && (
                    <ol className="flex shrink-0 gap-1.5">
                      {selection.slides.map((sl, i) => (
                        <li key={sl.label + i}>
                          <button
                            onClick={() => putUp({ ...selection, index: i }, "step")}
                            className={`h-7 rounded-full px-3 font-mono text-[11px] font-medium transition ${
                              i === selection.index ? "bg-accent-fill text-on-accent" : "bg-surface-2 text-muted hover:text-ink"
                            }`}
                          >
                            {i + 1}/{selection.slides.length}
                          </button>
                        </li>
                      ))}
                    </ol>
                  )}
              </div>
              {outputUrl && (
                <div className="ml-auto flex items-center gap-1">
                    <Tooltip label="Open the output page in a new tab">
                      <a
                        href={outputUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="Open the output page in a new tab"
                        className="grid h-10 w-10 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-ink"
                      >
                        <ExternalLink size={16} />
                      </a>
                    </Tooltip>
                    {/* The projector window isn't filling its screen (the address bar shows): one click here fixes it. */}
                    {projectorOpen && !projectorFull && (
                      <Tooltip label="Fill projector screen: the projector window isn't full screen yet">
                        <Button size="sm" variant="outline" className="h-10" onClick={fillProjectorScreen} aria-label="Fill projector screen">
                          <Maximize size={14} /> <span className={BUTTON_LABEL}>Fill projector screen</span>
                        </Button>
                      </Tooltip>
                    )}
                    {projectorOpen ? (
                      <Tooltip label="Stop projecting: close the projector window">
                        <Button size="sm" variant="secondary" className="h-10" onClick={stopPresenting} aria-label="Stop projecting">
                          <Presentation size={16} /> <span className={BUTTON_LABEL}>Stop projecting</span>
                        </Button>
                      </Tooltip>
                    ) : (
                      <Button size="sm" className="h-10" loading={presenting} onClick={present} title="Open on the projector">
                        <Presentation size={16} /> Project
                      </Button>
                    )}
                    {canEditDisplay && !notStarted && <DisplayQuick churchId={churchId} kind="scripture" display={display} onChange={setDisplay} labelClassName={BUTTON_LABEL} />}
                </div>
              )}
            </div>
          </div>
          </section>
        </div>

        <TranscriptStrip segments={live.segments} partialText={live.partialText} partialDetections={live.partial.detections} phase={live.phase} />
        </div>
      </div>

      {/* Bible sidebar: find a verse, then browse its chapter. */}
      <SideColumn>
      {/* Not in a narrow window (split screen): the Bible keeps the room. */}
      <div className="hidden lg:contents">
      <TodayScriptures
        refs={plan.refs}
        bible={bible}
        translations={translations}
        translationId={translation}
        error={plan.error}
        onSave={(next) => void plan.save(next)}
        // In the translation chosen for it, as a verse quoted in it would be.
        onShow={(ref, inTranslation) => showRef(ref, "search", inTranslation ? { key: refKey(ref), ref, confidence: 1, kind: "explicit", at: Date.now(), translation: inTranslation } : undefined)}
      />
      </div>
      <aside className="flex min-h-[460px] flex-1 flex-col gap-3 card p-3 sm:min-h-0">
        <div className="flex items-center gap-2 px-1 pt-1">
          <h2 className="console-title">Bible</h2>
          <Dropdown
            ariaLabel="Translation"
            value={translation}
            onChange={chooseTranslation}
            options={pickerList.map((t) => ({ value: t.id, label: t.short, hint: t.name }))}
            starred={stars}
            onStar={(id) => void toggleStar(id)}
            icon={switching ? <Dots className="text-muted" /> : undefined}
            className="ml-auto h-9 w-28 text-sm font-bold"
            align="right"
          />
        </div>
        {/* A translation the preacher named. */}
        {asked &&
          (asked.switched ? (
            <p className="flex items-center gap-2 rounded-lg bg-accent-fill/10 px-3 py-2 text-sm">
              <AudioLines size={15} className="shrink-0 text-accent" />
              <span>
                {unavailable === asked.short ? (
                  <>
                    Heard <b>{asked.short}</b>. Staying on <b>{bible?.short ?? "this one"}</b> for now.
                  </>
                ) : switching ? (
                  <>
                    Heard <b>{asked.short}</b>, loading it…
                  </>
                ) : (
                  <>
                    Heard <b>{asked.short}</b>, switched to it.
                  </>
                )}
              </span>
            </p>
          ) : asked.id ? (
            <button
              type="button"
              onClick={() => {
                setTranslation(asked.id!);
                setAsked({ ...asked, switched: true });
              }}
              className="flex items-center gap-2 rounded-lg bg-accent-fill/10 px-3 py-2 text-left text-sm transition hover:bg-accent-fill/20"
            >
              <AudioLines size={15} className="shrink-0 text-accent" />
              <span className="flex-1">
                Preacher asked for <b>{asked.short}</b>
              </span>
              <span className="console-action text-accent">Switch</span>
            </button>
          ) : (
            <p className="flex items-center gap-2 rounded-lg bg-warning/12 px-3 py-2 text-sm text-warning">
              <TriangleAlert size={15} className="shrink-0" />
              <span>
                Preacher asked for <b>{asked.short}</b>, which isn&apos;t available.
              </span>
            </p>
          ))}
        {/* Search: the same box as every console's (components/search-field), with the button that shows the verse, and what it found under it. */}
        <form onSubmit={submitSearch} className="inset-field shrink-0 rounded-xl bg-surface-2">
          <SearchField
            flush
            label="Find a verse"
            inputRef={searchBox}
            value={query}
            onChange={(e) => typeQuery(e.target.value)}
            onKeyDown={onSearchKey}
            onBlur={gaveUp}
            aria-autocomplete="list"
            aria-controls={bookChoices.length > 0 ? "search-books" : undefined}
            placeholder="Find a verse, e.g. John 3 16"
            enterKeyHint="go"
            end={
              <button
                type="submit"
                disabled={!searchRef && bookChoices.length === 0 && wordHits.length === 0}
                aria-label="Show this verse"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent-fill text-on-accent transition hover:brightness-110 disabled:bg-surface-3 disabled:text-faint"
              >
                <ArrowUp size={16} />
              </button>
            }
          />
          {query.trim() && (
            <div className="border-t border-line p-1.5 text-sm">
              {bookChoices.length > 0 && bible ? (
                // The books it could be: the highlighted one is what Space, Tab or Enter takes.
                <ul id="search-books" role="listbox" aria-label="Books">
                  {bookChoices.map((b, i) => (
                    <li key={b} role="option" aria-selected={i === pick}>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          complete(i);
                          searchBox.current?.focus();
                        }}
                        onMouseEnter={() => setPick(i)}
                        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition ${i === pick ? "bg-ink/5" : ""}`}
                      >
                        <span className={`min-w-0 flex-1 font-semibold ${i === pick ? "text-accent" : ""}`}>{bookLabel(b) === "Psalm" ? "Psalms" : bookLabel(b)}</span>
                        <span className="text-xs text-faint">
                          {shapeOf(bible).chapters(b)} chapter{shapeOf(bible).chapters(b) === 1 ? "" : "s"}
                        </span>
                        {i === pick && <Kbd>Space</Kbd>}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : wordHits.length > 0 ? (
                // The verses with those words: the highlighted one is what Enter shows.
                <ul role="listbox" aria-label="Verses with those words">
                  {wordHits.map((h, i) => (
                    <li key={formatRef(h.ref)} role="option" aria-selected={i === wordPick}>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          logSearch(query, wordHits.length, h.ref);
                          showRef(h.ref, "search");
                          typeQuery("");
                          searchBox.current?.blur();
                        }}
                        onMouseEnter={() => setPick(i)}
                        className={`flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left transition ${i === wordPick ? "bg-ink/5" : ""}`}
                      >
                        <p className="line-clamp-2 min-w-0 flex-1">
                          <span className="font-bold text-accent">{formatRef(h.ref)}</span> <span className="font-serif text-muted">{h.text}</span>
                        </p>
                        {i === wordPick && <Kbd>Enter</Kbd>}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : searchRef && bible ? (
                // Clicking the result does the same as pressing Enter.
                <button
                  type="submit"
                  className="flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition hover:bg-ink/5 active:scale-[0.99]"
                >
                  <p className="line-clamp-2 min-w-0 flex-1">
                    <span className="font-bold text-accent">{formatRef(searchRef)}</span>{" "}
                    <span className="font-serif text-muted">
                      {versesFor(bible, searchRef.verseStart ? searchRef : { ...searchRef, verseStart: 1 })[0]?.text}
                    </span>
                  </p>
                  <Kbd>Enter</Kbd>
                </button>
              ) : (
                <p className="px-3 py-2.5 text-faint">{searchNote ?? (/[a-z]{2,}\s+[a-z]{2,}/i.test(query) ? "No verse found with those words." : "No reference recognised yet.")}</p>
              )}
            </div>
          )}
        </form>
        {browse && bible ? (
          <ChapterList
            bible={bible}
            book={browse.book}
            chapter={browse.chapter}
            selected={selection && selection.ref.book === browse.book && selection.ref.chapter === browse.chapter ? selectedSlide : null}
            onPick={pickVerse}
            onMove={moveChapter}
            typed={typedVerse}
            note={jumpNote}
          />
        ) : (
          <div className="flex min-h-[200px] flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-line-strong px-6 text-center sm:min-h-0">
            <BibleArt size={48} className="text-ink" />
            <p className="mt-3 text-sm font-semibold">Search a Bible verse</p>
          </div>
        )}
      </aside>
      </SideColumn>
    </div>
  );
}

// ---------------------------------------------------------------------------

/**
 * On the preview's top-right corner (never the projector): when the verse
 * comes off the screen on its own, with a thin bar along the bottom running
 * down. Clicking it (or K) keeps the verse up until the next one.
 */
function TakeDownBadge({ kept, reading, left, total, onToggle }: { kept: boolean; reading: boolean; left: number | null; total: number; onToggle: () => void }) {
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

function ControlBar({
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
      <label className="flex min-w-0 items-center">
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
          className="h-9 w-48 max-w-full text-sm font-semibold @[50rem]:w-56 @[64rem]:w-80"
        />
      </label>
      {/* Test mic is on the start card (PreServiceChecks): the meter here moves with it. */}

      <div className="ml-auto flex items-center gap-3">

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
        {design}
      </div>
    </div>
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
        <Button className="mt-5 w-full" onClick={() => void live.start()} loading={starting} disabled={!ready}>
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
const SOUND_PEAK = 0.05;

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
    <li className="flex min-h-9 items-center gap-2.5">
      {ok ? <CircleCheck size={17} className="shrink-0 text-accent" /> : <Circle size={17} className="shrink-0 text-faint" />}
      <span className={`min-w-0 flex-1 ${ok ? "text-ink" : "text-muted"}`}>{text}</span>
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
          <Button size="sm" variant="outline" className="h-8!" onClick={() => void live.toggleTest()}>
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
            <Button size="sm" variant="outline" className="h-8!" loading={presenting} onClick={onPresent}>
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
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the sidebar's slot exists only once the page is in the browser
  useEffect(() => setSlot(document.getElementById(SIDE_ACTIONS_ID)), []);
  // One service, listened to by one console (the others follow it): its
  // button only, shown even while another tab is open, to end the service
  // from anywhere.
  if (!slot || live.following || (live.phase !== "live" && live.phase !== "ending")) return null;
  return createPortal(
    // Red, like stopping a recording: End service and End worship.
    <button
      type="button"
      aria-label={label}
      disabled={live.phase === "ending"}
      onClick={async () => {
        if (await confirmDialog({ title: confirmTitle, body: confirmBody, confirmLabel: label })) void live.end("operator");
      }}
      className={`${SIDE_BUTTON} bg-negative text-white shadow-card hover:brightness-110 disabled:opacity-70`}
    >
      {live.phase === "ending" ? <LoaderCircle size={18} className="animate-spin" /> : <Square size={14} className="fill-current" />}
      <SideLabel danger icon={live.phase === "ending" ? <LoaderCircle size={18} className="animate-spin" /> : <Square size={14} className="mx-[2px] fill-current" />} label={live.phase === "ending" ? "Ending…" : label} />
    </button>,
    slot,
  );
}

// Draws straight to the DOM on each animation frame from the hook's level
// ref, so audio-rate updates never re-render React.
/**
 * Button words that give way to the icon alone when the Preview panel is
 * narrow (each button's title still says what it does). Present keeps its
 * word: it never shows alongside Fill projector screen and Stop presenting.
 */
const BUTTON_LABEL = "hidden @[34rem]:inline";

/**
 * The microphone's level, filling the input picker behind its name (the
 * Dropdown's backdrop): a tint that moves with the sound, red when it's too
 * loud, and a thin line at the peaks. Drawn straight to the page each frame
 * (transform only, so nothing is laid out again), never through React.
 */
export function LevelFill({
  levelRef,
  active,
}: {
  levelRef: React.RefObject<{ rms: number; peak: number }>;
  active: boolean;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const tick = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Speech sits around -30 to -12 dBFS; map -60..0 dB onto the width.
    const part = (v: number) => (v > 0 ? Math.max(0, Math.min(1, (20 * Math.log10(v) + 60) / 60)) : 0);
    if (!active) {
      if (bar.current) bar.current.style.transform = "scaleX(0)";
      if (tick.current) tick.current.style.opacity = "0";
      return;
    }
    let raf = 0;
    let wasHot = false;
    const draw = () => {
      const { rms, peak } = levelRef.current;
      const hot = peak >= 0.98;
      if (bar.current) bar.current.style.transform = `scaleX(${part(rms)})`;
      if (tick.current) {
        tick.current.style.opacity = peak > 0 ? "1" : "0";
        // Kept inside the rounded end.
        const width = tick.current.parentElement?.clientWidth ?? 0;
        tick.current.style.transform = `translateX(${Math.min(part(peak) * width, width - 14).toFixed(1)}px)`;
      }
      if (hot !== wasHot) {
        wasHot = hot;
        bar.current?.classList.toggle("bg-negative/25", hot);
        bar.current?.classList.toggle("bg-accent-fill/25", !hot);
        tick.current?.classList.toggle("bg-negative", hot);
        tick.current?.classList.toggle("bg-accent-fill", !hot);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [active, levelRef]);

  return (
    <span className="absolute inset-0 block" title="Input level (red: too loud)">
      <div ref={bar} className="absolute inset-0 origin-left bg-accent-fill/25 will-change-transform" style={{ transform: "scaleX(0)" }} />
      <div ref={tick} className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-accent-fill opacity-0 will-change-transform" />
    </span>
  );
}

function PanelTitle({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <div className="flex h-12 shrink-0 items-center justify-between gap-3 px-4">
      <h2 className="console-title truncate whitespace-nowrap">{title}</h2>
      {right}
    </div>
  );
}

function confidence(c: number): { level: 1 | 2 | 3; label: string } {
  if (c >= 0.85) return { level: 3, label: "Clear" };
  if (c >= 0.6) return { level: 2, label: "Likely" };
  return { level: 1, label: "Check" };
}

// After beautifului.dev's recommendation card: the suggestion, a confidence
// meter, and the actions. Memoised, with stable handlers from the console,
// so a new partial transcript re-renders only the cards that changed.
const SuggestionCard = memo(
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
          onAir ? "bg-surface-2 shadow-[inset_0_0_0_2px_var(--accent-fill)]" : hearing ? "bg-surface-2/60" : "bg-surface-2 hover:bg-surface-3"
        }`}
      >
        <div className="flex items-start gap-3">
          <button onClick={show} disabled={hearing} className="min-w-0 flex-1 text-left disabled:cursor-default">
            <h3 className="flex items-center gap-2 text-lg leading-tight font-bold">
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
              <SignalBars level={conf.level} label={conf.label} />
              {s.kind === "followup" && <Chip>Follow-up</Chip>}
              {s.kind === "quote" && <Chip>From its words</Chip>}
              {s.kind === "paraphrase" && <Chip>In their own words</Chip>}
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
    a.hearing === b.hearing &&
    a.hotkey === b.hotkey &&
    a.onAir === b.onAir &&
    a.bible === b.bible &&
    a.onShow === b.onShow &&
    a.onDismiss === b.onDismiss,
);

// The chapter being browsed, verse by verse. Click a verse (or type its number
// anywhere) to select it. Only verses on the current slide are highlighted.
const ChapterList = memo(function ChapterList({
  bible,
  book,
  chapter,
  selected,
  onPick,
  onMove,
  typed,
  note,
}: {
  bible: Translation;
  book: number;
  chapter: number;
  selected: Slide | null;
  onPick: (book: number, chapter: number, verse: number) => void;
  onMove: (dir: 1 | -1) => void;
  /** Digits typed so far for a verse jump. */
  typed: string;
  /** Where the last jump landed, shown briefly. */
  note: { text: string; ok: boolean } | null;
}) {
  const verses = bible.books[book]?.[chapter - 1] ?? [];
  const on = new Set(selected?.lines.map((l) => l.verse) ?? []);
  const first = selected?.lines[0]?.verse;
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (first) list.current?.querySelector<HTMLElement>(`[data-verse="${first}"]`)?.scrollIntoView({ block: "nearest" });
  }, [first, book, chapter]);

  return (
    <div className="flex min-h-[200px] flex-1 flex-col overflow-hidden rounded-lg bg-surface-2 sm:min-h-0">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-line pr-1.5 pl-4">
        <span className="font-bold whitespace-nowrap">{formatRef({ book, chapter })}</span>
        {/* What's typed shows here as it's typed, then where it landed. */}
        {typed ? (
          <span className="inline-flex h-6 items-center rounded-full bg-accent-fill px-2.5 text-xs font-bold text-on-accent tabular-nums">
            Verse {typed}
            <span className="ml-0.5 inline-block h-3 w-[2px] animate-pulse bg-on-accent" />
          </span>
        ) : note ? (
          <span
            className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-bold ${note.ok ? "bg-accent-fill/15 text-accent" : "bg-negative/15 text-negative"}`}
          >
            {note.ok ? "→ " : ""}
            {note.text}
          </span>
        ) : (
          <span className="hidden truncate text-xs text-faint 2xl:inline">Type a verse number to jump</span>
        )}
        <IconButton label="Previous chapter" onClick={() => onMove(-1)} className="ml-auto h-8 w-8">
          <ChevronLeft size={17} />
        </IconButton>
        <IconButton label="Next chapter" onClick={() => onMove(1)} className="h-8 w-8">
          <ChevronRight size={17} />
        </IconButton>
      </div>
      <ol ref={list} className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {verses.map((raw, i) => {
          const v = i + 1;
          // A block printed as one ("1-5", The Message): one row, numbered 1–5.
          const block = mergedAt(bible, book, chapter, v);
          if (block && v !== block.from) return null;
          const text = block ? block.text : raw;
          const active = on.has(v);
          return (
            <li key={v}>
              <button
                type="button"
                data-verse={v}
                onClick={() => onPick(book, chapter, v)}
                className={`flex w-full gap-3 rounded-md px-2.5 py-1.5 text-left text-sm leading-snug transition ${
                  active ? "bg-accent-fill/15 text-ink shadow-[inset_0_0_0_1px_var(--accent-fill)]" : "text-muted hover:bg-ink/5 hover:text-ink"
                }`}
              >
                <span className={`${block ? "w-auto min-w-6" : "w-6"} shrink-0 text-right text-xs font-bold tabular-nums ${active ? "text-accent" : "text-faint"}`}>{block ? `${v}–${block.to}` : v}</span>
                {text ? <span className="font-serif">{text}</span> : <span className="text-faint italic">Not included in this translation</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
});

// Heard, but not in the Bible: says why nothing showed, so the operator
// knows the preacher misspoke rather than the app missing it.
function NotFoundCard({ n, onDismiss }: { n: NotFound; onDismiss: (key: string) => void }) {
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

function EmptyState({ phase, levelRef }: { phase: string; levelRef: React.RefObject<{ rms: number; peak: number }> }) {
  return (
    <div className="flex h-full min-h-48 flex-col items-center justify-center px-6 text-center">
      {phase === "live" ? (
        <>
          {/* Ripples with the sound coming in (components/listening-orb.tsx). */}
          <ListeningOrb levelRef={levelRef} />
          <p className="mt-3 max-w-xs text-sm text-muted">Verses appear here as they&apos;re spoken.</p>
        </>
      ) : null}
    </div>
  );
}

// Memoised, and the words being heard drawn by PartialLine alone: they change
// several times a second, and nothing else here needs to redraw for them.
const TranscriptStrip = memo(function TranscriptStrip({
  segments,
  partialText,
  partialDetections,
  phase,
}: {
  segments: { seq: number; text: string; detections: Detection[] }[];
  partialText: LiveValue<string>;
  partialDetections: Detection[];
  phase: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const hearing = useLiveValue(partialText) !== "";
  useEffect(() => {
    const scroll = () => {
      const el = box.current;
      if (el) el.scrollTop = el.scrollHeight;
    };
    scroll();
    return partialText.subscribe(scroll);
  }, [segments, partialText]);

  return (
    // Not in a narrow window (split screen): the controls keep the room.
    <section className="hidden shrink-0 card lg:block">
      <PanelTitle title="Live transcript" />
      <div ref={box} className="h-24 overflow-y-auto [@media(max-height:760px)]:h-14 px-4 pb-3 text-[15px] leading-relaxed">
        {segments.length === 0 && !hearing && (
          <p className="text-faint">{phase === "live" ? "Waiting for speech." : "The sermon transcript scrolls here during a service."}</p>
        )}
        {segments.map((s) => (
          <Highlighted key={s.seq} text={s.text} detections={s.detections} />
        ))}
        <PartialLine text={partialText} detections={partialDetections} />
      </div>
    </section>
  );
});

function PartialLine({ text, detections }: { text: LiveValue<string>; detections: Detection[] }) {
  const now = useLiveValue(text);
  // The references were found in these words; once the words move on, they may not fit.
  const fit = detections.filter((d) => d.end <= now.length);
  return now ? <Highlighted text={now} detections={fit} dim /> : null;
}

// Memoised so finished segments are not re-rendered for each partial.
const Highlighted = memo(function Highlighted({ text, detections, dim }: { text: string; detections: Detection[]; dim?: boolean }) {
  const parts: React.ReactNode[] = [];
  let at = 0;
  const spans = [...new Map(detections.map((d) => [`${d.start}-${d.end}`, d])).values()].sort((a, b) => a.start - b.start);
  for (const d of spans) {
    if (d.start < at) continue;
    parts.push(text.slice(at, d.start));
    parts.push(
      <mark key={d.start} className="rounded bg-accent-fill/20 px-0.5 font-semibold text-accent">
        {text.slice(d.start, d.end)}
      </mark>,
    );
    at = d.end;
  }
  parts.push(text.slice(at));
  return <span className={dim ? "text-muted" : ""}>{parts} </span>;
});

/**
 * Today's scriptures: the sermon's passages, typed in before the service
 * (several at once, separated by commas). Each is a button that puts it up;
 * while listening, a reference to one, or its words read, goes up as clear.
 */
function TodayScriptures({
  refs,
  bible,
  translations,
  translationId,
  error,
  onSave,
  onShow,
}: {
  refs: string[];
  bible: Translation | null;
  translations: TranslationInfo[];
  /** The translation on screen: each verse added is in it unless another is chosen. */
  translationId: string;
  error: string;
  onSave: (next: string[]) => void;
  onShow: (ref: VerseRef, translation?: string) => void;
}) {
  const [text, setText] = useState("");
  const [bad, setBad] = useState("");
  const [pick, setPick] = useState(0);
  // The translation the preacher reads from, chosen here (else the one on screen).
  const [chosen, setChosen] = useState<string | null>(null);
  const inTranslation = chosen && translations.some((t) => t.id === chosen) ? chosen : translationId;
  const box = useRef<HTMLInputElement>(null);
  const shortOf = (id?: string) => (id ? (translations.find((t) => t.id === id)?.short ?? id.toUpperCase()) : "");
  // A translation typed after the verse ("Romans 8:28 NLT"): taken off, and chosen for it.
  const typedTranslation = useCallback(
    (part: string): { text: string; translation?: string } => {
      const m = part.match(/^(.*\d)\s+([a-z][a-z0-9-]{1,9})$/i);
      const t = m && translations.find((x) => x.id.toLowerCase() === m[2].toLowerCase() || x.short.toLowerCase() === m[2].toLowerCase());
      return t ? { text: m![1], translation: t.id } : { text: part };
    },
    [translations],
  );
  const add = (all = text) => {
    if (!bible) return;
    const shape = shapeOf(bible);
    const next = [...refs];
    const wrong: string[] = [];
    const notes: string[] = [];
    for (const raw of all.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean)) {
      const { text: part, translation: typed } = typedTranslation(raw);
      // Exactly as typed: a verse that doesn't exist isn't swapped for one that does.
      const read = exactRef(part, shape);
      if (!read || "note" in read) {
        wrong.push(raw);
        if (read) notes.push(read.note);
        continue;
      }
      const label = formatRef(read.ref);
      const entry = joinEntry(label, typed ?? inTranslation);
      // Added again in another translation: that one now.
      const at = next.findIndex((e) => splitEntry(e).text === label);
      if (at === -1) next.push(entry);
      else next[at] = entry;
    }
    setBad(wrong.length ? notes.join(" ") || `Not a reference: ${wrong.join(", ")}` : "");
    if (next.join("\n") !== refs.join("\n")) onSave(next.slice(0, MAX_PLAN));
    setText(wrong.join(", "));
    setPick(0);
  };

  // Assisted, as the search is: the reference being typed (after the last
  // comma) gets the books it could be, then the verse it names with its
  // words, so a wrong number shows before it's added; a few of a verse's
  // words find it too ("lord is my shepherd").
  const before = text.slice(0, text.search(/[^,;]*$/));
  const typing = text.slice(before.length).replace(/^\s+/, "");
  const shape = bible ? shapeOf(bible) : null;
  // The verses' words got ready in the background, so the first search doesn't freeze the console.
  useEffect(() => {
    if (bible) void warmWords(bible);
  }, [bible]);
  // The search runs behind the typing: each key shows at once, the list follows (a few milliseconds).
  const searching = useDeferredValue(typing);
  // Worked out when the words change, not each time the console redraws (a search of the whole Bible).
  const { books, rows, note } = useMemo((): { books: number[]; rows: ({ book: number } | { ref: VerseRef; text: string })[]; note?: string } => {
    const none = { books: [], rows: [] };
    if (!bible || !searching.trim()) return none;
    const sh = shapeOf(bible);
    const books = typingBook(searching) && !/\s$/.test(searching) ? suggestBooks(searching, sh) : [];
    if (books.length) return { books, rows: books.map((book) => ({ book })) };
    // ("Romans 8:28 NLT": the verse, the translation chosen with it.)
    const read = exactRef(typedTranslation(searching).text, sh);
    if (read && "note" in read) return { books, rows: [], note: read.note };
    if (read) return { books, rows: [{ ref: read.ref, text: versesFor(bible, read.ref.verseStart ? read.ref : { ...read.ref, verseStart: 1 })[0]?.text ?? "" }] };
    return { books, rows: findTyped(searching, bible) };
  }, [bible, searching, typedTranslation]);
  const at = Math.min(pick, Math.max(0, rows.length - 1));
  const choose = (i: number) => {
    const row = rows[i];
    if (!row || !shape) return;
    if ("book" in row) {
      const done = completeOnSpace(typing, shape, i);
      if (done.text) setText(`${before}${before ? " " : ""}${done.text}`);
      setPick(0);
    } else {
      // A translation typed after it goes with it.
      const typed = typedTranslation(typing).translation;
      add(`${before}${formatRef(row.ref)}${typed ? ` ${typed}` : ""}`);
    }
    box.current?.focus();
  };
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && rows.length > 1) {
      e.preventDefault();
      setPick((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length);
    } else if (e.key === "Tab" && books.length && shape) {
      // Tab takes the highlighted book. (Not Space here: words of a verse are typed too.)
      e.preventDefault();
      choose(at);
    } else if (e.key === " " && shape && /\d$/.test(typing)) {
      // "Psalm 23" then Space: "Psalm 23:". After a verse, Space is a space:
      // a translation can follow ("John 3:16 NLT").
      const done = completeOnSpace(typing, shape);
      if (done.text?.endsWith(":")) {
        e.preventDefault();
        setText(`${before}${before ? " " : ""}${done.text}`);
      }
    } else if (e.key === "Escape") {
      setText("");
    }
  };
  return (
    <section className="card p-3">
      <div className="flex items-center gap-2 px-1">
        <h2 className="console-title">Today&apos;s scriptures</h2>
        <InfoTip label="What today's scriptures do">
          Add the sermon&apos;s passages before the service. Each goes up when the preacher reads it, in the translation you set for it.
        </InfoTip>
      </div>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          // Enter takes what's highlighted: a book, the verse named, or a verse found by its words.
          // (The list a key behind the box: what's typed, read exactly, never an older match.)
          if (rows.length && searching === typing) choose(at);
          else add();
        }}
      >
        {/* One field: the verse, and at its end the translation the preacher reads from (the verse shows in it). */}
        <div className="flex h-9 min-w-0 flex-1 items-center rounded-lg bg-surface-2 ring-1 ring-line field-glow">
          <input
            ref={box}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setPick(0);
              setBad("");
            }}
            onKeyDown={onKey}
            placeholder="Gen 1:1"
            aria-label="Add today's scriptures"
            aria-autocomplete="list"
            aria-controls={rows.length ? "today-choices" : undefined}
            autoComplete="off"
            spellCheck={false}
            className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm outline-none placeholder:text-faint"
          />
          <Dropdown
            ariaLabel="Translation for these verses"
            value={inTranslation}
            onChange={setChosen}
            options={translations.map((t) => ({ value: t.id, label: t.short }))}
            align="right"
            className="mr-1 h-7 shrink-0 text-xs font-bold"
          />
        </div>
        <Button size="sm" type="submit" className="h-9!" disabled={!text.trim() || !bible}>
          Add
        </Button>
      </form>
      {typing.trim() && bible && (
        <div className="mt-1.5 text-sm">
          {rows.length ? (
            <ul id="today-choices" role="listbox" aria-label={books.length ? "Books" : "Verses"}>
              {rows.map((row, i) => (
                <li key={"book" in row ? `b${row.book}` : formatRef(row.ref)} role="option" aria-selected={i === at}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setPick(i)}
                    onClick={() => choose(i)}
                    className={`flex w-full items-start gap-3 rounded-lg px-2.5 py-2 text-left transition ${i === at ? "bg-ink/5" : ""}`}
                  >
                    {"book" in row ? (
                      <>
                        <span className={`min-w-0 flex-1 font-semibold ${i === at ? "text-accent" : ""}`}>{bookLabel(row.book) === "Psalm" ? "Psalms" : bookLabel(row.book)}</span>
                        <span className="text-xs text-faint">
                          {shape!.chapters(row.book)} chapter{shape!.chapters(row.book) === 1 ? "" : "s"}
                        </span>
                      </>
                    ) : (
                      <p className="line-clamp-2 min-w-0 flex-1">
                        <span className="font-bold text-accent">{formatRef(row.ref)}</span> <span className="font-serif text-muted">{row.text}</span>
                      </p>
                    )}
                    {i === at && <Kbd>{"book" in row ? "Tab" : "Enter"}</Kbd>}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className={`px-2.5 py-2 ${note ? "font-semibold text-warning" : "text-faint"}`}>{note ?? (/\d/.test(typing) ? "Not a reference yet: check the chapter and verse." : "Type a book, or a few words of the verse.")}</p>
          )}
        </div>
      )}
      {(bad || error) && <p className="mt-1.5 px-1 text-xs font-semibold text-warning">{bad || error}</p>}
      {refs.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {refs.map((r) => {
            const { text: label, translation: tr } = splitEntry(r);
            const ref = bible ? parseSearch(label, shapeOf(bible)) : null;
            return (
              <li key={r} className="inline-flex items-center rounded-full bg-surface-2 ring-1 ring-line">
                <button type="button" disabled={!ref} onClick={() => ref && onShow(ref, tr)} title={`Show ${label}${tr ? ` in the ${shortOf(tr)}` : ""}`} className="h-8 pr-1 pl-3 text-xs font-bold hover:text-accent">
                  {label}
                  {tr && <span className="ml-1 font-semibold text-faint">· {shortOf(tr)}</span>}
                </button>
                <button type="button" aria-label={`Remove ${label}`} onClick={() => onSave(refs.filter((x) => x !== r))} className="grid h-8 w-7 place-items-center rounded-full text-muted hover:text-negative">
                  <X size={12} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
