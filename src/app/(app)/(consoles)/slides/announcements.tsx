"use client";

import { Check, ChevronLeft, Copy, ImagePlus, Megaphone, Square, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { confirmDialog } from "@/components/confirm";
import { TickerBand } from "@/components/ticker-band";
import { Button, Chip, Notice } from "@/components/ui";
import { isOwnMedia } from "@/lib/display/theme";
import { cleanLook, DEFAULT_LOOK, MAX_PACE, MAX_TEXT, MIN_PACE, oneLine, paceName, shortTitle, type Ticker, type TickerLook } from "@/lib/live/ticker";
import { supabaseBrowser } from "@/lib/supabase/client";
import { ColourField, Field, Group, Segmented } from "./editor-fields";
import { RulerSlider } from "./editor-panels";
import { CardMenu } from "./card-menu";

/** An announcement's start, for a hover or a label: not all of it (it can run to 5,000 characters). */
const brief = (words: string) => (words.length > 140 ? `${words.slice(0, 140).trimEnd()}…` : words);

// Announcements (Slides → Announcements): long text that scrolls across a
// band on the screens, like a news ticker, over whatever else is up, at the
// top or bottom of the projector and, if chosen, along the livestream lower
// third. Like the presentations: the church's announcements as a grid,
// newest-edited first, each opening to change it (the words and preview on
// the left, its settings on the right). One goes up at a time (lib/live/ticker.ts,
// migration 0089). Changes save as they're typed, and reach the screens at
// once while it's up.

export interface Announcement {
  id: string;
  text: string;
  look: TickerLook;
  updated_at?: string;
}

/** Made with New announcement and not yet saved (it has no words yet). */
const isDraft = (a: Announcement) => a.id.startsWith("draft-");

/** A moment after typing stops, the change is saved (and sent to the screens if it's up). */
const SAVE_MS = 700;
const MIGRATION = "Announcements need migration 0089. Ask your admin to run it.";

export function Announcements({
  churchId,
  userId,
  onScreen,
  show,
  upload,
  discard,
  search,
  newSignal,
  timeAgo,
  greenUrl,
}: {
  churchId: string;
  userId: string;
  /** The announcement up on the screens now, if any. */
  onScreen: Ticker | null;
  /** Puts one up (null: takes it down); why it couldn't, or null. */
  show: (t: Ticker | null) => Promise<string | null>;
  /** A band picture into the church's storage, with its progress. */
  upload: (file: File, onProgress: (done: number) => void) => Promise<{ url: string; public_id: string } | { error: string }>;
  /** Pictures no longer used: deleted from storage unless something else shows them. */
  discard: (publicIds: string[]) => void;
  /** The search box above: the announcements whose words match. */
  search: string;
  /** Goes up by one each time New announcement (above) is pressed. */
  newSignal: number;
  timeAgo: (at: number) => string;
  /** The announcements-only output on chroma green, for vMix or OBS. */
  greenUrl?: string;
}) {
  const [list, setList] = useState<Announcement[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"show" | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const picture = useRef<HTMLInputElement>(null);

  // The church's announcements.
  useEffect(() => {
    let live = true;
    void supabaseBrowser()
      .from("announcements")
      .select("id, text, look, updated_at")
      .eq("church_id", churchId)
      .order("updated_at", { ascending: false })
      .then(({ data, error: e }) => {
        if (!live) return;
        if (e) {
          setError(e.message.includes("announcements") ? MIGRATION : e.message);
          setList([]);
          return;
        }
        const rows = (data ?? []).map((r) => ({ id: r.id as string, text: (r.text as string) ?? "", look: cleanLook(r.look, isOwnMedia), updated_at: r.updated_at as string }));
        // Ones never given words (New, then back, before drafts) aren't kept.
        const empty = rows.filter((a) => !oneLine(a.text));
        if (empty.length) void supabaseBrowser().from("announcements").delete().in("id", empty.map((a) => a.id));
        setList(rows.filter((a) => oneLine(a.text)));
      });
    return () => {
      live = false;
    };
  }, [churchId]);

  const current = list?.find((a) => a.id === open) ?? null;
  const isUp = !!current && onScreen?.id === current.id;

  // ---- Saving as it changes ----
  const pending = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const onScreenRef = useRef(onScreen);
  useEffect(() => {
    onScreenRef.current = onScreen;
  });
  // A new announcement is a draft, here only, until it has words: then it's
  // saved (once, however many edits arrive while that's happening) and takes
  // the id it's saved under. One left without words is never saved.
  const created = useRef(new Map<string, Promise<string | null>>());
  const savedId = useCallback(
    (a: Announcement): Promise<string | null> => {
      if (!isDraft(a)) return Promise.resolve(a.id);
      let made = created.current.get(a.id);
      if (!made) {
        made = (async () => {
          const { data, error: e } = await supabaseBrowser().from("announcements").insert({ church_id: churchId, text: a.text, look: a.look, created_by: userId }).select("id").single();
          if (e || !data) {
            created.current.delete(a.id);
            setError(e?.message.includes("announcements") ? MIGRATION : (e?.message ?? "Couldn't save the announcement."));
            return null;
          }
          const id = data.id as string;
          setList((l) => l?.map((x) => (x.id === a.id ? { ...x, id } : x)) ?? l);
          setOpen((o) => (o === a.id ? id : o));
          return id;
        })();
        created.current.set(a.id, made);
      }
      return made;
    },
    [churchId, userId],
  );
  const save = useCallback(
    (a: Announcement) => {
      const t = pending.current.get(a.id);
      if (t) clearTimeout(t);
      pending.current.set(
        a.id,
        setTimeout(() => {
          pending.current.delete(a.id);
          // A draft with no words yet stays a draft.
          if (isDraft(a) && !oneLine(a.text)) return;
          void savedId(a).then((id) => {
            if (!id) return;
            void supabaseBrowser()
              .from("announcements")
              .update({ text: a.text, look: a.look, updated_at: new Date().toISOString() })
              .eq("id", id)
              .then(({ error: e }) => e && setError(e.message));
            // Up on the screens: they show the change too.
            if (onScreenRef.current?.id === id && oneLine(a.text)) void show({ ...a.look, id, text: a.text, at: 0 });
          });
        }, SAVE_MS),
      );
    },
    [show, savedId],
  );
  const put = (next: Announcement) => {
    const edited = { ...next, updated_at: new Date().toISOString() };
    setList((l) => l?.map((a) => (a.id === edited.id ? edited : a)) ?? l);
    save(edited);
  };
  const change = (patch: Omit<Partial<Announcement>, "look"> & { look?: Partial<TickerLook> }) => {
    if (current) put({ ...current, ...patch, look: { ...current.look, ...patch.look } });
  };

  // New announcement (the button above): a draft, opened to write (saved once it has words).
  const seenSignal = useRef(newSignal);
  useEffect(() => {
    if (newSignal === seenSignal.current) return;
    seenSignal.current = newSignal;
    const draft: Announcement = { id: `draft-${Date.now()}`, text: "", look: DEFAULT_LOOK };
    setError("");
    setList((l) => [draft, ...(l ?? [])]);
    setOpen(draft.id);
  }, [newSignal]);

  /** Back to the grid. One left with no words isn't kept: a draft is dropped, a saved one deleted. */
  function close() {
    const a = current;
    setOpen(null);
    if (!a || oneLine(a.text)) return;
    const t = pending.current.get(a.id);
    if (t) clearTimeout(t);
    pending.current.delete(a.id);
    setList((l) => l?.filter((x) => x.id !== a.id) ?? l);
    if (a.look.public_id) discard([a.look.public_id]);
    if (isDraft(a)) return;
    if (onScreen?.id === a.id) void show(null);
    void supabaseBrowser().from("announcements").delete().eq("id", a.id);
  }

  async function remove(a: Announcement) {
    const words = oneLine(a.text);
    const ok = await confirmDialog({ title: "Delete this announcement?", body: words ? `"${words.slice(0, 80)}${words.length > 80 ? "…" : ""}"` : "It has no words yet.", confirmLabel: "Delete", danger: true });
    if (!ok) return;
    if (onScreen?.id === a.id) await show(null);
    const { error: e } = await supabaseBrowser().from("announcements").delete().eq("id", a.id);
    if (e) return setError(e.message);
    if (a.look.public_id) discard([a.look.public_id]);
    setList((l) => l?.filter((x) => x.id !== a.id) ?? l);
    setOpen((c) => (c === a.id ? null : c));
  }

  async function putUp(a: Announcement) {
    setError("");
    setBusy("show");
    // A draft is saved first, so the screens and this list know it by the same id.
    const id = await savedId(a);
    if (!id) return setBusy(null);
    const problem = await show({ ...a.look, id, text: a.text, at: 0 });
    setBusy(null);
    if (problem) setError(problem);
  }
  async function takeDown() {
    setBusy("show");
    const problem = await show(null);
    setBusy(null);
    if (problem) setError(problem);
  }

  async function setPicture(file: File | undefined) {
    if (!file || !current) return;
    setError("");
    setProgress(0);
    const got = await upload(file, setProgress);
    setProgress(null);
    if ("error" in got) return setError(got.error);
    const old = current.look.public_id;
    change({ look: { image: got.url, public_id: got.public_id } });
    if (old) setTimeout(() => discard([old]), SAVE_MS * 3);
  }
  function clearPicture() {
    if (!current) return;
    const old = current.look.public_id;
    const look = { ...current.look };
    delete look.image;
    delete look.public_id;
    put({ ...current, look });
    if (old) setTimeout(() => discard([old]), SAVE_MS * 3);
  }

  if (list === null) return <div className="grid flex-1 place-items-center text-sm text-muted">Loading announcements…</div>;

  // ---- One open: its words and preview, its settings on the right ----
  if (current) {
    const words = oneLine(current.text);
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={close} className="inline-flex h-9 items-center gap-1 rounded-full pr-3.5 pl-2 text-sm font-bold text-muted transition hover:bg-surface-2 hover:text-ink">
            <ChevronLeft size={18} /> Back
          </button>
          <span className="min-w-0 flex-1 truncate text-sm font-semibold" title={words ? brief(words) : undefined}>
            {words ? shortTitle(words) : "New announcement"}
          </span>
          {isUp && <Chip tone="live">On screen</Chip>}
          {isUp ? (
            <Button size="sm" variant="danger" className="h-9!" loading={busy === "show"} onClick={() => void takeDown()}>
              <Square size={11} className="fill-current" /> Take down
            </Button>
          ) : (
            <Button size="sm" className="h-9!" loading={busy === "show"} disabled={!words} onClick={() => void putUp(current)} title={words ? "Scroll it across the screens, over whatever is showing" : "Write the announcement first"}>
              <Megaphone size={14} /> {onScreen ? "Show this one instead" : "Show on screens"}
            </Button>
          )}
          <CardMenu items={[{ label: "Delete", icon: <Trash2 size={15} />, onClick: () => void remove(current), danger: true }]} />
        </div>
        {error && <Notice tone="error">{error}</Notice>}

        <div className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
          {/* The words, and how they'll look crossing a screen */}
          <div className="flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto">
            <div className="relative aspect-video w-full overflow-hidden rounded-[8px] bg-[#1d2733] shadow-card ring-1 ring-line">
              <div className="absolute inset-0 grid place-items-center text-sm font-semibold text-white/30">Whatever else is on the screen</div>
              {words && <TickerBand text={current.text} look={current.look} />}
              {progress !== null && (
                <div className="absolute inset-0 z-30 grid place-items-center bg-black/45">
                  <span className="rounded-full bg-bg px-4 py-2 text-sm font-bold">Uploading picture… {Math.round(progress * 100)}%</span>
                </div>
              )}
            </div>
            <textarea
              value={current.text}
              onChange={(e) => change({ text: e.target.value.slice(0, MAX_TEXT) })}
              rows={3}
              autoFocus={!current.text}
              placeholder="Youth camp sign-ups close this Sunday. Midweek service is Wednesday at 6pm. Give online at…"
              aria-label="The announcement"
              className="block w-full resize-y rounded-lg bg-surface-2 px-4 py-3 text-base outline-none placeholder:text-faint focus-visible:ring-2 focus-visible:ring-ink/70 focus-visible:ring-inset"
            />
          </div>

          {/* Its settings */}
          <aside className="shrink-0 overflow-y-auto lg:w-64">
            <div className="divide-y divide-line">
              <Group title="Where">
                <Field label="On the projector">
                  <Segmented value={current.look.position} options={[["top", "Top"], ["bottom", "Bottom"]]} onChange={(position) => change({ look: { position } })} />
                </Field>
                <Field label="Livestream lower third" className="mt-2">
                  <Segmented value={current.look.lower ? "yes" : "no"} options={[["yes", "Show instead"], ["no", "Projector only"]]} onChange={(v) => change({ look: { lower: v === "yes" } })} />
                </Field>
                {greenUrl && <GreenLink url={greenUrl} />}
              </Group>
              <Group title="Movement">
                {/* 1 to 10, the preview above moving at the pace as it's set. */}
                <Field label="Speed" aside={paceName(current.look.pace)}>
                  <RulerSlider value={current.look.pace} min={MIN_PACE} max={MAX_PACE} step={1} suffix=" / 10" onChange={(pace) => change({ look: { pace } })} />
                  <div className="mt-1 flex justify-between text-[10px] text-faint">
                    <span>Slower</span>
                    <span>Faster</span>
                  </div>
                </Field>
                <Field label="Size" className="mt-2">
                  <Segmented value={current.look.size} options={[["small", "Small"], ["medium", "Medium"], ["large", "Large"]]} onChange={(size) => change({ look: { size } })} />
                </Field>
              </Group>
              <Group title="Look">
                <Field label="Words">
                  <ColourField value={current.look.color} onChange={(color) => change({ look: { color } })} />
                </Field>
                <Field label="Band" className="mt-2">
                  <ColourField value={current.look.background} onChange={(background) => change({ look: { background } })} />
                </Field>
                <Field label="Band picture" className="mt-2">
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => picture.current?.click()} disabled={progress !== null} className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md bg-surface-2 px-3 text-xs font-semibold hover:bg-surface-3 disabled:opacity-50">
                      <ImagePlus size={13} /> {current.look.image ? "Change picture" : "Add picture"}
                    </button>
                    {current.look.image && (
                      <button type="button" onClick={clearPicture} className="console-action h-8 rounded-md px-3 text-muted hover:bg-surface-2">
                        Remove
                      </button>
                    )}
                  </div>
                </Field>
              </Group>
              <p className="pt-3.5 text-[11px] leading-relaxed text-muted">It scrolls across the screens over whatever is showing, and stays up while slides, verses and lyrics come and go. On the livestream it takes the lower third’s place while it’s up. It saves as you type.</p>
            </div>
            <input
              ref={picture}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={(e) => {
                void setPicture(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </aside>
        </div>
      </div>
    );
  }

  // ---- All of them, newest-edited first ----
  const q = search.trim().toLowerCase();
  const shown = list
    .filter((a) => !q || a.text.toLowerCase().includes(q))
    .sort((x, y) => (Date.parse(y.updated_at ?? "") || 0) - (Date.parse(x.updated_at ?? "") || 0));
  return (
    <div className="min-h-0 flex-1">
      {error && (
        <div className="mb-3">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      {shown.length ? (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
          {shown.map((a) => {
            const words = oneLine(a.text);
            const up = onScreen?.id === a.id;
            return (
              <li key={a.id} className={`overflow-hidden rounded-xl bg-bg ring-1 transition hover:shadow-card ${up ? "ring-accent" : "ring-line hover:ring-ink/20"}`}>
                {/* The band crosses only while the card is hovered: a grid of them doesn't keep the console busy. */}
                <button type="button" onClick={() => setOpen(a.id)} className="ticker-card relative block aspect-video w-full overflow-hidden bg-[#1d2733]" aria-label={`Open ${words ? brief(words) : "announcement"}`}>
                  {words ? <TickerBand text={a.text} look={a.look} /> : <span className="absolute inset-0 grid place-items-center text-xs font-semibold text-white/50">No words yet</span>}
                  {up && (
                    <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-accent-fill px-2 py-0.5 text-[11px] font-bold text-on-accent">
                      <Megaphone size={11} /> On screen
                    </span>
                  )}
                </button>
                <div className="flex items-center gap-1 py-2 pr-1.5 pl-3.5">
                  <button type="button" onClick={() => setOpen(a.id)} className="min-w-0 flex-1 text-left">
                    <span className={`block truncate text-sm font-bold ${words ? "" : "text-faint"}`}>{words ? shortTitle(words) : "New announcement"}</span>
                    <span className="block truncate text-xs text-muted">
                      {a.look.position === "top" ? "Top" : "Bottom"} of the screen{a.look.lower ? " · and the livestream" : ""}
                      {a.updated_at ? ` · Edited ${timeAgo(Date.parse(a.updated_at))}` : ""}
                    </span>
                  </button>
                  <CardMenu
                    items={[
                      ...(up
                        ? [{ label: "Take down", icon: <Square size={14} />, onClick: () => void takeDown() }]
                        : words
                          ? [{ label: "Show on screens", icon: <Megaphone size={15} />, onClick: () => void putUp(a) }]
                          : []),
                      { label: "Delete", icon: <Trash2 size={15} />, onClick: () => void remove(a), danger: true },
                    ]}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      ) : q ? (
        <p className="py-10 text-center text-sm text-muted">No announcement matches “{search.trim()}”.</p>
      ) : (
        <div className="flex flex-col items-center py-14 text-center">
          <Megaphone size={40} className="mb-4 text-ink" />
          <p className="font-bold">No announcements yet</p>
          <p className="mt-1 max-w-sm text-sm text-muted">An announcement scrolls across the top or bottom of the screens, over whatever is showing: a verse, the lyrics, a slide.</p>
        </div>
      )}
    </div>
  );
}

/** The green-screen output's address, to paste into vMix or OBS as a browser input. */
function GreenLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Field label="Green screen for vMix or OBS" className="mt-2">
      <button
        type="button"
        title={url}
        onClick={() =>
          void navigator.clipboard?.writeText(url).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          })
        }
        className="flex h-9 w-full items-center gap-2 rounded-lg bg-surface-2 px-3 text-left text-xs ring-1 ring-line ring-inset transition hover:bg-surface-3"
      >
        <span className="h-3.5 w-3.5 shrink-0 rounded-[3px] bg-[#00ff00] ring-1 ring-black/10" aria-hidden />
        <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted">{url.replace(/^https?:\/\//, "")}</span>
        {copied ? <Check size={14} className="shrink-0 text-accent" /> : <Copy size={14} className="shrink-0 text-muted" />}
      </button>
      <p className="mt-1 text-[10px] leading-snug text-faint">Only the announcement, on green, set to 1920 × 1080. Key out the green.</p>
    </Field>
  );
}
