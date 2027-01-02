"use client";

import { BibleArt } from "@/components/console-art";
import { ScreenReceipts } from "@/components/screen-receipts";
import { AudioLines, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ExternalLink, Eye, EyeOff, Languages, ListOrdered, Maximize, Pencil, Plus, Presentation, Timer, TriangleAlert, Undo2, WifiOff, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { askToGoLive, mayProjectHere } from "@/lib/live/present-check";
import { DisplayQuick } from "@/components/display-quick";
import { Dropdown } from "@/components/dropdown";
import { SlideView, type WordLinks } from "@/components/slide-view";
import { cleanDisplay, sameDisplay, type DisplaySettings } from "@/lib/display/theme";
import { Button, Dots, IconButton, Kbd } from "@/components/ui";
import { AutoLive } from "@/lib/live/auto-live";
import { AUTO_MIN_CONFIDENCE, AutoShow, eligible, HAND_HOLD_MS, LATE_MS, TakeDowns } from "@/lib/live/auto-show";
import { PRAYER_HOLD_MS, PrayerWatch } from "@/lib/live/prayer";
import { ServicePartWatch } from "@/lib/live/service-part";
import { outbox } from "@/lib/live/outbox";
import { OPEN_VERSE_EVENT, takeOpenVerse } from "@/lib/live/open-verse";
import { asksForScreen, BRING_BACK_MS, cleanTakeDown, PUT_BACK_MS, isReading, isTalkedAbout, verseKeywords, versePhrases, waitingSince, type TakeDown } from "@/lib/live/take-down";
import { lastSpokenTranslation, matchSpokenTranslation } from "@/lib/scripture/spoken-translations";
import { findTranslation, starredFirst, type TranslationInfo } from "@/lib/scripture/translations";
import { useLoaded } from "../load-steps";
import { useFreshTranslations } from "@/lib/scripture/use-fresh-translations";
import { closeProjector, fillProjectorScreen, presentOnProjector, useProjectorOpen } from "@/lib/live/present";
import { CONSOLE_CHANNEL, SCREEN_TAKEN, ScreenSender, screenHeldByOther, screenHeldHere, TAKEN_ELSEWHERE, type ConsoleMessage } from "@/lib/live/screen";
import { planKeyterms, readPlanned, type Planned } from "@/lib/scripture/plan";
import type { SessionRequest } from "@/lib/live/transcriber";
import { useScripturePlan } from "./use-scripture-plan";
import { buildSlides, loadTranslation, warmTranslation, shapeOf, slideForVerse, stepVerse, versesFor, type Slide, type Translation } from "@/lib/scripture/bible";
import { focusSearch } from "@/components/search-field";
import { formatRef, refKey, type Detection, type VerseRef } from "@/lib/scripture/parser";
import { keepPlace, placeKept } from "@/lib/live/place";
import { warmWords } from "@/lib/workers/away";
import { lexiconSlide, loadWordStudy, warmWordStudy, wordSlide, type WordStudy } from "@/lib/scripture/words";
import { findLexiconRequest, findWordRequest } from "@/lib/live/word-request";
import { FollowReading, ReadOn, saysVerse } from "@/lib/live/read-along";
import { readTo } from "@/lib/live/read-to";
import { allPointsSlide, nextLabel } from "@/lib/live/point-list";
import { scripturesBetween, SermonContext, type SermonState } from "@/lib/live/sermon-context";
import { scriptureIntent } from "@/lib/live/scripture-intent";
import { PointTracker, pointWords, type HeardPoint, POINT_CONTEXT_CHARS } from "@/lib/live/sermon-points";
import { samePoint, UnnumberedPoint, type UnnumberedHeard } from "@/lib/live/unnumbered-point";
import { MAX_PASSAGES, NEW_TITLE_MS, TitleTracker, titlePassages, typedPassages } from "@/lib/live/sermon-title";
import { FIX_TRIES, FIX_WITHIN_MS, mayCorrect } from "@/lib/live/point-fix";
import { supabaseBrowser } from "@/lib/supabase/client";
import { CLEAR_SCREEN, clearScreen, isClearKey, isNextKey, isPrevKey } from "../shortcuts";
import { useUpgrade } from "../../upgrade";
import { useConsoleActive } from "../active";
import { SideColumn, useMemberQr } from "../member-card";
import { OffersHeard } from "../offer-card";
import { useSlideOffers } from "@/lib/slides/slide-offers";
import { LiveTakenNotice, LiveTurnedOnNotice, type TakenFrom } from "../live-taken";
import { InfoTip, SwitchTrack, Tooltip } from "@/components/motion";
import { useOrigin } from "@/lib/use-origin";
import { NotHearingNotice, PickedUpNotice, ChatterNotice, QuietNotice } from "./sound-notice";
import { listeningHere } from "@/lib/live/local-listen";
import { isListening, useLiveAfterReload, useLiveService, type HeardHandler, type Suggestion, type VoiceCommand } from "./use-live-service";
import { verseMeant } from "@/lib/live/spoken-commands";
import { ControlBar, StartOverlay, PreServiceChecks } from "./live-controls";
import { ConsoleGuide } from "../guide";
import { TranscriptStrip } from "./transcript";
import { TodayScriptures, withPlanned } from "./today-scriptures";
import { ChapterList } from "./chapter-list";
import { VerseSearch } from "./verse-search";
import { usePointsLink } from "./points-link";
import { PanelTitle, SuggestionCard, NotFoundCard, AnswerCard, EmptyState, TakeDownBadge, UnsureFold } from "./cards";
import { shownKey, READING_HOLD_MS, CORRECTED_MS, DECIDED_AGAIN_MS, VERIFY_LATE_MS, VOICE_AFTER_HAND_MS, VOICE_AFTER_READ_MS, SECOND_LOOK_SHOWS, TRANSLATION_KEY, RECENT_PASSAGE_MS, type Selection, slidesFor, withMark, markedSlide, type ShowSource, type PointShownHow, type SermonPoint, ALL_POINTS, POINTS_JOIN, pointSlideOf, SERMON_TITLE_LABEL, onlyPoints, isFaint, foldedPoints, shownPoints, timeNow, POINT_SCRIPTURE_MS, POINT_AFTER_READING_MS, sameStart, sameVerse } from "./console-parts";

interface Props {
  churchId: string;
  userId: string;
  screenToken: string;
  /** Sermon points go on the main screen too, not only the points link. */
  pointsOnMain: boolean;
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

export function Console({ churchId, userId, screenToken, pointsOnMain, translationId, translations: loadedTranslations, starred: initialStars, silenceEndMinutes, display: initialDisplay, canEditDisplay, takeDown: initialTakeDown }: Props) {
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
  const pointUpRef = useRef<string | null>(null);
  useEffect(() => {
    pointUpRef.current = pointUp;
  }, [pointUp]);
  /** The point last put up, for the preacher putting its wording right (lib/live/point-fix.ts). */
  const fixFor = useRef<{ label: string; at: number; tries: number } | null>(null);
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
  /** What came off by itself, and when: the verse selected, or the point or title (its label) if one was up. */
  const takenDown = useRef<{ at: number; sel: Selection | null; point: string | null } | null>(null);
  const backRef = useRef<((text: string) => void) | null>(null);
  // …and for "what does this word mean in the Hebrew?".
  const wordRef = useRef<((text: string) => void) | null>(null);
  // …and to move a range read along on to its next verse.
  const alongRef = useRef<((text: string, recent: { words: string[]; total: number }) => void) | null>(null);
  // …and to put up one of a list of verses once its own words are said.
  const listenRef = useRef<((text: string, lagMs: number) => void) | null>(null);
  // …and for points the preacher numbers out loud ("Pillar number one…").
  const pointRef = useRef<((text: string) => void) | null>(null);
  /** The last couple of minutes' words, for the AI to read a point in context. */
  const recentWords = useRef<string[]>([]);
  /** How many words have been heard in finished lines, for telling what was said since a verse went up. */
  const wordsHeard = useRef(0);
  /** The last finished line, for following a reading across lines ("…in the sight" | "of God."). */
  const lastLine = useRef("");
  /** The finished line before the last, for what a passage named in the last one is for. */
  const lineBefore = useRef("");
  /** Whether the service is in prayer (lib/live/prayer.ts): verses heard then stay cards. */
  const prayerWatch = useRef(new PrayerWatch());
  const isPraying = useCallback(() => prayerWatch.current.praying(Date.now()), []);
  /** Which part of the service it is (lib/live/service-part.ts): points and titles heard outside the sermon aren't its own. */
  const partWatch = useRef(new ServicePartWatch());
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
    if (!late) {
      const words = text.split(/\s+/).filter(Boolean);
      alongRef.current?.(`${lastLine.current} ${text}`, { words: [...recentWords.current.slice(-60), ...words], total: wordsHeard.current + words.length });
      listenRef.current?.(`${lastLine.current} ${text}`, lagMs);
      if (final) wordsHeard.current += words.length;
    }
    if (final) {
      lineBefore.current = lastLine.current;
      lastLine.current = text;
    }
    if (final && !late) {
      prayerWatch.current.hear(text, Date.now());
      partWatch.current.hear(text, Date.now());
      setPraying(prayerWatch.current.praying(Date.now()));
    }
    if (final) {
      // About two minutes of speech: the AI reads a point or a title with what led up to it.
      recentWords.current = [...recentWords.current, ...text.split(/\s+/).filter(Boolean)].slice(-650);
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
  const looked = live.looked;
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
  // Sermon points kept off the main screen, on the points link alone (points-link.ts).
  const pointsLink = usePointsLink({ churchId, serviceId: live.serviceId, onMainAtFirst: pointsOnMain, takeDown });
  const { onMainRef: pointsOnMainRef, take: takeOnMain, up: asideUp, upRef: asideUpRef, show: showAside, off: asideOff, heard: asideHeard, askedBack: asideAskedBack } = pointsLink;
  // Saved in Settings, here or on another computer: used straight away.
  const onMessage = useCallback(
    (m: ConsoleMessage) => {
      if (m?.type === "screen-token" && m.token) setToken(m.token);
      else if (m?.type === "display") setDisplay((d) => sameDisplay(d, cleanDisplay(m.display)));
      else if (m?.type === "settings") {
        setTakeDown(cleanTakeDown(m));
        if (m.translation) chooseTranslation(m.translation);
      } else if (m?.type === "points-on-main") takeOnMain(m.on === true);
    },
    [chooseTranslation, takeOnMain],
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
    s.onPointsTaken = asideOff;
    screen.current = s;
    return () => s.close();
  }, [churchId, token, onMessage, asideOff]);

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
      else if (await askToGoLive("verses")) {
        autoLive.current.switched(true, serviceIdRef.current);
        goLive(true);
      }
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
  /** Live turned on by the first verse named (lib/live/auto-live.ts). */
  const autoLive = useRef(new AutoLive(() => (typeof sessionStorage === "undefined" ? null : sessionStorage)));
  /** The verse that turned it on, told in a pill with Undo. */
  const [turnedOnBy, setTurnedOnBy] = useState<string | null>(null);
  const closeTurnedOn = useCallback(() => setTurnedOnBy(null), []);
  /** Set while that verse is going up, for its record. */
  const wokeLive = useRef(false);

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
      setContext({ book: sel.ref.book, chapter: sel.ref.chapter }, source === "detected" && !byOperator.current && (s?.kind === "paraphrase" || s?.kind === "quote"));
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
        const slides = withMark(inRange ? slidesFor(quoted, cur!.ref, true) : slidesFor(quoted, r, false), s?.mark);
        if (!slides.length) return false;
        const at = inRange ? Math.max(0, slideForVerse(slides, r.verseStart!)) : markedSlide(slides);
        putUp(inRange ? { ref: cur!.ref, slides, index: at, oneByOne: true } : { ref: r, slides, index: at }, source, s);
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
          if (at !== cur.index || s?.mark) putUp({ ...cur, slides: withMark(cur.slides, s?.mark), index: at }, source, s);
          return true;
        }
      }
      // A range named always goes up a verse at a time, followed as it's read.
      const oneByOne = r.verseEnd !== undefined && r.verseStart !== undefined && r.verseEnd > r.verseStart;
      const slides = withMark(slidesFor(bible, r, oneByOne), s?.mark);
      // Widened ("13 to 15", then "to 17") while being read: it stays on the verse up now.
      const upNow = cur?.slides[cur.index];
      const verseUp = upNow ? (upNow.at ?? upNow.lines[0]?.verse) : undefined;
      const widened = oneByOne && sameChapter && cur!.ref.verseStart === r.verseStart && verseUp !== undefined;
      const from = widened ? Math.max(0, slideForVerse(slides, verseUp)) : markedSlide(slides);
      if (!slides.length) return false;
      putUp({ ref: r, slides, index: from, oneByOne }, source, s);
      return true;
    },
    [bible, putUp, live],
  );

  // Stable across renders so memoised cards don't re-render on every partial.
  const showRefLatest = useRef(showRef);
  const putUpLatest = useRef(putUp);

  // A reload mid-service comes back to the verse it was on, in the preview
  // only: nothing is sent to the screen, which kept showing (lib/live/place.ts).
  const placeRestored = useRef(false);
  useEffect(() => {
    if (placeRestored.current || !bible || switching) return;
    placeRestored.current = true;
    const kept = placeKept<{ ref: VerseRef; index: number; oneByOne?: boolean }>("scriptures", churchId);
    if (!kept?.ref || selectionRef.current) return;
    let slides: Slide[] = [];
    try {
      slides = slidesFor(bible, kept.ref, !!kept.oneByOne);
    } catch {}
    if (!slides.length) return;
    const sel: Selection = { ref: kept.ref, slides, index: Math.min(Math.max(0, kept.index | 0), slides.length - 1), oneByOne: kept.oneByOne };
    selectionRef.current = sel;
    setSelection(sel);
    setContext({ book: sel.ref.book, chapter: sel.ref.chapter });
  }, [bible, switching, churchId, setContext]);
  useEffect(() => {
    if (placeRestored.current) keepPlace("scriptures", churchId, selection ? { ref: selection.ref, index: selection.index, oneByOne: selection.oneByOne } : null);
  }, [selection, churchId]);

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
  // The sermon's title, heard as it's announced (lib/live/sermon-title.ts), and whether it has been up.
  const titleTracker = useRef<TitleTracker | null>(null);
  /** When a title was last up (0: none this service). Another heard NEW_TITLE_MS later is a new speaker's. */
  const titleShown = useRef(0);
  /** The title was held while a verse was read: it goes up the moment the verse comes off (clear). */
  const titleHeld = useRef(false);
  /** Looked back once for a title missed, at the first point (lookBackRef); and the call that does it. */
  const lookedBack = useRef(false);
  const lookBackRef = useRef<() => void>(() => {});
  /** Looks back once for a first point never numbered, when point two comes (see findFirstRef.current below). */
  const findFirstRef = useRef<(p: HeardPoint) => void>(() => {});
  /** Points made without a number ("I want to make a point, and that point is…"). */
  const unnumbered = useRef<UnnumberedPoint | null>(null);
  /** The rows folded away (foldedPoints) shown too. */
  const [showFaint, setShowFaint] = useState(false);
  /** The verses the AI said no to, unfolded. */
  const [showUnsure, setShowUnsure] = useState(false);
  /** The sets already looked back in, by series and when their point two was heard. */
  const firstAsked = useRef(new Set<string>());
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
    type Titled = { res: Response | null; data: { title?: string | null; sure?: boolean; why?: string; points?: string[]; part?: string; error?: string } | null; asked: number };
    // What came just before the signpost, and the verse up, for the AI to read the point by.
    const contextOf = (p: HeardPoint) => {
      const all = recentWords.current.join(" ");
      const at = all.lastIndexOf(p.text.slice(0, 40));
      const before = at > 0 ? all.slice(Math.max(0, at - POINT_CONTEXT_CHARS), at).trim() : "";
      const up = shownRef.current && selectionRef.current?.slides[selectionRef.current.index];
      const verse = up ? `${up.label}: ${up.lines.map((l) => l.text).join(" ")}`.slice(0, 400) : "";
      return { earlier: titled.current, before, verse, up };
    };
    const askTitle = async (p: HeardPoint, unnumbered = false): Promise<Titled> => {
      const { earlier, before, verse } = contextOf(p);
      const asked = Date.now();
      const res = await fetch("/api/sermons/point", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: p.label, text: p.text, earlier, before, verse, overview: !!p.overview, count: p.count, announced: p.announced, question: p.question, unnumbered }),
      }).catch(() => null);
      const data = (await res?.json().catch(() => null)) as Titled["data"];
      return { res, data, asked };
    };
    // A point heard out (or `got`: titled early, from its first sentence, and sure).
    const onPoint = (p: HeardPoint, got?: Titled) => {
        logPointRef.current("heard", p.label, { strong: p.strong, heard: p.text });
        // The sermon's points have begun and no title was heard: one last look back for it.
        lookBackRef.current();
        const heardAt = p.at ?? Date.now();
        sermon.current.point({ label: p.label, number: p.number, restart: p.restart }, heardAt);
        outlineChanged();
        const { up } = contextOf(p);
        // The verse it came with, for the list of all points: one put up in the last few minutes.
        const scripture = up && !up.kind && Date.now() - onScreen.current.since < POINT_SCRIPTURE_MS ? up.label.replace(/\s*\(\d+\/\d+\)$/, "") : "";
        void (async () => {
          const { res, data, asked } = got ?? (await askTitle(p));
          if (!data?.title) {
            // Never lost: the point as heard waits on its row, with why the AI
            // gave no title, for the operator to check and show. Never up by itself.
            const why = !res
              ? "No connection"
              : data?.why === "not-a-point"
                ? data.part
                  ? `AI said it was the ${partName(data.part)}, not the sermon`
                  : "AI said it isn't a point"
                : res.ok
                  ? "AI gave no title"
                  : data?.error === AI_OUT_OF_CREDIT
                    ? "AI out of credit"
                    : Date.now() - asked > 24_000
                      ? "AI took too long"
                      : "AI couldn't be reached";
            logPointRef.current("titled", p.label, { title: null, sure: false, why });
            const heard = pointWords(p.said);
            if (!heard) return;
            // Turned down by the AI (not a point, or said in the testimonies or the offering): kept, folded away.
            const untitled: SermonPoint = { label: p.label, title: heard, untitled: why, heardAt, ...(scripture && { scripture }), ...(why.startsWith("AI said") && { faint: true }) };
            change((list) => (list.some((x) => x.label === untitled.label) ? list.map((x) => (x.label === untitled.label && !x.byHand ? { ...untitled, heardAt: x.heardAt ?? heardAt } : x)) : [...list, untitled]));
            return;
          }
          // A new set of points, confirmed as a point: the earlier ones were the last speaker's.
          if (p.restart) {
            change((list) => list.filter((x) => x.sermonTitle));
            titled.current = [];
          }
          // Named in one breath: one card and one slide for them all ("Points 1–3").
          const named = data.points && data.points.length >= 2 ? data.points.map((title, i) => ({ label: `${p.series[0].toUpperCase()}${p.series.slice(1)} ${p.number + i}`, title })) : null;
          logPointRef.current("titled", p.label, { title: named ? named.map((x) => x.title).join(POINTS_JOIN) : data.title, sure: !!data.sure, strong: p.strong });
          titled.current = [...titled.current, ...(named ? named.map((x) => `${x.label}: ${x.title}`) : [`${p.label}: ${data.title}`])].slice(-12);
          // Numbered from two, its first point never signposted: looked for once in what came before (a card).
          if (p.number === 2 && !named) findFirstRef.current(p);
          // Auto: a title the AI is sure of, every word as heard, goes up,
          // unless a verse is being read right now. Points come in order
          // ("Number one", then "the second thing…"); a plain "first thing"
          // after a set of points, which may be a new set or may be an aside,
          // waits for the operator. With Live off it waits in the preview, for
          // Live to put it up.
          const auto = autoRef.current;
          const goes = auto && !!data.sure && (p.strong || !p.restart);
          // On the points link alone nothing is cut off: up at once, a verse being read or not, and while
          // Song Lyrics or Slides has the main screen.
          const aside = !pointsOnMainRef.current;
          const reading = !aside && Date.now() - onScreen.current.readAt <= POINT_AFTER_READING_MS;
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
            : { label: p.label, title: data.title, heardAt, ...(waiting && { waiting }), ...(scripture && { scripture }), ...(!data.sure && !p.strong && { faint: true }) };
          // Every point of the sermon, in the order heard; one said again replaces its title
          // (not one the operator added or edited: theirs stands, and isn't put up over).
          const mine = pointsRef.current.find((x) => x.label === point.label && x.byHand);
          if (mine) return;
          sermon.current.titled(p.label, point.title);
          outlineChanged();
          // Said first without a number, then with one ("I want to make a point… And the first point is…"): one row.
          change((list) => list.filter((x) => !(x.unnumbered && !x.byHand && pointUpRef.current !== x.label && samePoint(x.title, point.title))));
          change((list) => (list.some((x) => x.label === point.label) ? list.map((x) => (x.label === point.label ? { ...point, heardAt: x.heardAt ?? heardAt } : x)) : [...list, point]));
          if (!goes) return;
          if (!liveRef.current && !(aside && screenHeldHere(screen.current))) setPointNext(point);
          else if (!reading) showPointRef.current(point, "auto");
        })();
    };
    const t = new PointTracker(
      onPoint,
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
      // Its first whole sentence heard: its title is asked for now, and a sure one is on its row (with Auto
      // on, on the screen) without waiting for the rest (lib/live/sermon-points.ts EARLY_MIN_MS). Otherwise it's heard out.
      (p, accept) => {
        void (async () => {
          const got = await askTitle(p);
          if (got.data?.title && got.data.sure && (p.strong || !p.restart)) {
            if (accept()) onPoint(p, got);
            return;
          }
          // Not sure, or not a point says the AI: on its row now, for the operator to check, while the rest is heard
          // out. "The first point is do not walk alone" was seen 32 seconds after it was said (Grace Assembly, 2026-12-24).
          const words = got.data?.title || (got.data?.why === "not-a-point" && !got.data.part ? pointWords(p.said) : "");
          if (!words || !p.strong || p.restart || pointsRef.current.some((x) => x.label === p.label)) return;
          change((list) => [...list, { label: p.label, title: words, heardAt: p.at ?? Date.now(), faint: true }]);
        })();
      },
    );
    tracker.current = t;
    // A point made without a number: a card, never up by itself. Led into outright it's kept whatever the AI
    // says; "my point is…", said in passing as often, only when the AI takes it for a point.
    const un = new UnnumberedPoint((h: UnnumberedHeard) => {
      let label = "Key point";
      for (let n = 2; pointsRef.current.some((x) => x.label === label); n++) label = `Key point ${n}`;
      logPointRef.current("heard", label, { strong: h.clear, heard: h.text });
      void (async () => {
        const { res, data } = await askTitle({ label: "Point", series: "point", number: 1, text: h.text, said: h.said, strong: h.clear, at: h.at }, true);
        const title = data?.title || (h.clear && !data?.part ? pointWords(h.said) : "");
        logPointRef.current("titled", label, { title: data?.title ?? null, sure: false, why: data?.title ? "said without a number" : !res ? "No connection" : data?.why === "not-a-point" ? "AI said it isn't a point" : "AI gave no title" });
        if (!title || pointsRef.current.some((x) => x.label === label || samePoint(x.title, title))) return;
        change((list) => [...list, { label, title, heardAt: h.at, unnumbered: true, ...(data?.title ? { waiting: "Said without a number. Check the words, then show it" } : { faint: true }) }]);
      })();
    });
    unnumbered.current = un;
    // The sermon's title: titled by the AI (api/sermons/title) and held to the
    // same rules as a point. With Auto on, a sure one goes up by itself, once;
    // any other waits on its card, first on the list. The passage named with
    // it goes at the bottom when heard (in the title, or within the minute).
    const shapeNow = () => (bibleNow.current ? shapeOf(bibleNow.current) : null);
    const tt = new TitleTracker(
      (h) => {
        logPointRef.current("heard", SERMON_TITLE_LABEL, { strong: h.strong, heard: h.text });
        void (async () => {
          const res = await fetch("/api/sermons/title", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: h.text, before: h.before, strong: h.strong }) }).catch(() => null);
          const data = (await res?.json().catch(() => null)) as { title?: string | null; sure?: boolean; why?: string; part?: string; error?: string } | null;
          if (!data?.title) {
            const why = !res ? "No connection" : data?.error === AI_OUT_OF_CREDIT ? "AI out of credit" : data?.why === "not-a-title" ? (data.part ? `AI said it was the ${partName(data.part)}, not the sermon` : "AI said it isn't the title") : "AI gave no title";
            logPointRef.current("titled", SERMON_TITLE_LABEL, { title: null, sure: false, why });
            return;
          }
          logPointRef.current("titled", SERMON_TITLE_LABEL, { title: data.title, sure: !!data.sure, strong: h.strong });
          // One the operator wrote stands, and once a title has been up, it's the sermon's: until a title
          // heard well after it, another speaker's (a Bible study, then the sermon).
          const had = pointsRef.current.find((x) => x.sermonTitle);
          const newSpeaker = titleShown.current > 0 && h.at - titleShown.current >= NEW_TITLE_MS;
          if (had?.byHand || (titleShown.current > 0 && !newSpeaker)) return;
          const shape = shapeNow();
          const passages = shape ? titlePassages(h.text, "", shape) : [];
          const auto = autoRef.current;
          const reading = Date.now() - onScreen.current.readAt <= POINT_AFTER_READING_MS;
          const waiting = !auto ? undefined : !data.sure ? "Check the title, then show it" : liveRef.current && reading ? "Held while a verse is read. Goes up when the verse comes off" : undefined;
          titleHeld.current = !!auto && !!data.sure && liveRef.current && reading;
          const item: SermonPoint = { label: SERMON_TITLE_LABEL, title: data.title, heardAt: h.at, sermonTitle: passages.length ? { passages } : {}, ...(waiting && { waiting }) };
          change((list) => [item, ...list.filter((x) => !x.sermonTitle)]);
          if (!auto || !data.sure) return;
          if (!liveRef.current) setPointNext(item);
          else if (!reading) showPointRef.current(item, "auto");
        })();
      },
      (h, after, before) => {
        // The passages named in the minute after the title (or just before it): added to any it
        // came with, stacked, and on the screen if it's up.
        const shape = shapeNow();
        const cur = pointsRef.current.find((x) => x.sermonTitle);
        if (!shape || !cur || cur.byHand || cur.heardAt !== h.at) return;
        const had = cur.sermonTitle?.passages ?? [];
        const passages = [...new Set([...had, ...titlePassages(after, before, shape)])].slice(0, MAX_PASSAGES);
        if (passages.length === had.length) return;
        const next: SermonPoint = { ...cur, sermonTitle: { ...cur.sermonTitle, passages } };
        change((list) => list.map((x) => (x === cur ? next : x)));
        if (liveRef.current && pointUpRef.current === SERMON_TITLE_LABEL) void screen.current?.show(pointSlideOf(next));
        if (pointNextRef.current?.label === SERMON_TITLE_LABEL) setPointNext(next);
      },
    );
    titleTracker.current = tt;
    // At the first point, with no title: the AI reads the last few minutes once for a title announced in
    // words no cue fits ("…seminar is titled…" when "sermon" was misheard). What it finds waits on a card.
    lookBackRef.current = () => {
      if (lookedBack.current || titleShown.current > 0 || pointsRef.current.some((x) => x.sermonTitle)) return;
      lookedBack.current = true;
      const text = tt.lookBack();
      if (text.split(" ").length < 40) return;
      logPointRef.current("heard", SERMON_TITLE_LABEL, { strong: false, heard: `(looking back) ${text.slice(-1400)}` });
      void (async () => {
        const res = await fetch("/api/sermons/title", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, lookBack: true }) }).catch(() => null);
        const data = (await res?.json().catch(() => null)) as { title?: string | null; why?: string } | null;
        logPointRef.current("titled", SERMON_TITLE_LABEL, { title: data?.title ?? null, sure: false, why: data?.title ? "found looking back" : !res ? "No connection" : data?.why === "not-a-title" ? "None looking back" : "AI gave no title" });
        if (!data?.title || titleShown.current > 0 || pointsRef.current.some((x) => x.sermonTitle)) return;
        const item: SermonPoint = { label: SERMON_TITLE_LABEL, title: data.title, heardAt: Date.now(), sermonTitle: {}, waiting: "Found looking back. Check it, then show it" };
        change((list) => [item, ...list.filter((x) => !x.sermonTitle)]);
      })();
    };
    // Numbered from two ("…never thanked God for salvation. Number two, we often forget to thank God for our
    // freedom": City of Christ Arepo, 2026-12-17): the AI reads the minutes before point two once for the first
    // point, stated without its number. What it finds waits on a card, before point two, never up by itself.
    findFirstRef.current = (p) => {
      const first = `${p.series[0].toUpperCase()}${p.series.slice(1)} 1`;
      const asked = `${p.series}|${p.at ?? 0}`;
      if (firstAsked.current.has(asked) || pointsRef.current.some((x) => x.label === first || x.points?.some((y) => y.label === first))) return;
      firstAsked.current.add(asked);
      const all = recentWords.current.join(" ");
      const at = all.lastIndexOf(p.text.slice(0, 40));
      const before = at > 0 ? all.slice(Math.max(0, at - FIRST_POINT_CONTEXT_CHARS), at).trim() : "";
      if (before.split(/\s+/).length < 40) return;
      void (async () => {
        const res = await fetch("/api/sermons/point/first", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ label: p.label, second: p.text, before }) }).catch(() => null);
        const data = (await res?.json().catch(() => null)) as { title?: string | null } | null;
        logPointRef.current("titled", first, { title: data?.title ?? null, sure: false, why: data?.title ? "found looking back" : !res ? "No connection" : "None looking back" });
        if (!data?.title) return;
        const item: SermonPoint = { label: first, title: data.title, heardAt: (p.at ?? Date.now()) - 1, waiting: "Found looking back. Check it, then show it" };
        change((list) => {
          if (list.some((x) => x.label === first || x.points?.some((y) => y.label === first))) return list;
          const i = list.findIndex((x) => x.label === p.label || x.points?.some((y) => y.label === p.label));
          return i < 0 ? [...list, item] : [...list.slice(0, i), item, ...list.slice(i)];
        });
      })();
    };
    // The tracker hears with the sermon's context: in prayer, in a story, or after the close.
    pointRef.current = (text) => {
      const now = Date.now();
      const st = sermon.current.state();
      const part = partWatch.current.part(now);
      const context = { praying: prayerWatch.current.praying(now), story: st.activity === "illustration", closed: st.conclusionAt !== null, part };
      t.heard(text, now, context);
      un.heard(text, now, { ...context, numbered: t.hearing });
      tt.heard(text, now, part);
      // The point just put up, said again with its wording put right ("Distraction. Not detraction."):
      // with Auto on, the AI gives the corrected title and it replaces the one up.
      const fx = fixFor.current;
      const up = fx && autoRef.current && (pointUpRef.current === fx.label || asideUpRef.current === fx.label) && now - fx.at <= FIX_WITHIN_MS && fx.tries < FIX_TRIES ? pointsRef.current.find((x) => x.label === fx.label && !x.points && !x.byHand) : null;
      if (!fx || !up || !mayCorrect(up.title, text)) return;
      fx.tries += 1;
      const before = recentWords.current.join(" ").slice(-500);
      void fetch("/api/sermons/point-fix", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: up.title, line: text, before }) })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { title?: string | null } | null) => {
          if (!d?.title || fixFor.current !== fx || (pointUpRef.current !== fx.label && asideUpRef.current !== fx.label)) return;
          const fixed: SermonPoint = { ...up, title: d.title };
          change((list) => list.map((x) => (x.label === fx.label && !x.byHand ? fixed : x)));
          titled.current = titled.current.map((x) => (x.startsWith(`${fx.label}: `) ? `${fx.label}: ${d.title}` : x));
          sermon.current.titled(fx.label, d.title);
          outlineChanged();
          logPointRef.current("edited", fx.label, { title: d.title, how: "auto" });
          showPointRef.current(fixed, "edited");
        })
        .catch(() => {});
    };
    const tick = setInterval(() => {
      t.tick(Date.now());
      un.tick(Date.now());
      tt.tick(Date.now());
    }, 1000);
    return () => {
      clearInterval(tick);
      pointRef.current = null;
    };
  }, [setPointNext, outlineChanged, pointsOnMainRef, asideUpRef]);
  // A new service starts with no points.
  useEffect(() => {
    tracker.current?.reset();
    unnumbered.current?.reset();
    titleTracker.current?.reset();
    titleShown.current = 0;
    titleHeld.current = false;
    lookedBack.current = false;
    sermon.current.reset();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a new service, known only from the live service
    setOutline(null);
    pointsRef.current = [];
    titled.current = [];
    setPoints([]);
    setPointUp(null);
    asideOff();
  }, [live.serviceId, asideOff]);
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
    // The points link alone, Live or not. The title is a full screen of its own: always the main screen's too.
    const aside = !p.sermonTitle && !pointsOnMainRef.current;
    if (!aside && !liveRef.current) return;
    logPoint("shown", p.label, { title: p.title, how });
    if (pointNextRef.current?.label === p.label) setPointNext(null);
    // One the outline hasn't got (made without a number, or found looking back) is the sermon's once the operator shows it.
    if (how === "operator" && !p.sermonTitle && !p.points && !sermon.current.state().points.some((x) => x.label === p.label)) {
      sermon.current.point({ label: p.label, number: pointsRef.current.length }, timeNow());
      sermon.current.titled(p.label, p.title);
      outlineChanged();
    }
    // Shown: no longer waiting, nor unsure.
    if (pointsRef.current.some((x) => x.label === p.label && (x.waiting || x.faint || x.untitled))) {
      pointsRef.current = pointsRef.current.map((x) => {
        if (x.label !== p.label) return x;
        const rest = { ...x };
        delete rest.waiting;
        delete rest.faint;
        delete rest.untitled;
        return rest;
      });
      setPoints(pointsRef.current);
    }
    const slide = pointSlideOf(p);
    if (!aside) void screen.current?.show(slide);
    if (p.sermonTitle) {
      titleShown.current = Date.now();
      titleHeld.current = false;
    }
    fixFor.current = p.points?.length || p.sermonTitle ? null : fixFor.current?.label === p.label ? { ...fixFor.current, at: Date.now() } : { label: p.label, at: Date.now(), tries: 0 };
    if (aside) return showAside(p.label, slide);
    asideOff();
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
    const aside = !pointsOnMainRef.current;
    if ((!aside && !liveRef.current) || !onlyPoints(pointsRef.current).length) return;
    logPoint("shown", "All points", { how: "operator" });
    const slide = allPointsSlide(withScriptures(shownPoints(pointsRef.current), sermon.current.state()));
    if (aside) return showAside(ALL_POINTS, slide, true);
    asideOff();
    void screen.current?.show(slide);
    markCleared(false);
    shownRef.current = null;
    setPointUp(ALL_POINTS);
    wentUp(slide);
    // The list stays until the operator moves on: not taken down when the preacher talks of something else.
    setKept(true);
  };
  /** The "Show on main screen" switch. A point that's up moves with it. */
  const choosePointsOnMain = (on: boolean) => {
    const was = on ? asideUpRef.current : pointUpRef.current;
    const p = pointsRef.current.find((x) => x.label === was);
    pointsLink.choose(on);
    // (The sermon's title stays on the main screen either way.)
    if (!was || p?.sermonTitle || (!p && was !== ALL_POINTS)) return;
    if (on && !liveRef.current) return;
    if (!on) clear();
    if (p) showPoint(p, "edited");
    else showAllPoints();
  };
  /** A point off the screen it's on: the points link alone, or the main screen. */
  const takeOffPoint = (label: string) => (asideUpRef.current === label ? asideOff() : clear());
  // Adding a point by hand, or editing one on its card: its label ("Point 4",
  // renamed from "Step 4") and its words. One on screen changes there too.
  // `key`: the point's label before the edit; null while adding a new one.
  const [editingPoint, setEditingPointState] = useState<{ key: string | null; label: string; title: string; passages?: string } | null>(null);
  // Read by savePoint, not the render's copy: Esc, then the box's blur as it goes, mustn't save what was left.
  const editingPointRef = useRef<{ key: string | null; label: string; title: string; passages?: string } | null>(null);
  const setEditingPoint = (e: { key: string | null; label: string; title: string; passages?: string } | null) => {
    editingPointRef.current = e;
    setEditingPointState(e);
  };
  const addPoint = () => setEditingPoint({ key: null, label: nextLabel(onlyPoints(pointsRef.current)), title: "" });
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
    const label = was?.sermonTitle ? SERMON_TITLE_LABEL : wanted && !clash(wanted) ? wanted : (was?.label ?? nextLabel(onlyPoints(pointsRef.current)));
    // A run-through keeps one point per part between the slashes.
    const parts = was?.points ? title.split("/").map((t) => t.trim()).filter(Boolean) : [];
    // The title's card: its words, and its passages (a ";" between them) stacked at the bottom of the
    // screen. A passage typed loosely ("gen 12 1-3") is written out as a reference ("Genesis 12:1-3").
    const titleWords = title;
    const shape = bibleNow.current ? shapeOf(bibleNow.current) : null;
    const passages = typedPassages(e.passages ?? "", shape);
    const edited: SermonPoint = was?.sermonTitle
      ? { label, title: titleWords, byHand: true, sermonTitle: passages.length ? { passages } : {}, ...(was.heardAt !== undefined && { heardAt: was.heardAt }) }
      : was?.points && parts.length
      ? { label, title: parts.join(POINTS_JOIN), points: parts.map((t, i) => ({ label: was.points![i]?.label ?? `${was.points![0].label.replace(/\d+$/, "")}${Number(was.points![0].label.match(/\d+$/)?.[0] ?? 1) + i}`, title: t })), byHand: true, ...(was.scripture && { scripture: was.scripture }) }
      : { label, title, byHand: true, ...(was?.scripture && { scripture: was.scripture }) };
    pointsRef.current = was ? pointsRef.current.map((x) => (x === was ? edited : x)) : [...pointsRef.current, edited];
    setPoints(pointsRef.current);
    // The AI's memory of the sermon's points, for its wording: this one as it now is.
    const old = was?.label;
    titled.current = old ? titled.current.filter((t) => !t.startsWith(`${old}: `)) : titled.current;
    if (edited.sermonTitle) titled.current = titled.current.filter((t) => !t.startsWith(`${SERMON_TITLE_LABEL}: `));
    else if (edited.points) for (const x of edited.points) titled.current = [...titled.current.filter((t) => !t.startsWith(`${x.label}: `)), `${x.label}: ${x.title}`];
    else titled.current = [...titled.current, `${label}: ${title}`];
    titled.current = titled.current.slice(-12);
    logPoint(was ? "edited" : "added", label, { title: edited.title, ...(old && old !== label && { why: `was ${old}`.slice(0, 40) }) });
    // The outline follows: a point added here opens from now; an edit renames or retitles it.
    if (edited.sermonTitle) {
      // The title isn't a point of the outline.
    } else if (old) sermon.current.titled(old, edited.title, old !== label ? label : undefined);
    else {
      sermon.current.point({ label, number: Number(label.match(/(\d+)\s*$/)?.[1] ?? pointsRef.current.length) }, timeNow());
      sermon.current.titled(label, edited.title);
    }
    outlineChanged();
    if (old && asideUp === old) showPoint(edited, "edited");
    else if (old && pointUp === old) showPoint(edited, "edited");
    else if (pointUp === ALL_POINTS) showAllPoints();
    if (old && pointNextRef.current?.label === old) setPointNext(edited);
  };
  useEffect(() => {
    showRefLatest.current = showRef;
    putUpLatest.current = putUp;
  }, [showRef, putUp]);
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
        // Off takes everything down, the points link too.
        asideOff();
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
        if (next.sermonTitle || pointsOnMainRef.current) {
          void screen.current?.show(slide);
          shownRef.current = null;
          setPointUp(next.label);
          wentUp(slide);
          return;
        }
        // On the points link, and the verse picked on the main screen (below).
        showAside(next.label, slide);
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
    [logShown, logPoint, markCleared, wentUp, leaveQr, setPointNext, asideOff, showAside, pointsOnMainRef],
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
    autoLive.current.switched(true, serviceIdRef.current);
    goLive(true);
  }, [goLive]);
  /** Turned off by the operator: it stays off for the service, until they turn it on. */
  const liveOff = useCallback(() => {
    autoLive.current.switched(false, serviceIdRef.current);
    goLive(false);
  }, [goLive]);
  const toggleLive = useCallback(() => {
    if (liveRef.current) liveOff();
    else void liveOn();
  }, [liveOff, liveOn]);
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
    // The sermon's title, held while a verse was read: up the moment the verse comes off
    // (taken down, Hide content, Esc), as the operator's card now has it. Not if it was dismissed.
    if (titleHeld.current) {
      titleHeld.current = false;
      const title = pointsRef.current.find((x) => x.sermonTitle);
      if (title && !titleShown.current) showPointRef.current(title, "auto");
    }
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
      // One of a list, now being quoted (not the words of the verse up, which may share them).
      says: (ref, heard) => {
        const words = (r: VerseRef) => versesFor(bible, r).map((l) => l.text).join(" ");
        return saysVerse(heard, words(ref), selectionRef.current ? words(selectionRef.current.ref) : "");
      },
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
        logDecision(label, "shown", wokeLive.current ? { ...more, reason: "turned Live on" } : more);
        wokeLive.current = false;
        const sel = selectionRef.current;
        lastAuto.current = { key: refKey(sel?.ref ?? d.ref), label, at: Date.now(), kind: d.kind };
      },
      show: (d, lagMs, heardAt) => {
        const key = refKey(d.ref);
        // Transcription lag, plus our own time (including any hold) up to the send.
        const ms = Math.round(lagMs + (performance.now() - heardAt));
        toScreenMs.current = ms;
        // The first verse named turns Live on, with nothing else on the screen: it goes straight up.
        const free = !!screen.current && !screenHeldByOther(screen.current) && !screen.current.otherOnScreen();
        const wakes = !liveRef.current && autoLive.current.wakes(d, { serviceId: serviceIdRef.current, free, now: Date.now() });
        wokeLive.current = wakes;
        if (wakes) {
          liveRef.current = true;
          shownRef.current = null;
        }
        const shown = showRefLatest.current(d.ref, "detected", { key, ref: d.ref, confidence: d.confidence, kind: d.kind, at: Date.now(), start: d.start, end: d.end, ...(d.translation && { translation: d.translation }) });
        toScreenMs.current = null;
        if (!shown) {
          if (wakes) liveRef.current = wokeLive.current = false;
          return false;
        }
        if (wakes) {
          // Already in the preview, the passage had nothing to change there: sent now.
          if (!shownRef.current && selectionRef.current) putUpLatest.current(selectionRef.current, "detected");
          setIsLive(true);
          setHeardOff(null);
          setTakenFrom(null);
          setElsewhere(false);
          setTurnedOnBy(formatRef(d.ref));
        }
        if (liveRef.current) setSpeechToScreen(ms);
        return true;
      },
    });
    autoShow.current = a;
    listenRef.current = (text, lagMs) => {
      if (autoRef.current && actsAlone()) a.listen(text, lagMs, performance.now());
    };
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
      // Already on the screen (the reader went on to it, or it was put up by hand): nothing to ask, or pay for.
      const up = liveRef.current && !clearedRef.current ? currentVerse() : null;
      if (up && up.book === d.ref.book && up.chapter === d.ref.chapter && up.verse === d.ref.verseStart) return;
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
        if (typeof data?.yes === "boolean") looked(d.ref, data.yes ? "yes" : "no", d.confidence);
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
      if (lagMs <= LATE_MS) autoLive.current.heard(dets, Date.now());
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
        if (named) {
          setHeardOff({ label: formatRef(named.ref), ref: named.ref });
          logDecision(formatRef(named.ref), "held", { kind: named.kind, confidence: named.confidence, reason: "songs or slides had the screen" });
        }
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
  }, [bible, logDecision, looked, currentVerse]);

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

  // ---- Manual search (verse-search.tsx) -------------------------------------
  useEffect(() => {
    if (bible) void warmWords(bible);
  }, [bible]);
  /** The next verse found goes into today's scriptures, not up (the + in their header). */
  const [addingToPlan, setAddingToPlan] = useState(false);

  // ---- Keyboard -----------------------------------------------------------

  // ---- Taking verses down --------------------------------------------------
  // With Auto on, the words come off on their own (the background stays, as
  // with Esc): a set time after the preacher stops reading them, or after
  // they went up. See src/lib/live/take-down.ts. The countdown shows on the
  // preview; Keep up (K) pins the verse until the next one.
  useEffect(() => {
    readRef.current = (text) => {
      asideHeard(text);
      const o = onScreen.current;
      if (isReading(o.phrases, text)) o.readAt = Date.now();
      else if (isTalkedAbout(o.keywords, text)) o.talkedAt = Date.now();
    };
  }, [asideHeard]);
  // ---- Reading along a range --------------------------------------------------
  // "Matthew 3:13-15" goes up a verse at a time (slidesFor, above). With Auto
  // on, it follows the reading (lib/live/read-along.ts):
  // - the next verse goes up as the reader reaches the second-to-last word
  //   of the one on screen, so it's there as they start it;
  // - one the reader stopped part way through (to explain it) stays up, and
  //   the next goes up when they start reading it.
  // The last stays, until the reader goes on past it. In whichever translation is up: a switch redraws the
  // range in it and the reading is followed in its words.
  const along = useRef<{ key: string; follow: FollowReading } | null>(null);
  // A verse named on its own, or the last of the range: when the reader has
  // read it and clearly started the next, that goes up (ReadOn).
  const readOn = useRef<{ sel: Selection; next: VerseRef; from: VerseRef; on: ReadOn } | null>(null);
  const lastRead = useRef<VerseRef | null>(null);
  /** When the reading last moved the screen on by itself. */
  const readOnAt = useRef(0);
  useEffect(() => {
    alongRef.current = (text, recent) => {
      const sel = selectionRef.current;
      if (!bible || !autoRef.current || !actsAlone() || !sel || clearedRef.current) return;
      const slide = sel.slides[sel.index];
      if (!slide || slide.kind === "word") return;
      if (!sel.oneByOne || sel.index >= sel.slides.length - 1) {
        // (The operator having just clicked doesn't stop it: they clicked to
        // this verse, and it only moves once the one after it is being read.)
        if (readOn.current?.sel !== sel) {
          readOn.current = null;
          const { book, chapter } = sel.ref;
          const verses = versesFor(bible, sel.ref);
          const last = verses[verses.length - 1];
          const next = last && stepVerse(bible, book, chapter, last.through ?? last.verse, 1);
          if (!next || next.chapter !== chapter || next.book !== book) return;
          const from: VerseRef = { book, chapter, verseStart: last.verse, verseEnd: last.verse };
          const before = lastRead.current;
          const again = !!before && before.book === book && before.chapter === chapter && last.verse <= (before.verseStart ?? 0);
          lastRead.current = from;
          const words = (r: VerseRef) => versesFor(bible, r).map((l) => l.text).join(" ");
          readOn.current = { sel, next, from, on: new ReadOn(last.text, words(next), again, next.verseStart) };
        }
        const r = readOn.current;
        if (!r?.on.heard(recent.words, recent.total)) return;
        readOn.current = null;
        const slides = slidesFor(bible, r.next, false);
        if (!slides.length) return;
        putUp({ ref: r.next, slides, index: 0 }, "detected");
        readOnAt.current = Date.now();
        autoShow.current?.wentOn(refKey(r.from), refKey(r.next));
        const label = formatRef(r.next);
        logDecision(label, liveRef.current ? "shown" : "preview", { kind: "followup", reason: "read on" });
        if (liveRef.current) lastAuto.current = { key: refKey(r.next), label, at: Date.now() };
        return;
      }
      // The operator is driving: leave it to them for a moment.
      if (Date.now() - handAt.current < HAND_HOLD_MS) return;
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
        readOnAt.current = Date.now();
      }
    };
  }, [bible, putUp, logDecision]);

  // "Next verse", "go back one", "Twenty six." (lib/live/spoken-commands.ts).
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
        // Nor when the reading has just moved on: "The next one" is this one, already up.
        if (cmd === "next" && Date.now() - readOnAt.current < VOICE_AFTER_READ_MS) return;
        voiceStepAt.current = Date.now();
        return stepRef.current(cmd === "next" ? 1 : -1);
      }
      // A verse named on its own ("Twenty six."): within the passage being read…
      const sel = selectionRef.current;
      if (!sel || !bible) return;
      if (sel.oneByOne) {
        const index = slideForVerse(sel.slides, cmd.verse);
        if (index >= 0) {
          if (index !== sel.index && (cmd.how !== "next" || index === sel.index + 1)) putUp({ ...sel, index }, "detected");
          return;
        }
      }
      // …or the one after it, or one asked for ("Go to twenty now"), in the chapter that's up (verseMeant).
      const slide = sel.slides[sel.index];
      const last = slide?.lines.at(-1);
      if (clearedRef.current || !slide || slide.kind === "word" || !last || slide.lines[0].verse === undefined) return;
      const { book, chapter } = sel.ref;
      const o = onScreen.current;
      const verse = verseMeant(cmd, { verse: slide.lines[0].verse, last: last.through ?? last.verse, verses: shapeOf(bible).verses(book, chapter) }, { quietMs: Date.now() - Math.max(recentRef.current[0]?.at ?? 0, o.readAt, o.namedAt), read: o.readAt > o.since });
      if (verse === null) return;
      const ref: VerseRef = { book, chapter, verseStart: verse, verseEnd: verse };
      const slides = slidesFor(bible, ref, false);
      if (!slides.length) return;
      const from: VerseRef = { book, chapter, verseStart: last.verse, verseEnd: last.verse };
      putUp({ ref, slides, index: 0 }, "detected");
      autoShow.current?.wentOn(refKey(from), refKey(ref));
      const label = formatRef(ref);
      logDecision(label, liveRef.current ? "shown" : "preview", { kind: "followup", reason: "number said" });
      if (liveRef.current) lastAuto.current = { key: refKey(ref), label, at: Date.now() };
    };
  });

  useEffect(() => {
    // "Put that back up", "bring the point back", "can we see the scripture again":
    // what came off by itself goes back up, and stays (Keep up) until the next thing.
    backRef.current = (text) => {
      const t = takenDown.current;
      // The point that came off the points link alone.
      const back = autoRef.current ? asideAskedBack(text, t?.at ?? 0) : null;
      const again = back && pointsRef.current.find((x) => x.label === back);
      if (again) {
        logPointRef.current("shown", again.label, { title: again.title, how: "auto" });
        return showAside(again.label, pointSlideOf(again), true);
      }
      if (!t || !autoRef.current || !actsAlone() || !clearedRef.current || Date.now() - t.at > BRING_BACK_MS) return;
      // Only what came off, if nothing went up since.
      if (onScreen.current.since > t.at) return;
      const asked = asksForScreen(text);
      if (!asked) return;
      const point = t.point ? pointsRef.current.find((x) => x.label === t.point) : undefined;
      if (point) {
        // Named, it must be what came off: "the scripture" isn't the point that did.
        if (asked !== "any" && asked !== (point.sermonTitle ? "title" : "point")) return;
        takenDown.current = null;
        showPointRef.current(point, "auto");
        setKept(true);
        return;
      }
      // A point came off (and was deleted since): never the verse selected before it.
      if (t.point || !t.sel || selectionRef.current !== t.sel || (asked !== "any" && asked !== "scripture")) return;
      takenDown.current = null;
      putUp(t.sel, "detected");
      setKept(true);
    };
  }, [putUp, asideAskedBack, showAside]);
  const armed = takeDown.mode !== "manual" && auto && !qr && (!!onAir || (isLive && !!pointUp)) && !kept;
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
        const point = pointUpRef.current;
        clear();
        takenDown.current = { at: now, sel: selectionRef.current, point: point && point !== ALL_POINTS ? point : null };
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
  const heardCards = live.suggestions.filter((s) => !inReading(s.ref));
  // The AI's no is folded away: over three weeks to 2026-12-20 it said no to 199
  // cards, and operators put up six of them; its yes looked the same as its no.
  const isOnAir = (r: VerseRef) => !!selection && !!onAir && sameVerse(selection.ref, r);
  const cards = heardCards.filter((s) => s.look !== "no" || isOnAir(s.ref));
  const unsure = heardCards.filter((s) => !cards.includes(s));
  const folded = foldedPoints(points);
  /**
   * Esc or B: the main screen's words first, then (pressed again) a point on
   * the points link alone. Not live here: everything, whichever console put it up.
   */
  const hide = useCallback(() => {
    if (!liveRef.current) {
      asideOff();
      clearScreen();
    } else if (clearedRef.current && asideUpRef.current) asideOff();
    else clear();
  }, [clear, asideOff, asideUpRef]);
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
        hide();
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
        hide();
      } else if ((e.key === "k" || e.key === "K") && (armed || kept)) {
        setKept((v) => !v);
      } else focusSearch(e, searchBox.current);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, hide, step, showRef, cards, typeDigit, putUp, armed, kept, toggleLive]);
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
    (d) => !inReading(d.ref) && !live.suggestions.some((s) => sameVerse(s.ref, d.ref)) && !(d.ref.verseStart === undefined && verseOf(d.ref)),
  );
  // The preview shows what the screens show: the QR code, a sermon point, or the verse.
  const pointShown = points.find((p) => p.label === pointUp);
  const pointOnAir = !isLive || cleared ? null : pointUp === ALL_POINTS && points.length ? allPointsSlide(withScriptures(shownPoints(points), outline)) : pointShown ? pointSlideOf(pointShown) : null;
  const pointWaiting = !isLive && pointNext && (pointsLink.onMain || pointNext.sermonTitle) ? pointSlideOf(pointNext) : null;
  // The points link: the point on it alone, else the one on the main screen. Sent as it changes, its words and look included.
  const asidePoint = points.find((p) => p.label === asideUp);
  const linkSlide = asideUp === ALL_POINTS && points.length ? allPointsSlide(withScriptures(shownPoints(points), outline)) : asidePoint ? pointSlideOf(asidePoint) : pointOnAir;
  const linkKey = linkSlide ? JSON.stringify({ ...linkSlide, theme: linkSlide.theme ?? display.scripture }) : "";
  useEffect(() => {
    screen.current?.points(linkKey ? (JSON.parse(linkKey) as Slide) : null);
  }, [linkKey, token]);
  const offers = useSlideOffers().length;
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
    <div className="flex flex-col gap-4 py-4 pr-4 sm:grid sm:h-dvh sm:min-h-[500px] stacked:min-h-[640px] sm:grid-cols-[minmax(0,1fr)_240px] sm:gap-3 sm:py-3 sm:pr-3 lg:min-h-[600px] lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-4 lg:py-4 lg:pr-4 xl:grid-cols-[minmax(0,1fr)_340px] 2xl:grid-cols-[minmax(0,1fr)_400px]">
      <div className="flex min-h-0 flex-col gap-4 sm:gap-3 lg:gap-4">
        <ControlBar
          live={live}
          praying={praying && auto && live.phase === "live"}
          // Before the service starts, Design sits on the mic row; once it starts, below the preview.
          design={canEditDisplay && notStarted ? <DisplayQuick churchId={churchId} kind="scripture" display={display} onChange={setDisplay} drop="down" labelClassName="hidden @[36rem]:inline" /> : null}
        />
        <LiveTakenNotice from={takenFrom} onGoLive={() => void liveOn()} onDismiss={() => setTakenFrom(null)} />
        <LiveTurnedOnNotice by={isLive ? turnedOnBy : null} onUndo={liveOff} onClose={closeTurnedOn} />
  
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
          <div role="alert" className="flex flex-wrap items-center gap-2.5 rounded-lg bg-negative/10 px-4 py-2.5 text-sm font-semibold text-negative-ink">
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
        {/* The console listening (the other only follows): the connection to the transcriber down for more than a moment. */}
        {live.pickedUp && <PickedUpNotice />}
        {!live.following && live.phase === "live" && <NotHearingNotice since={live.warnings.notHearingSince} />}
        {!live.following && live.phase === "live" && <QuietNotice since={live.quietAsk} onYes={live.stillOn} onNo={live.quietOver} />}
        {!live.following && live.phase === "live" && live.quietAsk === null && <ChatterNotice since={live.chatterAsk} onKeep={live.keepListening} onStop={() => void live.end("operator")} />}
        {/* The panels and the transcript under them, covered together until the service starts. */}
        <div className="relative flex min-h-0 flex-1 flex-col gap-4">
        {notStarted && (
          <StartOverlay
            live={live}
            ready={!!bible}
            checks={<PreServiceChecks live={live} projectorOpen={projectorOpen} projectorFull={projectorFull} presenting={presenting} onPresent={() => void present()} onFill={fillProjectorScreen} />}
          />
        )}
        <div className="grid min-h-0 flex-1 gap-4 sm:gap-3 stacked:grid-rows-[minmax(0,2fr)_minmax(290px,3fr)] beside:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] beside:grid-rows-1 lg:gap-4">
          {/* Suggestions */}
          <section className="flex min-h-0 flex-col card">
            <PanelTitle title="Heard references" />
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 pb-3 *:shrink-0">
              {/* The sermon's points, in the order heard (or as the operator moves them): any can go up,
                  edited or renamed first if need be, or all of them at once; and the operator can add one
                  the console missed. There from the start of a service, for the switch to be set before the first point. */}
              {(live.phase === "live" || points.length > 0 || editingPoint?.key === null) && (
                <div className="border-y border-line py-1">
                  <div className="flex items-center gap-1 pt-1.5 pr-1 pb-0.5 pl-3">
                    <p className="console-action flex min-w-0 flex-1 items-center gap-2 text-accent">
                      <ListOrdered size={14} aria-hidden /> Sermon points
                      {onlyPoints(points).length > 0 && <span className="console-label text-faint tabular-nums">{onlyPoints(points).length}</span>}
                    </p>
                    {(shownPoints(points).length > 1 || pointUp === ALL_POINTS || asideUp === ALL_POINTS) &&
                      (pointUp === ALL_POINTS || asideUp === ALL_POINTS ? (
                        <button type="button" onClick={() => takeOffPoint(ALL_POINTS)} title="Take the list off the screen" className="shrink-0 rounded-md px-2 py-1 console-action text-accent transition hover:bg-accent-fill/15">
                          Take off all
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!isLive && pointsLink.onMain}
                          title={!pointsLink.onMain ? "Every point so far on the points link, as a list" : isLive ? "Every point so far on the screen, as a list" : "Turn on Live to show them"}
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
                  <button
                    type="button"
                    role="switch"
                    aria-checked={pointsLink.onMain}
                    onClick={() => choosePointsOnMain(!pointsLink.onMain)}
                    title={pointsLink.onMain ? "Turn off to keep points off the main screen: they go to the points link only (Settings, Output page)" : "Turn on to put points on the main screen too"}
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left transition hover:bg-ink/5"
                  >
                    <Presentation size={16} aria-hidden className={`shrink-0 ${pointsLink.onMain ? "text-accent" : "text-muted"}`} />
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block text-[13px] font-bold">Show on main screen</span>
                      <span className="block text-xs text-muted">{pointsLink.onMain ? "Points appear alongside scriptures" : "Scripture stays up. Points go to the points link"}</span>
                    </span>
                    <SwitchTrack on={pointsLink.onMain} />
                  </button>
                  <ol className="divide-y divide-line">
                    {[...points, ...(editingPoint?.key === null ? [null] : [])].map((p, i) => {
                      const editing = editingPoint && (p ? editingPoint.key === p.label : editingPoint.key === null) ? editingPoint : null;
                      const isUp = !!p && (pointUp === p.label || asideUp === p.label);
                      if (p && folded.has(p.label) && !showFaint && !isUp && !editing) return null;
                      // The title stays first: only the points move.
                      const movable = !!p && !p.sermonTitle && !editing && onlyPoints(points).length > 1;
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
                              className={`flex min-w-0 flex-1 gap-1.5 ${p?.sermonTitle ? "flex-col" : ""}`}
                              onBlur={(e) => {
                                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) savePoint();
                              }}
                            >
                              {p?.sermonTitle ? null : (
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
                              )}
                              <input
                                autoFocus
                                aria-label={p?.sermonTitle ? "Sermon title" : "Point words"}
                                value={editing.title}
                                maxLength={p?.points ? 400 : 120}
                                placeholder={p?.sermonTitle ? "Sermon title" : "What the point says"}
                                title={p?.points ? "One point between each slash" : undefined}
                                onChange={(e) => setEditingPoint({ ...editing, title: e.target.value })}
                                onKeyDown={(e) => {
                                  e.stopPropagation();
                                  if (e.key === "Enter") savePoint();
                                  if (e.key === "Escape") setEditingPoint(null);
                                }}
                                className="h-8 min-w-0 flex-1 rounded-md bg-bg px-2 text-sm ring-1 ring-line outline-none field-glow"
                              />
                              {/* The title's passages, for the bottom of the screen: a ";" between them, up to three. */}
                              {p?.sermonTitle && (
                                <input
                                  aria-label="Passages"
                                  value={editing.passages ?? ""}
                                  maxLength={130}
                                  placeholder="Passages, e.g. Genesis 12:1-3; Hebrews 11:8"
                                  title="Up to three, a ; between them. They stack at the bottom left."
                                  onChange={(e) => setEditingPoint({ ...editing, passages: e.target.value })}
                                  onKeyDown={(e) => {
                                    e.stopPropagation();
                                    if (e.key === "Enter") savePoint();
                                    if (e.key === "Escape") setEditingPoint(null);
                                  }}
                                  className="h-8 w-full rounded-md bg-bg px-2 text-sm ring-1 ring-line outline-none field-glow"
                                />
                              )}
                            </div>
                          ) : (
                            p && (
                              <span className="min-w-0 flex-1 leading-snug">
                                <b>{p.label}</b>
                                {" · "}
                                {p.title}
                                {/* The title's passage, for the bottom of the screen. */}
                                {!!p.sermonTitle?.passages?.length && <span className="mt-0.5 block text-xs text-muted">{p.sermonTitle.passages.join(" · ")}</span>}
                                {/* What it's being preached from, as the outline has it. */}
                                {!p.sermonTitle && scripturesOf(outline, onlyPoints(points), p.label).length > 0 && <span className="mt-0.5 block text-xs text-muted">{scripturesOf(outline, onlyPoints(points), p.label).join(" · ")}</span>}
                                {isFaint(p) ? (
                                  <span className="mt-0.5 block text-xs font-semibold text-accent">Not sure this is a point. Check the words, then show it.</span>
                                ) : (
                                  p.untitled && <span className="mt-0.5 block text-xs text-muted">Not titled · {p.untitled}. Check the words, then show it.</span>
                                )}
                                {!isFaint(p) && !p.untitled && p.waiting && <span className="mt-0.5 block text-xs font-semibold text-accent">{p.waiting}.</span>}
                              </span>
                            )
                          )}
                          {p && !editing && (
                            <>
                              <IconButton label={p.sermonTitle ? "Edit the sermon title and its passages" : `Edit or rename ${p.label}`} onClick={() => setEditingPoint({ key: p.label, label: p.label, title: p.title, ...(p.sermonTitle && { passages: (p.sermonTitle.passages ?? []).join("; ") }) })}>
                                <Pencil size={13} />
                              </IconButton>
                              {isUp ? (
                                <button type="button" onClick={() => takeOffPoint(p.label)} title="Take it off the screen" className="shrink-0 rounded-md px-2 py-1 console-action text-accent transition hover:bg-accent-fill/15">
                                  Take off
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!isLive && (pointsLink.onMain || !!p.sermonTitle)}
                                  title={isLive || (!pointsLink.onMain && !p.sermonTitle) ? undefined : "Turn on Live to show it"}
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
                  {/* Older ones the AI turned down or wasn't sure of (the latest two stay in view). */}
                  {folded.size > 0 && <UnsureFold count={folded.size} what="point" open={showFaint} onToggle={() => setShowFaint((v) => !v)} />}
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
              <OffersHeard />
              {live.answers.map((a) => (
                <AnswerCard
                  key={a.key}
                  bible={bible}
                  a={a}
                  onShow={(x) => {
                    if (!x.ref) return;
                    showCard({ key: refKey(x.ref), ref: x.ref, confidence: 1, kind: "explicit", at: x.at, mark: x.mark ?? x.answer });
                    live.dismissAnswer(x.key);
                  }}
                  onDismiss={live.dismissAnswer}
                />
              ))}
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
                  onAir={!qr && isOnAir(s.ref)}
                  onShow={showCard}
                  onDismiss={live.dismiss}
                  quoteBible={live.quoteBible}
                />
              ))}
              {unsure.length > 0 && (
                <UnsureFold count={unsure.length} what="verse" open={showUnsure} onToggle={() => setShowUnsure((v) => !v)} />
              )}
              {showUnsure && unsure.map((s) => <SuggestionCard key={s.key} bible={bible} s={s} onShow={showCard} onDismiss={live.dismiss} quoteBible={live.quoteBible} />)}
              {liveCards.length === 0 && cards.length === 0 && live.notFound.length === 0 && live.answers.length === 0 && points.length === 0 && editingPoint === null && unsure.length === 0 && offers === 0 && <EmptyState phase={live.phase} levelRef={live.levelRef} />}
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
                  className="touch-hit inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-surface-2 pr-1.5 pl-2.5 font-mono text-[11px] font-medium tracking-[0.06em] uppercase transition hover:bg-surface-3 active:scale-[0.97]"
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
                      : "Not live: the screen is blank, and the verses you pick show in the preview only. Turn on Live, or press L, to put them on the screen. The first verse the preacher names turns it on too, unless you've turned it off in this service."}
                </InfoTip>
              </div>
            </div>
  
          {/* The preview fills the panel at 16:9, with the stepper under it. */}
          <div className="flex min-h-0 flex-1 flex-col px-4 pb-4">
            <div className="flex min-h-0 flex-col sm:flex-1">
              <div className="flex h-[60vw] items-center justify-center [container-type:size] sm:h-auto sm:min-h-[110px] sm:flex-1 lg:min-h-[150px]">
                  <div className="@container flex w-[min(100cqw,calc(100cqh*16/9))] flex-col">
                  {/* Like a broadcast monitor: red outline and LIVE when it is on
                      the screen, PREVIEW when it is not. */}
                  <div
                    className={`corners-plain relative aspect-video w-full overflow-hidden rounded-lg shadow-pop ring-1 ${previewLive ? "ring-negative" : "ring-line"}`}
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
                              // A small preview has room for the countdown only.
                              className={`hidden h-[19px] @[17rem]:inline-flex items-center gap-1 rounded bg-black/55 px-1.5 text-[10px] font-bold tabular-nums ring-1 ring-white/15 backdrop-blur-sm ${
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
        {/* Today's scriptures, above the search, as the Song Lyrics playlist sits above the song search: verses join it with the + beside each one found. */}
        <TodayScriptures
          refs={plan.refs}
          bible={bible}
          translations={translations}
          error={plan.error}
          onSave={(next) => void plan.save(next)}
          onAdd={() => {
            setAddingToPlan(true);
            searchBox.current?.focus();
          }}
          // In the translation chosen for it, as a verse quoted in it would be.
          onShow={(ref, inTranslation) => showRef(ref, "search", inTranslation ? { key: refKey(ref), ref, confidence: 1, kind: "explicit", at: Date.now(), translation: inTranslation } : undefined)}
        />
        {/* Search: the same box as every console's (components/search-field), with what it found under it. */}
        <VerseSearch
          churchId={churchId}
          bible={bible}
          quoteBibles={live.quoteBibles}
          context={context}
          serviceIdRef={serviceIdRef}
          searchBox={searchBox}
          adding={addingToPlan}
          onAddingDone={() => setAddingToPlan(false)}
          planned={plan.refs}
          onAdd={(ref) => void plan.save(withPlanned(plan.refs, ref, translation))}
          onShow={(ref) => showRef(ref, "search")}
        />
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
      {/* The getting-started guide: bubbles pointing at the controls, one at a time, once for everyone. */}
      <ConsoleGuide guide="scriptures" userId={userId} ready={!!bible && notStarted} active={active} started={!notStarted} />
    </div>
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
/** What came before point two, read for a first point never numbered: about three minutes. */
const FIRST_POINT_CONTEXT_CHARS = 3400;
/** The point and title routes' error when Kimi's account has no credit (lib/summary/sermon.ts OUT_OF_CREDIT). */
const AI_OUT_OF_CREDIT = "Kimi out of credit";
/** A part of the service as the AI named it, for the operator's card. */
const partName = (part: string) => ({ testimony: "testimonies", offering: "offering", prayer: "prayer", announcements: "announcements", altar_call: "altar call" })[part] ?? part.replace(/_/g, " ");

