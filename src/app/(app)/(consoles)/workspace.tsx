"use client";

import { usePathname } from "next/navigation";
import { Suspense, use, useEffect, useState, type ReactNode } from "react";
import { APP_NAME } from "@/lib/brand";
import { CONSOLE_PATHS, ConsoleActive, isConsolePath, type ConsolePath } from "./active";
import { DeskOnly, WIDE_SCREEN } from "./desk-only";
import { MemberCardProvider } from "./member-card";
import type { ConsoleBase, ScriptureData, SlidesData, SongsData } from "./data";
import { keepList, keptList } from "./kept-lists";
import { querySlides, querySongs } from "./lists";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Console } from "./scriptures/console";
import { ConsoleLoader } from "./console-loader";
import { OfflineDownloadNotice } from "./help-cards";
import { useLoaded } from "./load-steps";
import { pictureUrls, prepareOfflineKit } from "@/lib/offline-kit";
import { ConsoleSkeleton } from "./skeleton";
import { Slides } from "./slides/slides";
import { runningConsole } from "./scriptures/use-live-service";
import { Worship } from "./songs/worship";
import { ConsoleShortcuts } from "./shortcuts";
import { OffersFloating } from "./offer-card";
import { EndServiceSideButton } from "./scriptures/live-controls";

// Scriptures, Song Lyrics and Slides as one workspace. The console opened
// mounts first; once it's ready the others mount behind it, hidden, and all
// stay mounted: switching is instant and nothing is lost (the open chapter,
// the song and slide, the search, Live). The header switches tabs without asking
// the server (history.pushState; Next keeps usePathname in step).

const TITLES: Record<ConsolePath, string> = { "/scriptures": "Scriptures", "/songs": "Song Lyrics", "/slides": "Slides" };

