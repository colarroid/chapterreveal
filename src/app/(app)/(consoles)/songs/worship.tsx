"use client";

import { SearchField, focusSearch } from "@/components/search-field";
import { ScreenReceipts } from "@/components/screen-receipts";
import { AudioLines, BookOpen, ChevronLeft, ChevronRight, EarOff, ExternalLink, Eye, EyeOff, ListOrdered, Maximize, Mic, Pencil, Plus, Presentation, Trash2, Undo2, WifiOff, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { confirmDialog } from "@/components/confirm";
import { askToGoLive, mayProjectHere } from "@/lib/live/present-check";
import { DisplayQuick } from "@/components/display-quick";
import { RecordArt } from "@/components/record-art";
import { Dropdown } from "@/components/dropdown";
import { SlideView } from "@/components/slide-view";
import { cleanDisplay, sameDisplay, type DisplaySettings } from "@/lib/display/theme";
import { ListeningOrb } from "@/components/listening-orb";
import { Button, Chip, Dots, IconButton, Kbd, Notice } from "@/components/ui";
import { closeProjector, fillProjectorScreen, presentOnProjector, useProjectorOpen } from "@/lib/live/present";
import { CONSOLE_CHANNEL, SCREEN_TAKEN, ScreenSender, screenHeldByOther, TAKEN_ELSEWHERE, type ConsoleMessage } from "@/lib/live/screen";
import type { Slide } from "@/lib/scripture/bible";
import { songKeyterms } from "@/lib/songs/keyterms";
import { outbox } from "@/lib/live/outbox";
import { FollowEngine, usageLift, type Suggested } from "@/lib/songs/engine";
import { SongIndex } from "@/lib/songs/matcher";
import { titleTaken } from "@/lib/songs/same-title";
import { cleanOrder, learnOrder, nextPosition, partStarts, positionOf, sameWords, writtenOrder, type Order, type OrderSource } from "@/lib/songs/order";
import { MIN_SHOWN_MS, pickSounds, soundsBySong, type HeardLine } from "@/lib/songs/sounds";
import { fetchAllSongs, fetchLibrarySong, keepSongs, songsAreFresh, songsInMemory, storedSongs, type FullSong } from "@/lib/songs/store";
import { useLoaded } from "../load-steps";
import { firstLine, songBody, textToSlides } from "@/lib/songs/songs";
import { UnknownSinging, WEAK_SCORE } from "@/lib/songs/unknown";
import { PrayerVerse } from "@/lib/songs/prayer-verse";
import { openVerse } from "@/lib/live/open-verse";
import { formatRef, type VerseRef } from "@/lib/scripture/parser";
import { supabaseBrowser } from "@/lib/supabase/client";
import { EndServiceButton, LevelFill, PreServiceChecks, StartOverlay } from "../scriptures/console";
import { NotHearingNotice, ChatterNotice, MusicNotice, SoundNotice } from "../scriptures/sound-notice";
import { useLiveAfterReload, useLiveService } from "../scriptures/use-live-service";
import { LiveValue, useLiveValue } from "@/lib/live/live-value";
import { CLEAR_SCREEN, clearScreen, isClearKey, isNextKey, isPrevKey } from "../shortcuts";
import { LATE_MS } from "@/lib/live/auto-show";
import { useOrigin } from "@/lib/use-origin";
import { useConsoleActive } from "../active";
import { InfoTip, SwitchTrack } from "@/components/motion";
import { ArrangeOrder } from "./arrange";
import { PublicSongRow, usePublicSongSearch } from "./public-library";
import { SetlistPanel, type Setlist } from "./setlist";
import { SideColumn, useMemberQr } from "../member-card";
import { LiveTakenNotice, type TakenFrom } from "../live-taken";
import { SongEditor, type SongFields } from "./song-editor";
import { SongWebSearch } from "./song-web-search";
import { Unsettled } from "@/lib/songs/unsettled";
import { learnDwell, nextDue, type Dwell, type Shown } from "@/lib/songs/dwell";

export interface LibrarySong {
  id: string;
  title: string;
  author: string;
  firstLine: string;
  /** The church's own version (its edit of the library song). */
  edited?: boolean;
}

const SETLIST_KEY = "scripture.setlist";

/** The slide selected, and where it is in the song's order. */
interface Current {
  id: string;
  slide: number;
  pos?: number;
}

/** What put a slide on screen, for the detection log. */
type ShownHow = "auto" | "early" | "suggestion" | "operator";
/** The preview after Clear song: the lyrics background and no words, as the screen is left. */
const BACKGROUND_ONLY: Slide = { label: "", lines: [], translation: "", kind: "song" };
/** A song listening put up and the operator cleared within this long was the wrong one. */
const WRONG_SONG_MS = 60_000;



const SHOWN = 300;

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

/** Per song, per slide index: the words as they'll be sung today. */
type Edits = Record<string, Record<number, string>>;

const EDITS_KEY = "scripture.worshipEdits";
/** Edits for today are forgotten after this long. */
const EDITS_FOR_MS = 12 * 60 * 60_000;
function loadEdits(churchId: string): Edits {
  try {
    const raw = sessionStorage.getItem(`${EDITS_KEY}:${churchId}`);
    if (!raw) return {};
    const { at, edits } = JSON.parse(raw) as { at: number; edits: Edits };
    return Date.now() - at < EDITS_FOR_MS ? edits : {};
  } catch {
    return {};
  }
}
function keepEdits(churchId: string, edits: Edits) {
  try {
    sessionStorage.setItem(`${EDITS_KEY}:${churchId}`, JSON.stringify({ at: Date.now(), edits }));
  } catch {}
}

function withEdits(song: FullSong, edits: Edits): FullSong {
  const e = edits[song.id];
  if (!e || !Object.keys(e).length) return song;
  return { ...song, slides: song.slides.map((s, i) => (e[i] !== undefined ? { ...s, text: e[i] } : s)) };
}

function toSlide(song: FullSong, i: number): Slide | null {
  const s = song.slides[i];
  if (!s) return null;
  return {
    kind: "song",
    label: `${song.title} (${i + 1}/${song.slides.length})`,
    lines: s.text.split("\n").map((text) => ({ verse: 0, text })),
    translation: "",
    copyright: song.copyright || undefined,
  };
}

export function Worship({
  churchId,
  userId,
  screenToken,
  silenceEndMinutes,
  library,
  setlists: initialSetlists,
  display: initialDisplay,
  canEditDisplay,
}: {
  churchId: string;
  userId: string;
  screenToken: string;
  silenceEndMinutes: number;
  library: LibrarySong[];
  setlists: Setlist[];
  /** How the projector looks (Settings → Display). */
  display: DisplaySettings;
  /** Church admins can change the look from the console. */
  canEditDisplay: boolean;
}) {
  const active = useConsoleActive();
  const router = useRouter();

  // ---- The songs' words -------------------------------------------------------
  // From memory when this tab was open before, else this browser's saved copy
  // (instant), while a fresh copy downloads in the background (lib/songs/store).
  const [songs, setSongs] = useState<FullSong[] | null>(() => songsInMemory(churchId));
  // For the loader shown while the console opens (../console-loader.tsx).
  useLoaded("/songs", "words", !!songs);
  // A download that fails is never an error: the saved copy carries on.
  // Only a computer that has never had the songs, with no internet, waits,
  // trying again quietly every 15 seconds (the list shows its loading dots).
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const saved = songsInMemory(churchId)
      ? Promise.resolve(null)
      : storedSongs(churchId).then((kept) => {
          if (live && kept) setSongs((cur) => cur ?? kept);
          return kept;
        });
    if (songsAreFresh(churchId)) return;
    fetchAllSongs(churchId).then(
      (fresh) => {
        if (!live) return;
        keepSongs(churchId, fresh, true);
        setSongs(fresh);
      },
      async () => {
        // The saved copy may still be on its way: wait for it before deciding there's nothing.
        await saved.catch(() => null);
        if (live && !songsRef.current) timer = setTimeout(() => setRetry((n) => n + 1), 15_000);
      },
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [churchId, retry]);
  // Songs added, edited or deleted here go into the kept copy too.
  useEffect(() => {
    if (songs && songs !== songsInMemory(churchId)) keepSongs(churchId, songs);
  }, [songs, churchId]);
  const byId = useMemo(() => new Map((songs ?? []).map((s, i) => [s.id, i])), [songs]);
  // The whole library indexed for detection: built in the background (about
  // a second for thousands of songs, pausing so the console stays
  // responsive), and only when a song's words change. A flag changing on a
  // song (it joined the church's library) keeps the index as it is.
  const [index, setLibraryIndex] = useState<SongIndex | null>(null);
  const indexRef = useRef<SongIndex | null>(null);
  useEffect(() => {
    indexRef.current = index;
  }, [index]);
  // How the transcriber hears each song, learned in this church's services
  // (lib/songs/sounds.ts, migration 0040): indexed beside the lyrics.
  const [sounds, setSounds] = useState<Map<string, { slide: number; text: string }[]>>(() => new Map());
  useEffect(() => {
    // Missing before migration 0040: then songs are found from their lyrics alone.
    void supabaseBrowser()
      .from("song_sounds")
      .select("song_id, slide, line")
      .order("services", { ascending: false })
      .limit(5000)
      .then(({ data }) => setSounds(soundsBySong((data ?? []) as { song_id: string; slide: number; line: string }[])));
  }, [churchId]);
  const indexed = useRef<{ songs: FullSong[]; sounds: typeof sounds } | null>(null);
  const building = useRef(0);
  useEffect(() => {
    if (!songs) return;
    const last = indexed.current;
    if (last && last.sounds === sounds && last.songs.length === songs.length && last.songs.every((s, i) => s.id === songs[i].id && s.title === songs[i].title && s.slides === songs[i].slides)) return;
    indexed.current = { songs, sounds };
    const token = ++building.current;
    void SongIndex.build(songs.map((s) => (sounds.has(s.id) ? { ...s, heard: sounds.get(s.id) } : s))).then((idx) => {
      // A newer build is on its way: this one is out of date.
      if (building.current === token) setLibraryIndex(idx);
    });
  }, [songs, sounds]);

  // The church's own songs, indexed apart: with no playlist chosen they're
  // listened for first, and only they go up on their own (lib/songs/engine.ts).
  // Rebuilt when a song joins or leaves the library.
  const [ownIndex, setOwnIndex] = useState<SongIndex | null>(null);
  const ownKey = useMemo(() => (songs ?? []).filter((s) => s.inLibrary).map((s) => s.id).join(","), [songs]);
  const ownBuilt = useRef<{ key: string; sounds: typeof sounds; songs: FullSong[] } | null>(null);
  useEffect(() => {
    if (!songs) return;
    const last = ownBuilt.current;
    if (last && last.key === ownKey && last.sounds === sounds && last.songs === songs) return;
    ownBuilt.current = { key: ownKey, sounds, songs };
    const mine = songs.filter((s) => s.inLibrary);
    let live = true;
    void SongIndex.build(mine.map((s) => (sounds.has(s.id) ? { ...s, heard: sounds.get(s.id) } : s))).then((idx) => live && setOwnIndex(idx));
    return () => {
      live = false;
    };
  }, [songs, sounds, ownKey]);

  // ---- Setlists --------------------------------------------------------------
  // The chosen setlist's songs are listened for first; songs outside it are
  // only ever suggested, never put up on their own.
  const [setlists, setSetlists] = useState(initialSetlists);
  const [setlistId, setSetlistId] = useState<string | null>(null);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(SETLIST_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- this computer's choice, known only in the browser
      if (saved && initialSetlists.some((s) => s.id === saved)) setSetlistId(saved);
    } catch {}
  }, [initialSetlists]);
  const chooseSetlist = useCallback((id: string | null) => {
    setSetlistId(id);
    try {
      if (id) localStorage.setItem(SETLIST_KEY, id);
      else localStorage.removeItem(SETLIST_KEY);
    } catch {}
  }, []);
  const activeSetlist = setlists.find((s) => s.id === setlistId) ?? null;
  const setIndex = useMemo(() => {
    if (!songs || !activeSetlist?.song_ids.length) return null;
    const list = activeSetlist.song_ids.map((id) => songs[byId.get(id) ?? -1]).filter(Boolean);
    return list.length ? new SongIndex(list) : null;
  }, [songs, byId, activeSetlist]);
  const titles = useMemo(() => new Map(library.map((s) => [s.id, s.title])), [library]);

  const saveSetlist = useCallback(async (id: string, patch: Partial<Pick<Setlist, "name" | "song_ids">>) => {
    setSetlists((all) => all.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    await supabaseBrowser()
      .from("setlists")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", id);
  }, []);
  const createSetlist = useCallback(async () => {
    const name = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "short" }).format(new Date());
    const { data } = await supabaseBrowser().from("setlists").insert({ church_id: churchId, created_by: userId, name }).select("id, name, song_ids").single();
    if (!data) return;
    setSetlists((all) => [data as Setlist, ...all]);
    chooseSetlist(data.id);
  }, [churchId, userId, chooseSetlist]);
  const deleteSetlist = useCallback(
    async (id: string) => {
      setSetlists((all) => all.filter((s) => s.id !== id));
      chooseSetlist(null);
      await supabaseBrowser().from("setlists").delete().eq("id", id);
    },
    [chooseSetlist],
  );
  const addToSetlist = useCallback(
    (songId: string) => {
      if (activeSetlist && !activeSetlist.song_ids.includes(songId)) void saveSetlist(activeSetlist.id, { song_ids: [...activeSetlist.song_ids, songId] });
    },
    [activeSetlist, saveSetlist],
  );

  // ---- What's selected and what's on screen --------------------------------
  // `pos`: where in the song's order the slide is (a chorus comes up more than once).
  const [current, setCurrent] = useState<Current | null>(null);
  const currentRef = useRef(current);
  /** How each song first came up this session: followed, a suggestion chosen, or picked by hand. */
  const songHow = useRef(new Map<string, "auto" | "suggestion" | "operator">());
  const [isLive, setIsLive] = useState(false);
  const liveRef = useRef(false);
  // Esc: the lyrics come off, the background and Live stay (Enter brings them back).
  const [cleared, setCleared] = useState(false);
  const clearedRef = useRef(false);
  const markCleared = useCallback((on: boolean) => {
    clearedRef.current = on;
    setCleared(on);
  }, []);
  const screen = useRef<ScreenSender | null>(null);
  // Words changed for this service only (a choir that sings it differently).
  // Never saved to the library; kept in this tab for the day, so a reload
  // after a crash mid-service doesn't lose them.
  const [edits, setEdits] = useState<Edits>({});
  const editsRef = useRef(edits);
  useEffect(() => {
    const kept = loadEdits(churchId);
    if (!Object.keys(kept).length) return;
    editsRef.current = kept;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- today's edits kept in this browser, known only there
    setEdits(kept);
  }, [churchId]);
  const original = current ? (songs?.[byId.get(current.id) ?? -1] ?? null) : null;
  const currentSong = useMemo(() => (original ? withEdits(original, edits) : null), [original, edits]);

  const songsRef = useRef(songs);
  const byIdRef = useRef(byId);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability -- refs kept up to date for the callbacks, never read while rendering
    songsRef.current = songs;
    byIdRef.current = byId;
    editsRef.current = edits;
  }, [songs, byId, edits]);
  /** A song as it's sung today: the library's words with this service's edits. */
  const songById = useCallback((id: string) => {
    const song = songsRef.current?.[byIdRef.current.get(id) ?? -1];
    return song ? withEdits(song, editsRef.current) : null;
  }, []);

  /** Changes one slide's words for this service (null puts the original back). */
  const editSlide = useCallback((songId: string, index: number, text: string | null) => {
    const next = { ...editsRef.current, [songId]: { ...editsRef.current[songId] } };
    if (text === null) delete next[songId][index];
    else next[songId][index] = text;
    editsRef.current = next;
    setEdits(next);
    keepEdits(churchId, next);
    // The edited slide is on screen: show the new words straight away.
    const cur = currentRef.current;
    const song = songById(songId);
    if (liveRef.current && cur?.id === songId && cur.slide === index && song) void screen.current?.show(toSlide(song, index));
  }, [songById, churchId]);
  const selectedSlide = currentSong && current ? toSlide(currentSong, current.slide) : null;
  // The member card's QR code, when it's on screen from this console (member-card.tsx).
  const qrBefore = useRef<{ live: boolean } | null>(null);
  const goLiveRef = useRef<(on: boolean) => void>(() => {});
  const takeQr = useCallback((slide: Slide) => {
    qrBefore.current ??= { live: liveRef.current };
    liveRef.current = true;
    setIsLive(true);
    void screen.current?.show(slide);
    setCleared(false);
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

  // ---- The order songs are sung in ------------------------------------------
  // This church's order for a song (learned in its services, or arranged by
  // hand: its variation), else the shared profile of a copied public song
  // (how it's most often sung across every church's services), else as
  // written (lib/songs/order.ts, migrations 0028 and 0031).
  const [orders, setOrders] = useState(new Map<string, { slides: Order; source: "sung" | "arranged" }>());
  // Arranging the open song by hand (./arrange.tsx); the console's keys rest meanwhile.
  const [arrangingFor, setArrangingFor] = useState<string | null>(null);
  // Another song opened: arranging is over (coming back to this one doesn't reopen it).
  if (arrangingFor !== null && arrangingFor !== (current?.id ?? null)) setArrangingFor(null);
  const arranging = arrangingFor !== null && arrangingFor === current?.id;
  const setArranging = (on: boolean) => setArrangingFor(on ? (currentRef.current?.id ?? null) : null);
  const arrangingRef = useRef(arranging);
  useEffect(() => {
    arrangingRef.current = arranging;
  }, [arranging]);
  useEffect(() => {
    const supabase = supabaseBrowser();
    // Before migration 0028 neither exists: songs stay as written.
    void supabase
      .from("song_orders")
      .select("song_id, slides, source")
      .then(({ data }) => setOrders(new Map((data ?? []).map((r) => [r.song_id as string, { slides: r.slides as Order, source: r.source as "sung" | "arranged" }]))));
  }, [churchId]);
  const orderOf = useCallback(
    (song: { id: string; slides: unknown[] } | null): { order: Order; source: OrderSource; performances?: number } => {
      if (!song) return { order: [], source: "written" };
      const n = song.slides.length;
      // As the library has it, unless this church arranged the song by hand
      // (Arrange). The order a song was sung in is no longer applied.
      const own = orders.get(song.id);
      const mine = own?.source === "arranged" ? cleanOrder(own.slides, n) : null;
      if (mine) return { order: mine, source: "arranged" };
      return { order: writtenOrder(n), source: "written" };
    },
    [orders],
  );
  const orderOfRef = useRef(orderOf);
  useEffect(() => {
    orderOfRef.current = orderOf;
  }, [orderOf]);
  /** A song opened at the start of its order. */
  const startOf = useCallback((id: string): Current => {
    const order = orderOfRef.current(songById(id)).order;
    return { id, slide: order[0] ?? 0, pos: 0 };
  }, [songById]);
  /** The slide after this one in the song's order, if any. */
  const nextOf = useCallback((cur: Current): number | undefined => {
    const order = orderOfRef.current(songById(cur.id)).order;
    return order[(cur.pos ?? positionOf(order, cur.slide)) + 1];
  }, [songById]);
  const currentOrder = orderOf(currentSong);

  /** Keeps this church's order for a song (null: back to the written order). */
  const saveOrder = useCallback(
    async (songId: string, slides: Order | null, source: "sung" | "arranged") => {
      if (!/^[0-9a-f-]{36}$/i.test(songId)) return;
      setOrders((m) => {
        const next = new Map(m);
        if (slides) next.set(songId, { slides, source });
        else next.delete(songId);
        return next;
      });
      const table = supabaseBrowser().from("song_orders");
      if (slides) await table.upsert({ church_id: churchId, song_id: songId, slides, source, updated_by: userId, updated_at: new Date().toISOString() });
      else await table.delete().eq("church_id", churchId).eq("song_id", songId);
    },
    [churchId, userId],
  );
  const ordersRef = useRef(orders);
  useEffect(() => {
    ordersRef.current = orders;
  }, [orders]);

  // What went on screen during a service, song by song: when a song is
  // finished, the order it was sung in is kept (unless arranged by hand).
  const path = useRef<{ id: string; steps: { slide: number; at: number }[]; lines: HeardLine[] } | null>(null);
  const serviceRef = useRef<string | null>(null);
  /** Keeps how the song was heard this service, for next time (see lib/songs/sounds.ts). */
  const learnSounds = useCallback((p: NonNullable<typeof path.current>, service: string) => {
    const idx = indexRef.current;
    const at = idx ? idx.songs.findIndex((x) => x.id === p.id) : -1;
    if (!idx || at < 0 || !p.lines.length || Date.now() - (p.steps[0]?.at ?? Date.now()) < MIN_SHOWN_MS || !/^[0-9a-f-]{36}$/i.test(p.id)) return;
    const picked = pickSounds(p.lines, p.id, idx, at);
    if (!picked.length) return;
    void supabaseBrowser()
      .rpc("learn_song_sounds", { p_song: p.id, p_service: service, p_lines: picked })
      .then(({ error }) => {
        if (error) return; // before migration 0040
        // Into this console's index too, without waiting for a reload.
        setSounds((m) => {
          const next = new Map(m);
          const have = next.get(p.id) ?? [];
          const known = new Set(have.map((h) => h.text));
          next.set(p.id, [...have, ...picked.filter((x) => !known.has(x.line)).map((x) => ({ slide: x.slide, text: x.line }))]);
          return next;
        });
      });
  }, []);
  const finishSong = useCallback(() => {
    const p = path.current;
    path.current = null;
    if (!p || !serviceRef.current) return;
    learnSounds(p, serviceRef.current);
    const learned = learnOrder(p.steps, Date.now());
    if (!learned) return;
    // Every performance improves the public song's shared profile (copies
    // only, unedited; the database checks).
    void supabaseBrowser().rpc("record_performance", { p_song: p.id, p_slides: learned, p_service: serviceRef.current });
  }, [learnSounds]);

  const [token, setToken] = useState(screenToken);
  const [display, setDisplay] = useState(initialDisplay);
  // Saved in Settings, here or on another computer: used straight away.
  const onMessage = useCallback((m: ConsoleMessage) => {
    if (m?.type === "screen-token" && m.token) setToken(m.token);
    else if (m?.type === "display") setDisplay((d) => sameDisplay(d, cleanDisplay(m.display)));
  }, []);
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

  // Songs it could be, best first, while detection isn't sure enough to show one.
  const [suggestions, setSuggestions] = useState<Suggested[]>([]);
  // Live went off because another computer took the screen.
  const [elsewhere, setElsewhere] = useState(false);
  /** Live went off here because something else took the screen: told in a pill. */
  const [takenFrom, setTakenFrom] = useState<TakenFrom | null>(null);
  /** A verse said in prayer, between songs, offered to show in Scriptures (see onText). */
  const [prayerVerse, setPrayerVerse] = useState<VerseRef | null>(null);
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
      // A verse offered to show (said between songs) is Scriptures' now.
      setPrayerVerse(null);
      liveRef.current = false;
      setIsLive(false);
      setElsewhere(by === TAKEN_ELSEWHERE);
    };
    window.addEventListener(SCREEN_TAKEN, onTaken);
    return () => window.removeEventListener(SCREEN_TAKEN, onTaken);
  }, []);
  // Every slide goes out in the songs look; a new look re-sends what's up.
  const shownDisplay = useRef(display);
  useEffect(() => {
    if (!screen.current) return;
    screen.current.theme = display.songs;
    if (shownDisplay.current === display) return;
    shownDisplay.current = display;
    const cur = currentRef.current;
    const song = cur ? songById(cur.id) : null;
    if (liveRef.current && song && cur) void (clearedRef.current ? screen.current.clearWords("song") : screen.current.show(toSlide(song, cur.slide)));
  }, [display, token, songById]);
  const origin = useOrigin();
  const outputUrl = token && origin ? `${origin}/screen/${token}` : "";
  const [presenting, setPresenting] = useState(false);
  async function present() {
    if (!outputUrl) return;
    if (!liveRef.current) {
      if (screen.current?.otherOnScreen()) await liveOn();
      else if (await askToGoLive("lyrics")) goLive(true);
    }
    setPresenting(true);
    await presentOnProjector(outputUrl);
    setPresenting(false);
    syncProjector();
  }
  const [projectorOpen, syncProjector, projectorFull] = useProjectorOpen();
  function stopPresenting() {
    closeProjector();
    syncProjector();
  }


  // ---- Following ------------------------------------------------------------
  // Once a song is up, matching follows its lines and other songs are only
  // suggested until the singing has clearly moved on (lib/songs/follow.ts).
  // (No lock button: detection isn't sure enough yet to hold a song for good.)
  const engine = useRef(new FollowEngine());
  /** The song that came up last, when, and whether listening put it there: for telling "wrong" from "done" on Clear song. */
  const firstUp = useRef<{ id: string; at: number; auto: boolean } | null>(null);
  // How widely each song is sung (migration 0027): a small lift for
  // well-known songs and this church's recent ones, to settle near-ties.
  // The songs this church sang in the last few months: hints for the
  // transcriber when no playlist is chosen.
  const recentIds = useRef<string[]>([]);
  useEffect(() => {
    void supabaseBrowser()
      .rpc("song_usage")
      .then(({ data }) => {
        const rows = (data ?? []) as Parameters<typeof usageLift>[0];
        engine.current.usage = usageLift(rows);
        recentIds.current = rows.filter((r) => r.here_recently).map((r) => r.song_id);
      });
  }, []);
  // The detection log (migration 0027), set up once the service is known.
  const logDetection = useRef<((row: Record<string, unknown>) => void) | null>(null);

  /**
   * Selects a slide; when live, it goes to the screen first. `how` says
   * what put it there, for the detection log. A new song is locked (see
   * lib/songs/follow.ts), so following stays on it.
   */
  const putUp = useCallback((id: string, slide: number, how: ShownHow = "operator", pos?: number) => {
    const song = songById(id);
    if (!song) return;
    // How a song first came up, for History (songs_shown.source, migration 0061).
    if (currentRef.current?.id !== id) {
      songHow.current.set(id, how === "early" ? "auto" : how);
      firstUp.current = { id, at: Date.now(), auto: how === "auto" || how === "early" };
    }
    let i = Math.max(0, Math.min(slide, song.slides.length - 1));
    const before = currentRef.current;
    // Where it is in the song's order: as given, the same place if it's the
    // same slide again, back within the part being sung if it's there (the
    // chorus once more from the top), else the next place it comes.
    const order = orderOfRef.current(song).order;
    const from = before?.id === id ? (before.pos ?? -1) : -1;
    const at =
      pos ??
      (before?.id === id && before.slide === i && how !== "early"
        ? (before.pos ?? positionOf(order, i))
        : nextPosition(order, i, from, from >= 0 ? partStarts(song.slides, order) : null, sameWords(song.slides)));
    // A copy of the slide with the same words: show the one at that place.
    if (at >= 0 && order[at] !== undefined) i = order[at];
    // Following landed on what's already up (a copy of it): nothing to do.
    if (how !== "operator" && before?.id === id && before.slide === i && (before.pos === undefined || before.pos === at)) return;
    if (liveRef.current) {
      void screen.current?.show(toSlide(song, i));
      markCleared(false);
      leaveQr();
      logDetection.current?.({ kind: "shown", decision: how, song_id: id, slide: i, current_song_id: before?.id ?? null, current_slide: before?.slide ?? null });
      // Remembered, to learn the order it's sung in once it's over.
      if (path.current?.id !== id) {
        finishSong();
        path.current = { id, steps: [], lines: [] };
      }
      path.current.steps.push({ slide: i, at: Date.now() });
    }
    engine.current.shown(id, before, Date.now(), how === "operator", i);
    // A song detection found in ReedArk's library joins this church's when it goes up.
    if (liveRef.current && !song.inLibrary) {
      setSongs((list) => list?.map((x) => (x.id === id ? { ...x, inLibrary: true } : x)) ?? list);
      void supabaseBrowser()
        .from("church_songs")
        .insert({ church_id: churchId, song_id: id, added_by: userId })
        .then(() => router.refresh());
    }
    const next = { id, slide: i, pos: at >= 0 ? at : undefined };
    currentRef.current = next;
    setCurrent(next);
  }, [songById, markCleared, finishSong, churchId, userId, router, leaveQr]);

  const goLive = useCallback((on: boolean) => {
    liveRef.current = on;
    setIsLive(on);
    markCleared(false);
    leaveQr();
    const cur = currentRef.current;
    const song = cur ? songById(cur.id) : null;
    // Live with no song yet: the background, ready for the first lyrics (not a black screen).
    if (on && !(song && cur)) void screen.current?.clearWords("song");
    else void screen.current?.show(on && song && cur ? toSlide(song, cur.slide) : null);
  }, [songById, markCleared, leaveQr]);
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
  /** The words back up after Hide content (Esc): the same line. */
  const showAgain = useCallback(() => {
    if (clearedRef.current && currentRef.current) putUp(currentRef.current.id, currentRef.current.slide);
  }, [putUp]);
  const clear = useCallback(() => {
    if (!liveRef.current) return;
    void screen.current?.clearWords("song");
    markCleared(true);
    leaveQr();
  }, [markCleared, leaveQr]);

  /** Drops what was learned about how a song is heard (it learns again from the next service). */
  async function forgetSounds(id: string) {
    const ok = await confirmDialog({
      title: "Forget how this song is heard?",
      body: "The sounds learned for it in your services are removed. It's learned again the next time it's sung with the song on screen.",
      confirmLabel: "Forget",
    });
    if (!ok) return;
    const { error } = await supabaseBrowser().from("song_sounds").delete().eq("church_id", churchId).eq("song_id", id);
    if (error) return;
    setSounds((m) => {
      const next = new Map(m);
      next.delete(id);
      return next;
    });
  }

  // Clear song (W): done with this song, or it's the wrong one. Its words
  // come off the screen (the background stays, when live), it's no longer
  // followed, its cards go, and listening won't put it straight back for a
  // couple of minutes (REJECT_MS); picking it by hand still works.
  /** A song has been cleared: the preview shows the background, as the screen does. */
  const [songCleared, setSongCleared] = useState(false);
  const clearSong = useCallback(() => {
    const cur = currentRef.current;
    if (!cur) return;
    setSongCleared(true);
    // Put up by listening and cleared within a minute: it was the wrong song
    // (the detection log, and History's "Wrong song put up"). Later, it was
    // just done.
    const up = firstUp.current;
    if (up?.id === cur.id && up.auto && Date.now() - up.at < WRONG_SONG_MS) {
      logDetection.current?.({ kind: "shown", decision: "rejected", song_id: cur.id, slide: cur.slide, current_song_id: cur.id, current_slide: cur.slide });
    }
    engine.current.reject(cur.id);
    if (path.current?.id === cur.id) path.current = null;
    if (!clearedRef.current) clear();
    currentRef.current = null;
    setCurrent(null);
    setSuggestions([]);
  }, [clear]);

  // Through the song in its order (repeats and all).
  const step = useCallback(
    (dir: 1 | -1) => {
      const cur = currentRef.current;
      if (!cur) return;
      const order = orderOfRef.current(songById(cur.id)).order;
      const at = (cur.pos ?? positionOf(order, cur.slide)) + dir;
      if (at >= 0 && at < order.length) putUp(cur.id, order[at], "operator", at);
    },
    [putUp, songById],
  );

  // ---- Following the singing -----------------------------------------------
  // Off for every church for now (2026-12-06): following moved the lyrics while operators stepped
  // them by hand (Hope Nation, 30 of its 40 moves within 30 s of the operator's), which confused the
  // service. The song and line heard are only suggested (the Sounds like cards); the operator puts them up.
  // Back on: true here (lib/songs/engine.ts holds a slide put up by hand, and yields when it's undone).
  const auto = false;
  const autoRef = useRef(auto);

  useEffect(() => {
    engine.current.library = index;
    engine.current.playlist = setIndex;
    engine.current.own = ownIndex;
  }, [index, setIndex, ownIndex]);
  const sung = useRef(""); // the last finished lines, kept short
  // The last words heard, shown under the song: they change with every word,
  // so only that line redraws (lib/live/live-value.ts), not the console.
  const [heard] = useState(() => new LiveValue(""));
  const picksRef = useRef<Suggested[]>([]);
  // A song being sung that isn't in ReedArk (lib/songs/unknown.ts): offered
  // to add, with the words heard. Dismissed, it stays quiet for a while.
  const unknown = useRef(new UnknownSinging());
  const [unknownHeard, setUnknownHeard] = useState(false);
  const unknownQuietUntil = useRef(0);
  // A verse said in prayer, between songs (lib/songs/prayer-verse.ts): offered to open in Scriptures.
  const prayer = useRef(new PrayerVerse());

  const unsettled = useRef(new Unsettled());
  const onText = useCallback(
    (text: string, final: boolean, lagMs = 0) => {
      const recent = `${sung.current} ${text}`.trim();
      if (final) sung.current = recent.split(/\s+/).slice(-24).join(" ");
      heard.set(recent.split(/\s+/).slice(-14).join(" "));
      const cur = currentRef.current;
      const now = Date.now();
      // Both consoles hear the service; only the one on the screen acts by
      // itself. Not live here while Scriptures or Slides (or another
      // computer) has the screen: songs are only suggested, nothing moves.
      const alone = liveRef.current || !screenHeldByOther(screen.current);
      // Words sung a while ago (sent once the connection came back): the song has moved on; only suggested.
      const late = lagMs > LATE_MS;
      const o = engine.current.hear({ recent, final, current: cur && { ...cur, next: nextOf(cur) }, follow: autoRef.current && alone && !late, now });
        // How this song is heard, for learning (while it's on the screen), and
      // whether this line was clearly the song itself (see lib/songs/sounds.ts).
      if (final && liveRef.current && cur && path.current?.id === cur.id && path.current.lines.length < 400) path.current.lines.push({ text, slide: cur.slide, at: now, sung: o.sung });
      // Only when the songs or slides offered change: the scores move with every word.
      setSuggestions((was) => (was.length === o.suggestions.length && was.every((x, i) => x.id === o.suggestions[i].id && x.slide === o.suggestions[i].slide) ? was : o.suggestions));
      if (o.show) putUp(o.show.id, o.show.slide, o.show.how);
      // Lines that match no song, repeating like singing: a song nobody has added.
      if (final && alone) {
        const matched = o.sung || o.decision === "auto" || o.decision === "early" || o.decision === "stay" || (o.candidates[0]?.score ?? 0) >= WEAK_SCORE;
        unknown.current.hear(text, matched, now);
        const likely = unknown.current.likely(now);
        setUnknownHeard(now >= unknownQuietUntil.current && likely);
        const verse = prayer.current.hear(text, matched || likely, now);
        if (verse) setPrayerVerse(verse);
      }
      // Words read and then given up (never a finished line): kept for measuring (lib/songs/unsettled.ts).
      const dropped = unsettled.current.hear(text, final);
      if (dropped && alone && lagMs <= LATE_MS) {
        logDetection.current?.({ kind: "unsettled", heard: dropped.slice(-600), current_song_id: cur?.id ?? null, current_slide: cur?.slide ?? null });
      }
      // One log line per finished line of singing (not the sermon heard while Scriptures has the screen).
      if (final && alone) {
        logDetection.current?.({
          kind: "heard",
          heard: recent.slice(-600),
          candidates: o.candidates.map((c) => ({ song_id: c.id, slide: c.slide, score: c.score })),
          decision: o.decision,
          song_id: o.chosen?.id ?? null,
          slide: o.chosen?.slide ?? null,
          current_song_id: cur?.id ?? null,
          current_slide: cur?.slide ?? null,
          locked: o.locked,
          playlist: o.playlist,
        });
      }
    },
    [putUp, nextOf, heard],
  );

  // Hints for the transcriber: the setlist's songs, or with no setlist the
  // song that's open and the church's recent songs. Read when Start worship
  // is pressed, and again when the playlist changes while listening.
  const hintSongs = useRef<FullSong[]>([]);
  useEffect(() => {
    const ids = activeSetlist?.song_ids.length ? activeSetlist.song_ids : [...(current ? [current.id] : []), ...recentIds.current];
    hintSongs.current = [...new Set(ids)].map((id) => songs?.[byId.get(id) ?? -1]).filter((s): s is FullSong => !!s);
  }, [activeSetlist, current, songs, byId]);
  const session = useCallback(() => ({ mode: "worship" as const, keyterms: songKeyterms(hintSongs.current) }), []);

  const live = useLiveService({ churchId, userId, bible: null, silenceEndMinutes, onText, session, name: "/songs", ready: true });
  // While listening: the slide of the song up now being sung, as heard (outlined green; G puts it up).
  const sungSlide = live.phase === "idle" || !currentSong ? undefined : suggestions.find((x) => x.id === currentSong.id)?.slide;
  const sungRef = useRef(sungSlide);
  useEffect(() => {
    sungRef.current = sungSlide;
  }, [sungSlide]);

  // How long this church keeps each card up (lib/songs/dwell.ts), from its
  // past services: once the card up now has been up that long, the next
  // card is pointed at ("Next · due"). Most singing isn't heard clearly
  // enough to follow (only the lead's mic reaches the laptop); time is.
  const [dwell, setDwell] = useState<Dwell | null>(null);
  useEffect(() => {
    let on = true;
    void supabaseBrowser()
      .from("song_detections")
      .select("service_id, song_id, slide, at")
      .eq("church_id", churchId)
      .eq("kind", "shown")
      .order("at", { ascending: false })
      .limit(5000)
      .then(({ data, error }) => {
        if (on && !error && data) setDwell(learnDwell(data as Shown[]));
      });
    return () => {
      on = false;
    };
  }, [churchId]);
  /** When the card up now went up, and a clock to see it age. */
  const [cardSince, setCardSince] = useState(() => Date.now());
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const now = Date.now();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the card changed: its time starts now
    setCardSince(now);
    setClock(now);
  }, [current?.id, current?.slide, current?.pos]);
  useEffect(() => {
    if (!dwell || !current) return;
    const t = setInterval(() => setClock(Date.now()), 2000);
    return () => clearInterval(t);
  }, [dwell, current]);
  // Not started yet: the Design button sits on the mic row (below the preview once started).
  const notStarted = live.phase === "idle" || live.phase === "starting";
  // During worship, a calmer console: what changes the library at a click (delete, putting a
  // song back to the library's version, Arrange, forgetting a song's sounds) is put away until
  // End, so nothing is changed by a misclick mid-song. Editing a song's lyrics stays, in full,
  // on the right (nothing changes until Save: churches fix a song's words mid-service), as do
  // adding a song not yet in the library and changing a slide's words for today (double-click).
  const inService = live.phase === "live" || live.phase === "ending";
  const backLive = useLiveAfterReload("/songs", isLive, live.reconnected);
  useEffect(() => {
    if (!backLive || screen.current?.otherOnScreen()) return;
    liveRef.current = true;
    setIsLive(true);
  }, [backLive]);
  const playlistKey = activeSetlist ? `${activeSetlist.id}:${activeSetlist.song_ids.join()}` : "";
  const updateSession = useRef(live.updateSession);
  const listening = live.phase === "live";
  const listeningRef = useRef(listening);
  useEffect(() => {
    updateSession.current = live.updateSession;
    listeningRef.current = listening;
  });
  useEffect(() => {
    if (listeningRef.current) updateSession.current();
  }, [playlistKey]);
  useEffect(() => {
    if (live.phase !== "idle") return;
    sung.current = "";
    prayer.current.reset();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the service ended, known only from the live service
    setPrayerVerse(null);
  }, [live.phase]);

  useEffect(() => {
    const serviceId = live.serviceId;
    logDetection.current = null;
    if (!serviceId) return;
    let on = true;
    // Only once the table exists (migration 0027): rows for a missing table
    // would wait in this browser's save queue for ever.
    void supabaseBrowser()
      .from("song_detections")
      .select("id", { head: true })
      .limit(1)
      .then(({ error }) => {
        if (!on || error) return;
        logDetection.current = (row) =>
          outbox(supabaseBrowser()).add("song_detections", {
            client_id: crypto.randomUUID(),
            service_id: serviceId,
            church_id: churchId,
            at: new Date().toISOString(),
            ...row,
          });
      });
    return () => {
      on = false;
    };
  }, [live.serviceId, churchId]);

  // Orders are learned during a service only. When it ends, the last
  // song's order is kept too (the clean-up runs before the id changes).
  useEffect(() => {
    serviceRef.current = live.serviceId;
    return () => finishSong();
  }, [live.serviceId, finishSong]);

  // Each song that goes up live during a service, once, for the service
  // history, with how it came up. Kept offline
  // first, like the verses.
  const loggedSongs = useRef(new Set<string>());
  const liveSongId = isLive ? (current?.id ?? null) : null;
  const liveSongTitle = isLive ? (original?.title ?? "") : "";
  useEffect(() => {
    // Saved songs only (an unsaved draft has no id the database knows).
    if (!liveSongId || !liveSongTitle || !live.serviceId || !/^[0-9a-f-]{36}$/i.test(liveSongId)) return;
    const key = `${live.serviceId}:${liveSongId}`;
    if (loggedSongs.current.has(key)) return;
    loggedSongs.current.add(key);
    outbox(supabaseBrowser()).add("songs_shown", {
      client_id: crypto.randomUUID(),
      service_id: live.serviceId,
      church_id: churchId,
      song_id: liveSongId,
      title: liveSongTitle.slice(0, 200),
      source: songHow.current.get(liveSongId) ?? "operator",
      shown_at: new Date().toISOString(),
    });
  }, [liveSongId, liveSongTitle, live.serviceId, churchId]);

  // ---- Keyboard ------------------------------------------------------------
  useEffect(() => {
    // Only the console on screen answers the keyboard (see ../active.ts).
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (arrangingRef.current || t.closest("input, textarea, [role=listbox], [contenteditable=true]")) return;
      // Alt + 1 to 3 puts up a suggested song.
      if (e.altKey && !e.ctrlKey && !e.metaKey && /^[1-3]$/.test(e.key)) {
        const x = picksRef.current[Number(e.key) - 1];
        if (x) {
          e.preventDefault();
          putUp(x.id, x.slide, "suggestion");
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // Space on a focused button presses it, as it always does.
      if (e.key === " " && t.closest("button, a, [role=button], [role=switch]")) return;
      // The same keys in every console, a presenter remote's included (../shortcuts.tsx).
      if (isNextKey(e.key)) {
        e.preventDefault();
        step(1);
      } else if (isPrevKey(e.key)) {
        e.preventDefault();
        step(-1);
      } else if (e.key === "l" || e.key === "L") toggleLive();
      // Not live here: whatever another console put up comes off.
      else if (isClearKey(e.key)) {
        if (liveRef.current) clear();
        else clearScreen();
      }
      else if (e.key === "Enter" && clearedRef.current && currentRef.current) {
        e.preventDefault();
        putUp(currentRef.current.id, currentRef.current.slide);
      }
      else if ((e.key === "w" || e.key === "W") && currentRef.current) clearSong();
      // G: the card being sung (outlined green) goes up.
      else if ((e.key === "g" || e.key === "G") && currentRef.current && sungRef.current !== undefined) {
        e.preventDefault();
        putUp(currentRef.current.id, sungRef.current, "suggestion");
      }
      // 1 to 9: that card of the song, as the cards are numbered on screen.
      else if (/^[1-9]$/.test(e.key) && currentRef.current) {
        const cur = currentRef.current;
        const order = orderOfRef.current(songById(cur.id)).order;
        const at = Number(e.key) - 1;
        if (at < order.length) {
          e.preventDefault();
          putUp(cur.id, order[at], "operator", at);
        }
      }
      // C: the next chorus (from the top again after the last).
      else if ((e.key === "c" || e.key === "C") && currentRef.current) {
        const cur = currentRef.current;
        const song = songById(cur.id);
        const order = orderOfRef.current(song).order;
        const from = cur.pos ?? positionOf(order, cur.slide);
        const isChorus = (p: number) => song?.slides[order[p]]?.label === "Chorus";
        const ahead = order.findIndex((_, p) => p > from && isChorus(p));
        const at = ahead >= 0 ? ahead : order.findIndex((_, p) => isChorus(p));
        if (at >= 0) {
          e.preventDefault();
          putUp(cur.id, order[at], "operator", at);
        }
      }
      else focusSearch(e, searchBox.current);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, step, clear, putUp, toggleLive, clearSong, songById]);
  // Esc or B in another console: the words come off here if they're up.
  useEffect(() => {
    const off = () => liveRef.current && clear();
    window.addEventListener(CLEAR_SCREEN, off);
    return () => window.removeEventListener(CLEAR_SCREEN, off);
  }, [clear]);

  // ---- Library and editing --------------------------------------------------
  const [query, setQuery] = useState("");
  const searchBox = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState<FullSong | "new" | null>(null);
  /** The slide to open the editor at (its lines selected), from a slide's pencil. */
  const [editAt, setEditAt] = useState<number | null>(null);
  /** A new song's starting words (heard during worship), for the song form. */
  const [draft, setDraft] = useState<SongFields | null>(null);
  /** The song form, empty (not with words heard). */
  const addSong = () => {
    setDraft(null);
    setEditing("new");
  };
  // Library songs already in this church's library.
  const copied = useMemo(() => new Set([...library.map((x) => x.id), ...(songs ?? []).filter((x) => x.inLibrary).map((x) => x.id)]), [library, songs]);
  // A word after saving (a version kept for this church, sent for review).
  const [saved, setSaved] = useState("");
  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(""), 8000);
    return () => clearTimeout(t);
  }, [saved]);
  /** Songs added while another was being presented, waiting their turn. */
  const [queue, setQueue] = useState<string[]>([]);
  const folded = useMemo(() => {
    const words = new Map((songs ?? []).map((s) => [s.id, fold(songBody(s.slides))]));
    return library.map((s) => ({ s, key: fold(`${s.title} ${s.author} ${s.firstLine}`), words: words.get(s.id) ?? "" }));
  }, [library, songs]);
  const matches = useMemo(() => {
    const q = fold(query.trim());
    if (!q) return library;
    return folded.filter(({ key, words }) => key.includes(q) || (q.length >= 3 && words.includes(q))).map(({ s }) => s);
  }, [folded, library, query]);
  // One search for every song: the church's library first (above, at once),
  // then ReedArk library songs it hasn't added yet, each with its Add button.
  const publicSearch = usePublicSongSearch(query);
  const publicMatches = useMemo(() => (publicSearch.results ?? []).filter((s) => !copied.has(s.id)), [publicSearch.results, copied]);

  /** Opens a song at the start of its order. */
  function open(id: string) {
    const c = startOf(id);
    currentRef.current = c;
    setCurrent(c);
  }

  /** Puts a saved song into the console's songs straight away, not after a reload of them all. */
  function keep(saved: FullSong) {
    setSongs((list) => (list ? [...list.filter((x) => x.id !== saved.id), saved].sort((a, b) => a.title.localeCompare(b.title)) : list));
    router.refresh(); // the library list beside it
  }

  /** A new song opens at once, unless one is being presented: then it waits in Up next. */
  function arrive(id: string) {
    if (liveRef.current && currentRef.current !== null) setQueue((q) => (q.includes(id) ? q : [...q, id]));
    else open(id);
  }

  /**
   * Saves a song (migration 0037). New: it joins the ReedArk library, or
   * the church is tagged on the same words if they're there. An edit: the
   * library song itself when only this church has it, else this church's
   * own version, also sent to ReedArk as a suggested correction.
   */
  async function save(fields: SongFields, existing: FullSong | null): Promise<string | void> {
    const args = {
      p_title: fields.title,
      p_author: fields.author,
      p_copyright: fields.copyright,
      p_ccli: fields.ccli_number,
      p_slides: fields.slides,
      p_body: songBody(fields.slides),
      p_first_line: firstLine(fields.slides),
    };
    const supabase = supabaseBrowser();
    // A new song, or one renamed, under a title the library has already: ask for a change first.
    if (!existing || existing.title.trim().toLowerCase() !== fields.title.trim().toLowerCase()) {
      const taken = await titleTaken(supabase, fields.title, fields.author, existing?.id);
      if (taken) return taken;
    }
    if (existing) {
      const { data, error } = await supabase.rpc("save_song", { p_song: existing.id, ...args });
      if (error) return error.message;
      setEditing(null);
      keep({ id: existing.id, ...fields, edited: data === "version" });
      if (data === "version") setSaved("Saved for your church. The change is also sent to ReedArk to consider for everyone.");
      return;
    }
    const { data, error } = await supabase.rpc("add_song", args);
    if (error || !data) return error?.message ?? "Could not save the song.";
    setEditing(null);
    const id = data as string;
    // The same words were in the library already: it's that song, as the library has it.
    const known = await fetchLibrarySong(id);
    keep(known ?? { id, ...fields });
    arrive(id);
  }

  /** Add to my library: a tag on the library song, no copy of its words. */
  const copyFromPublic = useCallback(
    async (songId: string): Promise<string | void> => {
      const supabase = supabaseBrowser();
      const src = await fetchLibrarySong(songId);
      if (!src) return "This song is no longer in the library.";
      const { error } = await supabase.from("church_songs").insert({ church_id: churchId, song_id: songId, added_by: userId });
      if (error && error.code !== "23505") return error.message;
      keep(src);
      arrive(songId);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keep/arrive read refs and setters only
    [churchId, userId],
  );

  /** Back to the library's version of a song this church has edited. */
  async function resetSong(song: FullSong) {
    const ok = await confirmDialog({
      title: `Use the library's "${song.title}"?`,
      body: "Your church's changes to it are removed, and so is the suggestion sent with them.",
      confirmLabel: "Use the library's",
    });
    if (!ok) return;
    const supabase = supabaseBrowser();
    const { error } = await supabase.rpc("reset_song", { p_song: song.id });
    if (error) return;
    const data = await fetchLibrarySong(song.id);
    if (data) keep(data);
  }


  /** Opens a song from Up next. */
  function openQueued(id: string) {
    setQueue((q) => q.filter((x) => x !== id));
    setEditing(null);
    open(id);
  }

  /**
   * Deletes a song (migration 0046). One this church added that no other
   * church has goes from ReedArk completely; any other only leaves this
   * church's library, staying in ReedArk for the others (and for detection).
   */
  async function remove(song: FullSong) {
    const supabase = supabaseBrowser();
    const check = await supabase.rpc("song_is_ours", { p_song: song.id });
    const ours = !check.error && check.data === true;
    const ok = await confirmDialog(
      ours
        ? {
            title: `Delete "${song.title}"?`,
            body: "It's deleted from ReedArk completely: your library, All songs and song detection, and it leaves your playlists. Services it was sung in keep its name. This can't be undone.",
            confirmLabel: "Delete",
            danger: true,
          }
        : {
            title: `Take "${song.title}" out of your library?`,
            body: song.edited
              ? "Your church's changes to it go too. The song stays in the ReedArk library (other churches use it), and you can add it again."
              : "It stays in the ReedArk library (other churches use it, or it came from there), and you can add it again.",
            confirmLabel: "Take it out",
            danger: true,
          },
    );
    if (!ok) return;
    let gone = false;
    if (check.error) {
      // Before migration 0046: out of this library, as before.
      if (song.edited) await supabase.rpc("reset_song", { p_song: song.id });
      await supabase.from("church_songs").delete().eq("church_id", churchId).eq("song_id", song.id);
    } else {
      const { data, error } = await supabase.rpc("delete_song", { p_song: song.id });
      if (error) {
        setSaved("");
        await confirmDialog({ title: "Couldn't delete it", body: error.message, confirmLabel: "OK", cancelLabel: "Close" });
        return;
      }
      gone = data === "deleted";
    }
    if (currentRef.current?.id === song.id) {
      currentRef.current = null;
      setCurrent(null);
    }
    // Deleted: gone from everything here. Taken out: still listened for, just not in the library.
    setSongs((list) => (gone ? list?.filter((x) => x.id !== song.id) : list?.map((x) => (x.id === song.id ? { ...x, inLibrary: false, edited: false } : x))) ?? list);
    setQueue((q) => q.filter((x) => x !== song.id));
    if (gone) setSetlists((all) => all.map((s) => ({ ...s, song_ids: s.song_ids.filter((x) => x !== song.id) })));
    router.refresh();
  }

  // For the rows of the song list: kept stable, reading the latest state.
  const rowActions = useRef<{ edit: (id: string) => void; remove: (id: string) => void; reset: (id: string) => void }>({ edit: () => {}, remove: () => {}, reset: () => {} });
  useEffect(() => {
    rowActions.current = {
      edit: (id) => {
        const song = songs?.[byId.get(id) ?? -1];
        if (song) setEditing(song);
      },
      remove: (id) => {
        const song = songs?.[byId.get(id) ?? -1];
        if (song) void remove(song);
      },
      reset: (id) => {
        const song = songs?.[byId.get(id) ?? -1];
        if (song) void resetSong(song);
      },
    };
  });
  const editRow = useCallback((id: string) => rowActions.current.edit(id), []);
  const removeRow = useCallback((id: string) => rowActions.current.remove(id), []);
  const resetRow = useCallback((id: string) => rowActions.current.reset(id), []);

  const onAir = isLive && !cleared ? (qr ?? selectedSlide) : null;
  // Suggestions that aren't what's already up, with their titles.
  const picks = (live.phase === "idle" ? [] : suggestions)
    .filter((x) => current?.id !== x.id || current.slide !== x.slide)
    .map((x) => ({ ...x, title: songs?.[byId.get(x.id) ?? -1]?.title }))
    .filter((x): x is Suggested & { title: string } => !!x.title);
  // For Alt+1, 2, 3.
  useEffect(() => {
    picksRef.current = picks;
  });

  return (
    <div className="flex flex-col gap-4 py-4 pr-4 lg:grid lg:h-dvh lg:min-h-[520px] lg:grid-cols-[minmax(0,1fr)_minmax(320px,400px)]">
      <div className="flex min-h-0 flex-col gap-4">
        {/* Controls */}
        <LiveTakenNotice from={takenFrom} onGoLive={() => void liveOn()} onDismiss={() => setTakenFrom(null)} />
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

            {/* Listening shows on the song panel; only a dropped connection shows here. */}
            {live.phase === "live" && live.status !== "live" && (
              <Chip tone="warn">
                <WifiOff size={13} /> Reconnecting
              </Chip>
            )}
            {/* Before worship starts, Design sits on the mic row; once it starts, below the preview. */}
            {canEditDisplay && notStarted && <DisplayQuick churchId={churchId} kind="songs" display={display} onChange={setDisplay} drop="down" />}
          </div>
        </div>

        {live.error && <div className="rounded-lg bg-warning/12 px-4 py-2.5 text-sm font-semibold text-warning">{live.error}</div>}

        <SoundNotice show={live.phase === "live" && live.warnings.poorSound} serviceId={live.serviceId} />
        {/* Only while a song is on the screen: music between sermon parts isn't worship. */}
        <MusicNotice show={live.phase === "live" && !live.following && !!onAir && live.warnings.musicNoWords && !live.warnings.poorSound} serviceId={live.serviceId} />
        {/* The console listening (the other only follows): the connection to the transcriber down for more than a moment. */}
        {!live.following && live.phase === "live" && <NotHearingNotice since={live.warnings.notHearingSince} />}
        {!live.following && live.phase === "live" && <ChatterNotice since={live.chatterAsk} onKeep={live.keepListening} onStop={() => void live.end("operator")} />}
        <EndServiceButton live={live} label="End worship" confirmTitle="End worship?" confirmBody="Listening stops. What's on the screen stays until you change it." />
        {/* Covered until worship starts: listening is how songs are followed and detection improves. */}
        <div className="relative grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          {notStarted && (
            <StartOverlay
              live={live}
              ready={!!songs}
              notReadyLabel="Loading songs"
              title="Ready when worship starts"
              action="Start worship"
              checks={<PreServiceChecks live={live} projectorOpen={projectorOpen} projectorFull={projectorFull} presenting={presenting} onPresent={() => void present()} onFill={fillProjectorScreen} />}
            />
          )}
          {/* The song */}
          <section className="flex min-h-[320px] flex-col overflow-hidden card lg:min-h-0">
            <>
                <div className="flex h-14 shrink-0 items-center gap-2 px-4">
                  <h2 className="console-title min-w-0 flex-1 truncate">{currentSong?.title ?? "Song"}</h2>
                  {/* Done with this song, or it's the wrong one: off the screen, the background stays. */}
                  {currentSong && (
                    <button
                      type="button"
                      onClick={clearSong}
                      title="Clear song: its words come off the screen and the background stays (W)"
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-surface-2 px-3 console-action text-muted transition hover:bg-negative/10 hover:text-negative active:scale-[0.97]"
                    >
                      <X size={13} /> <span className="hidden sm:inline">Clear song</span>
                    </button>
                  )}
                  {currentSong && sounds.has(currentSong.id) && !inService && (
                    <IconButton
                      label={`Learned how this song is heard (${sounds.get(currentSong.id)!.length} lines from your services). Click to forget.`}
                      onClick={() => void forgetSounds(currentSong.id)}
                      className="text-accent"
                    >
                      <EarOff size={16} />
                    </IconButton>
                  )}
                </div>

                {/* Up next: songs added while another was on screen. */}
                {queue.length > 0 && (
                  <div className="mx-3 mb-2 flex flex-wrap items-center gap-1.5 rounded-lg bg-surface-2 px-2.5 py-2">
                    <span className="console-label mr-1 text-faint">Up next</span>
                    {queue.map((id) => (
                      <span key={id} className="inline-flex items-center rounded-full bg-surface-3 pl-3 text-sm font-semibold">
                        <button type="button" onClick={() => openQueued(id)} className="max-w-56 truncate py-1 hover:underline" title="Open this song">
                          {titles.get(id) ?? songs?.find((s) => s.id === id)?.title ?? "New song"}
                        </button>
                        <IconButton label="Remove from Up next" onClick={() => setQueue((q) => q.filter((x) => x !== id))} className="h-7 w-7 hover:bg-ink/10!">
                          <X size={13} />
                        </IconButton>
                      </span>
                    ))}
                  </div>
                )}

                {/* A verse said in prayer, not sung: open it in Scriptures to put it up. */}
                {prayerVerse && (
                  <div className="mx-3 mb-2 flex flex-wrap items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm">
                    <BookOpen size={15} className="shrink-0 text-muted" />
                    <span className="min-w-0 flex-1">
                      Heard <span className="font-semibold">{formatRef(prayerVerse)}</span>
                    </span>
                    {/* The sermon has started: the verse up, and Scriptures on the screen, in one click. */}
                    <Button
                      size="sm"
                      onClick={() => {
                        openVerse(prayerVerse, true);
                        setPrayerVerse(null);
                      }}
                    >
                      Show on screen
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        openVerse(prayerVerse);
                        setPrayerVerse(null);
                      }}
                    >
                      Open in Scriptures
                    </Button>
                    <IconButton label="Dismiss" onClick={() => setPrayerVerse(null)} className="h-8 w-8">
                      <X size={14} />
                    </IconButton>
                  </div>
                )}

                {/* Singing that matches no song in ReedArk: add it, with the words heard. */}
                {unknownHeard && (
                  <div className="mx-3 mb-2 flex flex-wrap items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm">
                    <AudioLines size={15} className="shrink-0 text-muted" />
                    <span className="min-w-0 flex-1">Sounds like a song that isn&apos;t in ReedArk.</span>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setDraft({ title: "", author: "", copyright: "", ccli_number: "", slides: textToSlides(unknown.current.draft()) });
                        setEditing("new");
                        setUnknownHeard(false);
                        unknown.current.reset();
                      }}
                    >
                      <Plus size={13} /> Add it
                    </Button>
                    <IconButton
                      label="Not a song: dismiss"
                      onClick={() => {
                        setUnknownHeard(false);
                        unknown.current.reset();
                        unknownQuietUntil.current = Date.now() + 2 * 60_000;
                      }}
                      className="h-8 w-8"
                    >
                      <X size={14} />
                    </IconButton>
                  </div>
                )}

                {/* Heard, but not sure enough (or Follow is off): the songs it
                    could be, best first. One click (or Alt+1, 2, 3) puts one up. */}
                {picks.length > 0 && (
                  <div className="mx-3 mb-2 flex flex-wrap items-center gap-1.5 rounded-lg bg-accent-fill/10 px-2.5 py-2">
                    <span className="console-action mr-1 inline-flex items-center gap-1.5 text-accent">
                      <AudioLines size={15} /> Sounds like
                    </span>
                    {picks.map((x, i) => (
                      <button
                        key={x.id}
                        type="button"
                        onClick={() => putUp(x.id, x.slide, "suggestion")}
                        title={`Show ${x.title}, slide ${x.slide + 1} (Alt+${i + 1})`}
                        className={`inline-flex h-8 max-w-full min-w-0 items-center gap-2 rounded-full pr-1.5 pl-3 text-sm transition active:scale-[0.97] ${
                          i === 0 ? "bg-accent-fill font-bold text-on-accent hover:brightness-105" : "bg-surface font-semibold text-ink hover:bg-surface-3"
                        }`}
                      >
                        <span className="min-w-0 truncate">{x.title}</span>
                        <span className={`shrink-0 text-xs tabular-nums ${i === 0 ? "opacity-70" : "text-muted"}`}>{x.slide + 1}</span>
                        <Kbd>{`⌥${i + 1}`}</Kbd>
                      </button>
                    ))}
                  </div>
                )}

                {currentSong && (
                  <OrderBar
                    source={currentOrder.source}
                    arranging={arranging}
                    canArrange={/^[0-9a-f-]{36}$/i.test(currentSong.id) && !inService}
                    onArrange={() => setArranging(true)}
                  />
                )}
                {currentSong && arranging ? (
                  <ArrangeOrder
                    key={currentSong.id}
                    slides={currentSong.slides}
                    initial={orderOf({ id: currentSong.id, slides: currentSong.slides }).order}
                    canReset={orders.get(currentSong.id)?.source === "arranged"}
                    onSave={(order) => {
                      void saveOrder(currentSong.id, order, "arranged");
                      setArranging(false);
                    }}
                    onReset={() => {
                      void saveOrder(currentSong.id, null, "arranged");
                      setArranging(false);
                    }}
                    onCancel={() => setArranging(false)}
                  />
                ) : currentSong ? (
                  <SlideGrid
                    key={currentSong.id}
                    song={currentSong}
                    order={currentOrder.order}
                    edited={edits[currentSong.id]}
                    active={current ? (current.pos ?? positionOf(currentOrder.order, current.slide)) : -1}
                    onAir={!!onAir}
                    // While listening: the slide of this song being sung now, as heard.
                    sung={sungSlide}
                    // Up its usual time and no other card heard: the next one.
                    due={
                      onAir && current && dwell && (sungSlide === undefined || sungSlide === current.slide) && nextDue(dwell, current.id, current.slide, clock - cardSince)
                        ? (current.pos ?? positionOf(currentOrder.order, current.slide)) + 1
                        : undefined
                    }
                    onPick={(i, pos) => putUp(currentSong.id, i, "operator", pos)}
                    onEdit={(i, text) => editSlide(currentSong.id, i, text)}
                    // The song's own words, not today's changes, open in the editor on the right.
                    onEditSong={(i) => {
                      if (!original) return;
                      setEditAt(i);
                      setEditing(original);
                    }}
                  />
                ) : (
                  <div className="grid flex-1 place-items-center px-6 text-center">
                    {live.phase === "live" ? (
                      // As the Scriptures console listens: the pixel loader.
                      <div className="flex flex-col items-center">
                        {/* Ripples with the singing coming in (components/listening-orb.tsx). */}
                        <ListeningOrb levelRef={live.levelRef} />
                        <p className="mt-3 max-w-xs text-sm text-muted">Songs appear here as they&apos;re sung.</p>
                      </div>
                    ) : (
                      <div>
                        <RecordArt size={52} className="mx-auto text-ink" />
                        <p className="mt-4 font-bold">Choose a song</p>
                        <p className="mt-0.5 max-w-xs text-sm text-muted">Or start worship to follow the singing.</p>
                      </div>
                    )}
                  </div>
                )}
                {live.phase === "live" && <HearingLine heard={heard} />}
            </>
          </section>

          {/* Preview. @container: the Hide content button goes icon-only when this panel is narrow. */}
          <section className="@container flex min-h-0 flex-col card">
            <div className="flex h-14 shrink-0 items-center gap-3 px-4">
              {isLive ? (
                <>
                  <h2 className="sr-only">Preview</h2>
                  {/* Hide content: the words off, the background kept (Esc); Show puts the same words back (Enter). */}
                  <button
                    type="button"
                    aria-label={cleared ? "Show content" : "Hide content"}
                    onClick={cleared ? showAgain : clear}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-surface-2 px-2.5 console-action transition hover:bg-surface-3 active:scale-[0.97]"
                  >
                    {cleared ? <Eye size={13} aria-hidden /> : <EyeOff size={13} aria-hidden />}
                    <span className="hidden @md:inline">{cleared ? "Show content" : "Hide content"}</span>
                    <Kbd>{cleared ? "Enter" : "Esc"}</Kbd>
                  </button>
                </>
              ) : (
                <h2 className="console-title whitespace-nowrap">Preview</h2>
              )}
              <ScreenReceipts token={token} />
              <span className="ml-auto" />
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
                  ? "Live: the lyrics you pick go straight to the screen. Hide content (Esc) takes the words off and keeps the background; turning Live off (L) blanks the screen."
                  : elsewhere
                    ? "Not live here: another computer is projecting. Turn on Live to project from this one instead (you're asked first)."
                    : "Not live: the screen is blank, and the lyrics you pick show in the preview only. Turn on Live, or press L, to put them on the screen."}
              </InfoTip>
            </div>
            {/* The preview fills the panel at 16:9; the stepper and buttons sit
                under it, outside the box sized to it (as in the Scriptures console),
                so on a narrow screen they wrap below instead of pushing it up. */}
            <div className="flex min-h-0 flex-1 flex-col px-4 pb-4">
              <div className="flex min-h-0 flex-col lg:flex-1">
                <div className="flex h-[60vw] items-center justify-center [container-type:size] lg:h-auto lg:min-h-[150px] lg:flex-1">
                  <div className="flex w-[min(100cqw,calc(100cqh*16/9))] flex-col">
                    <div className={`relative aspect-video w-full overflow-hidden rounded-lg shadow-pop ${onAir ? "ring-2 ring-negative" : "ring-1 ring-line"}`}>
                      {/* After Clear song: the background on its own, as the screen shows it. Before any song: clear, as it was. */}
                      <SlideView slide={qr ?? selectedSlide ?? (songCleared ? BACKGROUND_ONLY : null)} theme={qr ? undefined : display.songs} />
                      {!selectedSlide &&
                        !qr &&
                        (songCleared ? (
                          <span className="absolute inset-0 grid place-items-center text-xs font-semibold text-white/50 [text-shadow:0_1px_2px_rgb(0_0_0/0.6)]">No song</span>
                        ) : (
                          <span className="absolute inset-0 grid place-items-center text-xs font-semibold text-white/30">Screen is clear</span>
                        ))}
                    </div>
                  </div>
                </div>
              </div>
              {/* The slide counter centred under the preview, the projector buttons on a row of their own below. */}
              <div className="mt-3 flex shrink-0 flex-col items-center gap-2">
                    {/* Only once a song's slide is up: nothing to step through before. */}
                    {currentSong && current && (
                    <div className="inline-flex h-10 items-center rounded-full bg-surface-2 p-0.5">
                      <IconButton label="Previous slide (←)" onClick={() => step(-1)} className="h-9 w-9 text-ink hover:bg-surface-3">
                        <ChevronLeft size={18} />
                      </IconButton>
                      <span className="min-w-20 px-2 text-center text-sm font-bold text-ink tabular-nums">
                        {(current.pos ?? positionOf(currentOrder.order, current.slide)) + 1} / {currentOrder.order.length}
                      </span>
                      <IconButton label="Next slide (→ or Space)" onClick={() => step(1)} className="h-9 w-9 text-ink hover:bg-surface-3">
                        <ChevronRight size={18} />
                      </IconButton>
                    </div>
                    )}
                    {outputUrl && (
                      <div className="flex flex-wrap items-center justify-center gap-1">
                        <a
                          href={outputUrl}
                          target="_blank"
                          rel="noreferrer"
                          aria-label="Open the output page in a new tab"
                          className="grid h-10 w-10 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-ink"
                        >
                          <ExternalLink size={16} />
                        </a>
                        {/* The projector window isn't filling its screen (the address bar shows): one click here fixes it. */}
                        {projectorOpen && !projectorFull && (
                          <Button size="sm" variant="outline" className="h-10" onClick={fillProjectorScreen} title="The projector window isn't full screen yet. Click to fill it.">
                            <Maximize size={14} /> Fill projector screen
                          </Button>
                        )}
                        {projectorOpen ? (
                          <Button size="sm" variant="secondary" className="h-10" onClick={stopPresenting} title="Close the projector window">
                            <Presentation size={16} /> Stop projecting
                          </Button>
                        ) : (
                          <Button size="sm" className="h-10" loading={presenting} onClick={present}>
                            <Presentation size={16} /> Project
                          </Button>
                        )}
                        {canEditDisplay && !notStarted && <DisplayQuick churchId={churchId} kind="songs" display={display} onChange={setDisplay} />}
                      </div>
                    )}
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Library, or the song form in its place. Outside the start panel, so
          songs can be added and edited before worship starts. */}
      <SideColumn>
      {editing ? (
        <aside className="flex min-h-[460px] flex-1 flex-col overflow-hidden card lg:min-h-0">
          <SongEditor
            key={editing === "new" ? "new" : `${editing.id}:${editAt ?? ""}`}
            initial={editing === "new" ? draft : editing}
            focusSlide={editing === "new" ? undefined : (editAt ?? undefined)}
            heading={editing === "new" ? "Add a song" : "Edit song"}
            onCancel={() => {
              setEditing(null);
              setDraft(null);
            }}
            onSave={(f) => save(f, editing === "new" ? null : editing)}
          />
        </aside>
      ) : (
        <aside className="flex min-h-[460px] flex-1 flex-col gap-3 card p-3 lg:min-h-0">
          <div className="flex items-center gap-2 px-1 pt-1">
            <h2 className="sr-only">Songs</h2>
            <span className="console-title">
              My library <span className="console-label ml-1 text-faint tabular-nums">{library.length.toLocaleString()}</span>
            </span>
            {!songs && <Dots className="text-faint" />}
            <Button size="sm" variant="secondary" className="ml-auto shrink-0" onClick={addSong}>
              <Plus size={13} /> Add song
            </Button>
          </div>
          {saved && <Notice tone="ok">{saved}</Notice>}
          <SetlistPanel
            setlists={setlists}
            activeId={setlistId}
            titles={titles}
            currentSongId={current?.id ?? null}
            onSelect={chooseSetlist}
            onCreate={createSetlist}
            onRename={(id, name) => void saveSetlist(id, { name })}
            onDelete={deleteSetlist}
            onChange={(id, song_ids) => void saveSetlist(id, { song_ids })}
            onOpen={(id) => {
              setEditing(null);
              open(id);
            }}
          />
          <SearchField label="Find a song" inputRef={searchBox} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Escape" && (setQuery(""), e.currentTarget.blur())} placeholder="Find a song" />
          <ol className="min-h-0 flex-1 overflow-y-auto">
            {matches.slice(0, SHOWN).map((s) => (
              <LibraryRow
                key={s.id}
                song={s}
                active={s.id === current?.id}
                inSetlist={!!activeSetlist?.song_ids.includes(s.id)}
                onAdd={activeSetlist ? addToSetlist : undefined}
                onEdit={songs ? editRow : undefined}
                onRemove={songs && !inService ? removeRow : undefined}
                onReset={songs && !inService ? resetRow : undefined}
                onOpen={() => {
                  setEditing(null);
                  open(s.id);
                }}
              />
            ))}
            {matches.length > SHOWN && <li className="px-3 py-3 text-center text-xs text-muted">{(matches.length - SHOWN).toLocaleString()} more. Search to narrow the list.</li>}
            {/* Songs from the ReedArk library, after the church's own. */}
            {query.trim().length >= 2 && publicMatches.length > 0 && (
              <>
                <li className="console-label px-3 pt-4 pb-1 text-faint">From the ReedArk library</li>
                {publicMatches.map((s) => (
                  <PublicSongRow key={s.id} song={s} onCopy={copyFromPublic} />
                ))}
              </>
            )}
            {query.trim() && publicSearch.searching && (
              <li className="flex items-center justify-center gap-2 px-3 py-3 text-xs text-muted">
                <Dots /> Searching the library
              </li>
            )}
            {query.trim() && matches.length === 0 && publicMatches.length === 0 && !publicSearch.searching && (
              <li className="px-3 py-8 text-center text-sm text-muted">
                {query.trim().length >= 2 ? (
                  // The "no match" line goes once the web search starts.
                  <SongWebSearch
                    key={query.trim()}
                    query={query.trim()}
                    hint="No songs match, here or in the ReedArk library."
                    onFound={(song) => {
                      setDraft(song);
                      setEditing("new");
                    }}
                  />
                ) : (
                  "No songs match, here or in the ReedArk library."
                )}
              </li>
            )}
            {/* Found some, but not the one: the same search online. */}
            {query.trim().length >= 2 && (matches.length > 0 || publicMatches.length > 0) && !publicSearch.searching && (
              <li className="mx-3 mt-4 mb-2 border-t border-line pt-4 text-center text-sm text-muted">
                <SongWebSearch
                  key={query.trim()}
                  query={query.trim()}
                  hint="Not this song?"
                  onFound={(song) => {
                    setDraft(song);
                    setEditing("new");
                  }}
                />
              </li>
            )}
            {library.length === 0 && !query.trim() && (
              <li className="px-4 py-10 text-center">
                <p className="text-sm text-muted">No songs yet. Search above, or add your own.</p>
                <div className="mt-4 flex justify-center gap-2">
                  <Button size="sm" variant="secondary" onClick={addSong}>
                    <Plus size={13} /> Add song
                  </Button>
                </div>
              </li>
            )}
          </ol>
        </aside>
      )}
      </SideColumn>
    </div>
  );
}

