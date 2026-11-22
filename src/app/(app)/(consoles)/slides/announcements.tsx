"use client";

import { ImagePlus, Megaphone, Plus, Square, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { confirmDialog } from "@/components/confirm";
import { TickerBand } from "@/components/ticker-band";
import { Button, Chip, Notice } from "@/components/ui";
import { isOwnMedia } from "@/lib/display/theme";
import { cleanLook, DEFAULT_LOOK, MAX_TEXT, oneLine, type Ticker, type TickerLook } from "@/lib/live/ticker";
import { supabaseBrowser } from "@/lib/supabase/client";

// Announcements (Slides → Announcements): long text that scrolls across a
// band on the screens, like a news ticker, over whatever else is up, at the
// top or bottom of the projector and, if chosen, along the livestream lower
// third. The church keeps its announcements here and puts one up at a time
// (lib/live/ticker.ts, migration 0089). Changes save as they're typed, and
// reach the screens at once while it's up.

export interface Announcement {
  id: string;
  text: string;
  look: TickerLook;
  updated_at?: string;
}

/** A moment after typing stops, the change is saved (and sent to the screens if it's up). */
const SAVE_MS = 700;

export function Announcements({
  churchId,
  userId,
  onScreen,
  show,
  upload,
  discard,
}: {
  churchId: string;
  userId: string;
  /** The announcement up on the screens now, if any. */
  onScreen: Ticker | null;
  /** Puts one up (null: takes it down); why it couldn't, or null. */
  show: (t: Ticker | null) => Promise<string | null>;
  /** A background picture into the church's storage, with its progress. */
  upload: (file: File, onProgress: (done: number) => void) => Promise<{ url: string; public_id: string } | { error: string }>;
  /** Pictures no longer used: deleted from storage unless something else shows them. */
  discard: (publicIds: string[]) => void;
}) {
  const [list, setList] = useState<Announcement[] | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"show" | "new" | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const picture = useRef<HTMLInputElement>(null);

  // The church's announcements, newest first.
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
          setError(e.message.includes("announcements") ? "Announcements need migration 0089. Ask your admin to run it." : e.message);
          setList([]);
          return;
        }
        const rows = (data ?? []).map((r) => ({ id: r.id as string, text: (r.text as string) ?? "", look: cleanLook(r.look, isOwnMedia), updated_at: r.updated_at as string }));
        setList(rows);
        setChosen((c) => c ?? rows[0]?.id ?? null);
      });
    return () => {
      live = false;
    };
  }, [churchId]);

  const current = list?.find((a) => a.id === chosen) ?? null;
  const isUp = !!current && onScreen?.id === current.id;

  // ---- Saving as it changes ----
  const pending = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const onScreenRef = useRef(onScreen);
  useEffect(() => {
    onScreenRef.current = onScreen;
  });
  const save = useCallback(
    (a: Announcement) => {
      const t = pending.current.get(a.id);
      if (t) clearTimeout(t);
      pending.current.set(
        a.id,
        setTimeout(() => {
          pending.current.delete(a.id);
          void supabaseBrowser()
            .from("announcements")
            .update({ text: a.text, look: a.look, updated_at: new Date().toISOString() })
            .eq("id", a.id)
            .then(({ error: e }) => e && setError(e.message));
          // Up on the screens: they show the change too.
          if (onScreenRef.current?.id === a.id && oneLine(a.text)) void show({ ...a.look, id: a.id, text: a.text, at: 0 });
        }, SAVE_MS),
      );
    },
    [show],
  );
  const change = (patch: Omit<Partial<Announcement>, "look"> & { look?: Partial<TickerLook> }) => {
    if (!current) return;
    const next = { ...current, ...patch, look: { ...current.look, ...patch.look } };
    setList((l) => l?.map((a) => (a.id === next.id ? next : a)) ?? l);
    save(next);
  };

  async function add() {
    setError("");
    setBusy("new");
    const { data, error: e } = await supabaseBrowser().from("announcements").insert({ church_id: churchId, text: "", look: DEFAULT_LOOK, created_by: userId }).select("id, text, look, updated_at").single();
    setBusy(null);
    if (e || !data) return setError(e?.message.includes("announcements") ? "Announcements need migration 0089. Ask your admin to run it." : (e?.message ?? "Couldn't make the announcement."));
    const made: Announcement = { id: data.id as string, text: "", look: cleanLook(data.look, isOwnMedia), updated_at: data.updated_at as string };
    setList((l) => [made, ...(l ?? [])]);
    setChosen(made.id);
  }

  async function remove(a: Announcement) {
    const ok = await confirmDialog({ title: "Delete this announcement?", body: oneLine(a.text) ? `"${oneLine(a.text).slice(0, 80)}${oneLine(a.text).length > 80 ? "…" : ""}"` : "It has no words yet.", confirmLabel: "Delete", danger: true });
    if (!ok) return;
    if (onScreen?.id === a.id) await show(null);
    const { error: e } = await supabaseBrowser().from("announcements").delete().eq("id", a.id);
    if (e) return setError(e.message);
    if (a.look.public_id) discard([a.look.public_id]);
    setList((l) => l?.filter((x) => x.id !== a.id) ?? l);
    setChosen((c) => (c === a.id ? null : c));
  }

  async function putUp(a: Announcement) {
    setError("");
    setBusy("show");
    const problem = await show({ ...a.look, id: a.id, text: a.text, at: 0 });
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
    const next = { ...current, look };
    setList((l) => l?.map((a) => (a.id === next.id ? next : a)) ?? l);
    save(next);
    if (old) setTimeout(() => discard([old]), SAVE_MS * 3);
  }

  if (list === null) return <div className="grid flex-1 place-items-center text-sm text-muted">Loading announcements…</div>;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
      {/* The church's announcements */}
      <aside className="flex shrink-0 flex-col gap-2 lg:w-72">
        <Button size="sm" onClick={() => void add()} loading={busy === "new"}>
          <Plus size={14} /> New announcement
        </Button>
        <ol className="min-h-0 flex-1 space-y-1 overflow-y-auto">
          {list.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => setChosen(a.id)}
                className={`flex w-full items-start gap-2.5 rounded-lg p-2.5 text-left transition ${a.id === chosen ? "bg-surface-3" : "hover:bg-surface-2"}`}
              >
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full" style={{ background: a.look.background, color: a.look.color }}>
                  <Megaphone size={13} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`line-clamp-2 text-sm ${oneLine(a.text) ? "font-semibold" : "text-faint italic"}`}>{oneLine(a.text) || "No words yet"}</span>
                  {onScreen?.id === a.id && (
                    <span className="mt-1 inline-flex">
                      <Chip tone="live">On screen</Chip>
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
          {!list.length && <li className="px-2 py-6 text-center text-sm text-muted">No announcements yet. Make one, and it scrolls across the screens over whatever is showing.</li>}
        </ol>
      </aside>

      {/* The one chosen: its words, how it looks, and putting it up */}
      <section className="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto">
        {error && <Notice tone="error">{error}</Notice>}
        {current ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {isUp ? (
                <Button size="sm" variant="danger" loading={busy === "show"} onClick={() => void takeDown()}>
                  <Square size={11} className="fill-current" /> Take down
                </Button>
              ) : (
                <Button size="sm" loading={busy === "show"} disabled={!oneLine(current.text)} onClick={() => void putUp(current)} title={oneLine(current.text) ? "Scroll it across the screens, over whatever is showing" : "Write the announcement first"}>
                  <Megaphone size={14} /> {onScreen ? "Show this one instead" : "Show on screens"}
                </Button>
              )}
              {isUp && <Chip tone="live">On screen: changes show as they save</Chip>}
              <button type="button" onClick={() => void remove(current)} className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold text-muted hover:bg-surface-2 hover:text-negative">
                <Trash2 size={14} /> Delete
              </button>
            </div>

            <textarea
              value={current.text}
              onChange={(e) => change({ text: e.target.value.slice(0, MAX_TEXT) })}
              rows={4}
              placeholder="Youth camp sign-ups close this Sunday. Midweek service is Wednesday at 6pm. Give online at…"
              aria-label="The announcement"
              className="block w-full resize-y rounded-xl bg-surface-2 px-4 py-3 text-base outline-none placeholder:text-faint focus-visible:ring-2 focus-visible:ring-ink/70"
            />

            {/* How it looks: a screen with the band crossing it */}
            <div className="relative aspect-video w-full max-w-3xl overflow-hidden rounded-lg bg-[#1d2733] ring-1 ring-line">
              <div className="absolute inset-0 grid place-items-center text-sm font-semibold text-white/30">Whatever else is on the screen</div>
              {oneLine(current.text) && <TickerBand text={current.text} look={current.look} />}
              {progress !== null && (
                <div className="absolute inset-0 z-30 grid place-items-center bg-black/45">
                  <span className="rounded-full bg-bg px-4 py-2 text-sm font-bold">Uploading picture… {Math.round(progress * 100)}%</span>
                </div>
              )}
            </div>

            <div className="grid max-w-3xl gap-x-8 gap-y-3 sm:grid-cols-2">
              <Setting label="On the projector">
                <Choice value={current.look.position} options={[["top", "Top"], ["bottom", "Bottom"]]} onChange={(position) => change({ look: { position } })} />
              </Setting>
              <Setting label="Livestream lower third">
                <Choice value={current.look.lower ? "yes" : "no"} options={[["yes", "Show it there too"], ["no", "Projector only"]]} onChange={(v) => change({ look: { lower: v === "yes" } })} />
              </Setting>
              <Setting label="Speed">
                <Choice value={current.look.speed} options={[["slow", "Slow"], ["medium", "Medium"], ["fast", "Fast"]]} onChange={(speed) => change({ look: { speed } })} />
              </Setting>
              <Setting label="Size">
                <Choice value={current.look.size} options={[["small", "Small"], ["medium", "Medium"], ["large", "Large"]]} onChange={(size) => change({ look: { size } })} />
              </Setting>
              <Setting label="Words">
                <Colour value={current.look.color} onChange={(color) => change({ look: { color } })} />
              </Setting>
              <Setting label="Band">
                <span className="flex flex-wrap items-center gap-2">
                  <Colour value={current.look.background} onChange={(background) => change({ look: { background } })} />
                  <button type="button" onClick={() => picture.current?.click()} disabled={progress !== null} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-surface-2 px-3 text-xs font-bold hover:bg-surface-3 disabled:opacity-50">
                    <ImagePlus size={13} /> {current.look.image ? "Change picture" : "Picture"}
                  </button>
                  {current.look.image && (
                    <button type="button" onClick={clearPicture} className="h-8 rounded-full px-3 text-xs font-bold text-muted hover:bg-surface-2">
                      Remove picture
                    </button>
                  )}
                </span>
              </Setting>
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
          </>
        ) : (
          <div className="grid flex-1 place-items-center text-center text-sm text-muted">
            <div>
              <Megaphone size={36} className="mx-auto mb-3 text-ink" />
              <p className="max-w-sm">An announcement scrolls across the top or bottom of the screens, over whatever is showing: a verse, the lyrics, a slide.</p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function Setting({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-bold tracking-wide text-muted uppercase">{label}</p>
      {children}
    </div>
  );
}

function Choice<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-full bg-surface-2 p-0.5">
      {options.map(([v, label]) => (
        <button key={v} type="button" onClick={() => onChange(v)} className={`h-8 flex-1 rounded-full px-3 text-xs font-bold whitespace-nowrap ${value === v ? "bg-bg shadow-card" : "text-muted hover:text-ink"}`}>
          {label}
        </button>
      ))}
    </div>
  );
}

function Colour({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-full bg-surface-2 pr-3 pl-1">
      <span className="relative h-6 w-6 overflow-hidden rounded-full ring-1 ring-line" style={{ background: value }}>
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Colour" />
      </span>
      <span className="font-mono text-xs text-muted uppercase">{value}</span>
    </label>
  );
}