export function Workspace({
  base,
  scripture,
  songs,
  slides,
}: {
  base: ConsoleBase;
  scripture: Promise<ScriptureData>;
  songs: Promise<SongsData>;
  slides: Promise<SlidesData>;
}) {
  const path = usePathname();
  const active = isConsolePath(path) ? path : null;
  const [opened, setOpened] = useState<ConsolePath[]>(active ? [active] : []);
  if (active && !opened.includes(active)) setOpened([...opened, active]);
  // A phone: no console at all (see desk-only.tsx), so nothing listens or
  // loads there. Decided once the page is on screen (the server can't know
  // the width, and the first client render must match it), and never
  // reversed: a console already open keeps running if the window is
  // squeezed for a moment. A window made wider gets the console.
  const [deskOnly, setDeskOnly] = useState<boolean | null>(null);
  useEffect(() => {
    const mq = window.matchMedia(WIDE_SCREEN);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- decided once in the browser (the server can't know the width), then only towards the console
    setDeskOnly(!mq.matches);
    // Only ever towards the console: a window made wider.
    const onChange = () => {
      if (mq.matches) setDeskOnly(false);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Reloaded while another console had the service running: that one opens
  // too, behind this one, and picks it back up.
  const churchId = base.churchId;
  const display = base.display;
  useEffect(() => {
    if (deskOnly !== false) return;
    const running = runningConsole(churchId);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- what was running is known only in the browser
    if (running) setOpened((o) => (o.includes(running) ? o : [...o, running]));
  }, [deskOnly, churchId]);

  // Everything loads while the loading screen is up (console-loader.tsx):
  // every console at once, out of sight, and what a service needs with the
  // internet gone (lib/offline-kit.ts). Switching tabs is then instant, with
  // no loader, the first time too.
  useEffect(() => {
    if (deskOnly !== false) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the other consoles, once the width says this is a desk
    setOpened((o) => [...o, ...CONSOLE_PATHS.filter((p) => !o.includes(p))]);
    // The pictures the slides, songs and themes use, saved for a quick reload and for the screens offline.
    const pictures = Promise.all([slides, songs].map((p) => p.catch(() => null))).then((lists) => pictureUrls([lists, display]));
    void scripture.then(
      (d) => prepareOfflineKit(d, pictures),
      () => prepareOfflineKit({ translationId: "", translations: [], starred: [] }, pictures),
    );
  }, [deskOnly, scripture, slides, songs, display]);

  // A tab switch doesn't load a page, so the title follows here.
  useEffect(() => {
    if (active) document.title = `${TITLES[active]} · ${APP_NAME}`;
  }, [active]);

  const panel = (p: ConsolePath, el: ReactNode) =>
    opened.includes(p) && (
      <ConsoleActive.Provider key={p} value={active === p}>
        {/* Shown, it fades in (console-in, globals.css): quickly, and only its opacity, so nothing in it moves. */}
        <div className={active === p ? "console-in contents" : "hidden"}>
          <Suspense fallback={<ConsoleSkeleton />}>{el}</Suspense>
        </div>
      </ConsoleActive.Provider>
    );

  // Until the width is known: the skeleton, already under the loader, so nothing of the console shows before it's ready.
  if (deskOnly === null)
    return (
      <>
        <ConsoleSkeleton />
        {active && <ConsoleLoader />}
      </>
    );
  if (deskOnly) return <DeskOnly />;

  return (
    <MemberCardProvider link={base.memberLink} churchId={base.churchId} userId={base.userId} screenToken={base.screenToken} theme={base.display.scripture}>
      {/* The keys list (? or the keyboard button in the header), for every console. */}
      <ConsoleShortcuts />
      <EndServiceSideButton />
      {/* "console": the consoles' own look (globals.css). */}
      <div className="console contents">
        {panel("/scriptures", <ScripturePanel base={base} data={scripture} />)}
        {panel("/songs", <SongsPanel base={base} data={songs} />)}
        {panel("/slides", <SlidesPanel base={base} data={slides} />)}
        <OffersFloating />
      </div>
      {/* While the open console gets what it needs: the loader, if it takes a moment. */}
      {active && <ConsoleLoader />}
      {/* The offline models couldn't download (they keep trying): once, for the whole page. */}
      <OfflineDownloadNotice />
    </MemberCardProvider>
  );
}

function ScripturePanel({ base, data }: { base: ConsoleBase; data: Promise<ScriptureData> }) {
  const d = use(data);
  useLoaded("/scriptures", "data", true);
  return <Console {...base} translationId={d.translationId} translations={d.translations} starred={d.starred} />;
}

function SongsPanel({ base, data }: { base: ConsoleBase; data: Promise<SongsData> }) {
  const d = useList("songs", base.churchId, use(data), querySongs);
  useLoaded("/songs", "list", !!d);
  if (!d) return <ConsoleSkeleton />;
  return <Worship {...base} library={d.library} setlists={d.setlists} />;
}

function SlidesPanel({ base, data }: { base: ConsoleBase; data: Promise<SlidesData> }) {
  const d = useList("slides", base.churchId, use(data), querySlides);
  useLoaded("/slides", "slides", !!d);
  if (!d) return <ConsoleSkeleton />;
  return <Slides churchId={base.churchId} churchName={base.churchName} userId={base.userId} screenToken={base.screenToken} display={base.display} plan={d.plan} initial={d.initial} decks={d.decks} />;
}

/**
 * The list a console opens with, never an error: what the server sent
 * (and a copy kept on this computer), or, when the server couldn't, the
 * copy kept here while the browser fetches it again, quietly, every 15
 * seconds until it has it. With neither, the console's loading layout
 * shows meanwhile.
 */
function useList<T>(kind: "songs" | "slides", churchId: string, fromServer: T | { error: string }, query: (supabase: ReturnType<typeof supabaseBrowser>, churchId: string) => Promise<T>): T | null {
  const ok = "error" in (fromServer as object) ? null : (fromServer as T);
  const [recovered, setRecovered] = useState<T | null>(null);
  useEffect(() => {
    if (ok) {
      keepList(kind, churchId, ok);
      return;
    }
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void keptList<T>(kind, churchId).then((kept) => live && kept && setRecovered((cur) => cur ?? kept));
    const attempt = () => {
      query(supabaseBrowser(), churchId).then(
        (fresh) => {
          if (!live) return;
          keepList(kind, churchId, fresh);
          setRecovered(fresh);
        },
        () => {
          if (live) timer = setTimeout(attempt, 15_000);
        },
      );
    };
    attempt();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [ok, kind, churchId, query]);
  return ok ?? recovered;
}