const LibraryRow = memo(function LibraryRow({
  song,
  active,
  inSetlist,
  onAdd,
  onOpen,
  onEdit,
  onRemove,
  onReset,
}: {
  song: LibrarySong;
  active: boolean;
  inSetlist: boolean;
  /** Present while a setlist is chosen. */
  onAdd?: (id: string) => void;
  onOpen: () => void;
  /** Present once the songs' words have loaded. */
  onEdit?: (id: string) => void;
  onRemove?: (id: string) => void;
  /** Back to the library's version (songs the church has edited). */
  onReset?: (id: string) => void;
}) {
  return (
    <li className={`group flex items-center rounded-md transition ${active ? "bg-surface-3" : "hover:bg-surface-2"}`}>
      <button type="button" onClick={onOpen} className="block min-w-0 flex-1 px-3 py-2 text-left">
        <span className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium">{song.title}</span>
          {song.edited && <span className="shrink-0 font-mono text-[10px] tracking-[0.06em] text-faint uppercase">Edited</span>}
        </span>
        <span className="block truncate text-[12px] text-muted">{song.firstLine || song.author || " "}</span>
      </button>
      {/* On hover (or keyboard focus): edit and delete. */}
      {onEdit && (
        <span className="flex shrink-0 items-center opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
          <IconButton label="Edit lyrics" onClick={() => onEdit(song.id)} className="h-8 w-8 hover:bg-ink/10!">
            <Pencil size={14} />
          </IconButton>
          {onReset && song.edited && (
            <IconButton label="Back to the library's version" onClick={() => onReset(song.id)} className="h-8 w-8 hover:bg-ink/10!">
              <Undo2 size={14} />
            </IconButton>
          )}
          {onRemove && (
            <IconButton label="Delete (a song from the ReedArk library only leaves your library)" onClick={() => onRemove(song.id)} className="h-8 w-8 hover:bg-ink/10! hover:text-negative">
              <Trash2 size={14} />
            </IconButton>
          )}
        </span>
      )}
      {onAdd &&
        (inSetlist ? (
          <span className="console-label mr-2 shrink-0 text-faint">In playlist</span>
        ) : (
          <IconButton label="Add to playlist" onClick={() => onAdd(song.id)} className="mr-1 h-8 w-8 opacity-60 group-hover:opacity-100">
            <Plus size={16} />
          </IconButton>
        ))}
    </li>
  );
});

/**
 * Above a song's slides: Arrange, and a note when the church has arranged it.
 * (Its lyrics are edited from each card's pencil, or the song list's.)
 */
function OrderBar({
  source,
  arranging,
  canArrange,
  onArrange,
}: {
  source: OrderSource;
  arranging: boolean;
  canArrange: boolean;
  onArrange: () => void;
}) {
  const note = source === "arranged" ? "As you arranged it" : "";
  // Nothing to say or do: no empty row above the slides.
  if (arranging || (!note && !canArrange)) return null;
  return (
    <div className="mx-3 mb-2 flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1.5">
      <span className="min-w-0 flex-1 truncate text-xs text-muted">{note}</span>
      {canArrange && (
        <button
          type="button"
          onClick={onArrange}
          title="Arrange the parts"
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-surface-2 px-3 console-action text-muted transition hover:bg-surface-3 hover:text-ink active:scale-[0.97]"
        >
          <ListOrdered size={13} /> Arrange
        </button>
      )}
    </div>
  );
}

const SlideGrid = memo(function SlideGrid({
  song,
  order,
  edited,
  active,
  onAir,
  sung,
  due,
  onPick,
  onEdit,
  onEditSong,
}: {
  song: FullSong;
  /** The position of the next card when the one up has been up its usual time (lib/songs/dwell.ts). */
  due?: number;
  /**
   * The slide being sung now, as heard (its index in the song): outlined in
   * soft green, for the operator to put up. With automatic following off
   * (2026-12-06), this is how the console points at the next slide.
   */
  sung?: number;
  /** The slides in the order they're sung (repeats included). */
  order: Order;
  /** Slides changed for this service: index → words. */
  edited?: Record<number, string>;
  /** The position in `order` that's selected. */
  active: number;
  onAir: boolean;
  onPick: (slide: number, pos: number) => void;
  /** New words for a slide, or null to put the original back. */
  onEdit: (i: number, text: string | null) => void;
  /** Open the whole song in the editor (the right-hand panel). */
  /** Absent during worship: the lyrics editor waits until End. */
  /** The song's lyrics in the editor on the right, at slide `index`. */
  onEditSong?: (index: number) => void;
}) {
  const list = useRef<HTMLOListElement>(null);
  const [editing, setEditing] = useState<{ i: number; pos: number; text: string } | null>(null);
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-slide="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, song.id]);

  const finish = () => {
    if (!editing) return;
    const text = editing.text.replace(/\n{3,}/g, "\n\n").trim();
    if (text) onEdit(editing.i, text);
    setEditing(null);
  };

  // Where the slide being sung is in the order: its first place from the one selected on (a chorus comes back).
  const sungAt = sung === undefined ? -1 : (() => {
    const ahead = order.findIndex((x, p) => x === sung && p >= active);
    return ahead >= 0 ? ahead : order.indexOf(sung);
  })();

  return (
    <ol ref={list} className="grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-2 overflow-y-auto px-3 pb-3">
      {order.map((i, pos) => {
        const s = song.slides[i];
        if (!s) return null;
        const changed = edited?.[i] !== undefined;
        // A part sung again (a chorus coming back).
        const again = order.indexOf(i) < pos;
        const tone =
          pos === active
            ? onAir
              ? "bg-negative/10 shadow-[inset_0_0_0_2px_var(--color-negative)]"
              : "bg-accent-fill/15 shadow-[inset_0_0_0_1px_var(--accent-fill)]"
            : pos === sungAt
              ? "bg-surface-2 hover:bg-surface-3 shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--accent-fill)_75%,transparent),0_0_18px_color-mix(in_oklab,var(--accent-fill)_18%,transparent)]"
              : pos === due
                ? "bg-surface-2 hover:bg-surface-3 shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--accent-fill)_45%,transparent)]"
                : "bg-surface-2 hover:bg-surface-3";
        if (editing?.i === i && editing.pos === pos) {
          return (
            <li key={pos} className="flex flex-col gap-2 rounded-lg bg-surface-2 p-2 shadow-[inset_0_0_0_1px_var(--accent-fill)]">
              <span className="px-1 text-[11px] font-bold text-faint">{i + 1} · editing for today</span>
              <textarea
                autoFocus
                value={editing.text}
                onChange={(e) => setEditing({ i, pos, text: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    setEditing(null);
                  } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    finish();
                  }
                }}
                rows={Math.max(2, editing.text.split("\n").length)}
                className="inset-field w-full resize-y rounded-md bg-bg px-2.5 py-2 text-sm leading-snug"
              />
              <span className="flex gap-1.5">
                <Button size="sm" onClick={finish}>
                  Done
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
              </span>
            </li>
          );
        }
        return (
          <li key={pos} className="group relative">
            <button
              type="button"
              data-slide={pos}
              onClick={() => onPick(i, pos)}
              // Double-click: change this slide's words for today only.
              onDoubleClick={() => setEditing({ i, pos, text: s.text })}
              title="Double-click to edit for today"
              className={`flex h-full w-full flex-col rounded-lg p-3 text-left transition ${tone}`}
            >
              <span className="mb-1 flex items-center gap-2 pr-14 text-[11px] font-bold text-faint">
                {pos + 1}
                {s.label && <span className={s.label === "Chorus" ? "text-accent" : ""}>{s.label}</span>}
                {again && <span>again</span>}
                {changed && <span className="text-warning">Edited</span>}
                {pos === sungAt && pos !== active && <span className="font-mono text-[10px] font-medium tracking-[0.08em] whitespace-nowrap text-accent uppercase" title="Press G to put it up">Being sung · G</span>}
                {pos === due && pos !== sungAt && pos !== active && (
                  <span className="font-mono text-[10px] font-medium tracking-[0.08em] whitespace-nowrap text-faint uppercase" title="The card up now has been up as long as it usually is">
                    Next · due
                  </span>
                )}
              </span>
              <span className="text-sm leading-snug whitespace-pre-line">{s.text}</span>
            </button>
            {/* Edit this slide's lines in the song's lyrics (always there); and today's change undone (the library keeps its words). */}
            <span className="absolute top-1.5 right-1.5 flex gap-0.5">
              {changed && (
                <IconButton label="Put the original words back" onClick={() => onEdit(i, null)} className="h-7 w-7 opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100 hover:bg-ink/10!">
                  <Undo2 size={14} />
                </IconButton>
              )}
              {onEditSong && (
                <IconButton label="Edit these lines, on the right" onClick={() => onEditSong(i)} className="h-7 w-7 text-faint hover:bg-ink/10! hover:text-ink">
                  <Pencil size={13} />
                </IconButton>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
});

/** The last words heard, under the song: redrawn on its own as they change. */
function HearingLine({ heard }: { heard: LiveValue<string> }) {
  const words = useLiveValue(heard);
  return words ? <p className="shrink-0 truncate border-t border-line px-4 py-2 text-xs text-faint">Hearing: {words}</p> : null;
}
