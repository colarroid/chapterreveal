"use client";

import { ALargeSmall, AlignCenterHorizontal, AlignEndHorizontal, AlignStartHorizontal, ArrowDown, ArrowDownLeft, ArrowDownRight, ArrowLeft, ArrowRight, ArrowUp, ArrowUpLeft, ArrowUpRight, BookOpen, Check, ImagePlus, LoaderCircle, Minus, Music, Play, Plus, Presentation, RotateCcw, TextAlignCenter, TextAlignEnd, TextAlignStart, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { confirmDialog } from "@/components/confirm";
import { Dropdown } from "@/components/dropdown";
import { SlideView } from "@/components/slide-view";
import { IconButton, Notice } from "@/components/ui";
import { backgroundCss, CHROMA_GREEN, DEFAULT_LOWER, DEFAULT_REFERENCE, EMBER_BACKGROUND, FONTS, REFERENCE_PLACES, LOOKS, NEON_FONT, PRESETS, SONG_THEMES, TRANSITIONS, type Background, type DisplaySettings, type DisplayTheme, type FontKey, type LowerThird, type ReferencePlace, type ReferenceStyle } from "@/lib/display/theme";
import { churchPlan, deleteBackground, deleteGradient, listBackgrounds, listGradients, LOWER_THIRD_PICTURE, saveGradient, uploadBackground, uploadLowerThirdPicture, VIDEO_MAX, VIDEO_SECONDS, type GradientPreset, type UploadedBackground } from "@/lib/display/backgrounds";
import { limitText, PLAN_LIMITS, planName, type Plan } from "@/lib/plans";
import { publishToConsoles } from "@/lib/live/screen";
import type { Slide } from "@/lib/scripture/bible";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Cancelled, showingTasks, startTask } from "@/lib/background-tasks";
import { useLeaveWarning } from "@/lib/use-leave-warning";

type Kind = keyof DisplaySettings;

type Section = "theme" | "background" | "text" | "transition" | "livestream";
const SECTIONS: { key: Section; label: string }[] = [
  { key: "theme", label: "Theme" },
  { key: "background", label: "Background" },
  { key: "text", label: "Text" },
  { key: "transition", label: "Transition" },
  { key: "livestream", label: "Livestream" },
];

const SAMPLE: Record<Kind, Slide> = {
  scripture: {
    label: "Psalm 23:1-2",
    translation: "KJV",
    lines: [
      { verse: 1, text: "The LORD is my shepherd; I shall not want." },
      { verse: 2, text: "He maketh me to lie down in green pastures: he leadeth me beside the still waters." },
    ],
  },
  songs: {
    kind: "song",
    label: "Sample",
    translation: "",
    lines: [{ verse: 0, text: "Great is Thy faithfulness" }, { verse: 0, text: "Morning by morning new mercies I see" }],
  },
  slides: {
    kind: "text",
    label: "Sample",
    translation: "",
    heading: "Welcome",
    lines: [{ verse: 0, text: "We are glad you are here" }, { verse: 0, text: "Service starts at 9:00 am" }],
  },
};

// Scripture and Songs. Slides set their own look now (designed on the canvas, or
// imported as they are): the slides look stays saved for any older text or
// countdown slide still using it, but isn't edited here any more.
const KINDS = LOOKS.map((l) => l.key).filter((k) => k !== "slides");
const ICONS = { scripture: BookOpen, songs: Music, slides: Presentation } as const;
const nameOf = (k: Kind) => LOOKS.find((l) => l.key === k)!.label;

interface Upload {
  id: string;
  url: string;
  video: boolean;
  shared: boolean;
  name: string;
}

const toUpload = (b: UploadedBackground): Upload => ({ id: b.id, url: b.url, video: b.kind === "video", shared: b.shared, name: b.name });

/**
 * The full display editor: the Settings → Display page, and the modal the
 * consoles open from Design so the service keeps running.
 */
export function DisplayEditor({
  churchId,
  display,
  initialKind = "scripture",
  variant = "page",
  onClose,
  onSaved,
}: {
  churchId: string;
  display: DisplaySettings;
  initialKind?: Kind;
  variant?: "page" | "modal";
  onClose?: () => void;
  /** After a save, with what was saved (the console switches to it). */
  onSaved?: (display: DisplaySettings) => void;
}) {
  const router = useRouter();
  const [kind, setKind] = useState<Kind>(initialKind === "slides" ? "scripture" : initialKind);
  const [draft, setDraft] = useState(display);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const theme = draft[kind];
  const changed = JSON.stringify(draft) !== JSON.stringify(display);
  const [section, setSection] = useState<Section>("theme");
  // Bumped to play the songs transition again in the preview.
  const [replay, setReplay] = useState(0);
  /** Songs on the Neon theme: Text sets its font and size; it draws its own colours, capitals and glow. */
  // Ember is laid out as Neon is: the same font setting and controls.
  const neonOn = kind === "songs" && (theme.style === "neon" || theme.style === "ember");

  const reference = theme.reference ?? DEFAULT_REFERENCE;
  const setReference = (patch: Partial<ReferenceStyle>) => set({ reference: { ...reference, ...patch } });
  const set = (patch: Partial<DisplayTheme>) => {
    setDraft((d) => ({ ...d, [kind]: { ...d[kind], ...patch, preset: patch.preset ?? "custom" } }));
  };
  const setBackground = (background: Background) => set({ background });
  const setLower = (patch: Partial<LowerThird>) => set({ lower: { ...(theme.lower ?? DEFAULT_LOWER), ...patch } });
  const lower = theme.lower ?? DEFAULT_LOWER;

  // ---- Uploaded backgrounds ------------------------------------------------
  // Stored in Cloudinary; the list comes from the backgrounds table.
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  /** Several files picked at once: which one is going up, of how many. */
  const [batch, setBatch] = useState<{ at: number; of: number } | null>(null);
  // Ask before a refresh or close cuts off an upload.
  useLeaveWarning(progress !== null);
  // An upload carries on if the Design window closes: the pill at the bottom says how far, and how it ended (lib/background-tasks).
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    const unshow = showingTasks("design", true);
    return () => {
      open.current = false;
      unshow();
    };
  }, []);
  // Every font a theme or the Font picker can choose, loaded as the panel
  // opens. Otherwise each new font arrives after the click: the previews fit
  // their words twice (in the stand-in font, then again in the real one),
  // which made picking a theme slow to answer.
  useEffect(() => {
    const css = getComputedStyle(document.body);
    for (const f of FONTS) {
      const family = f.family.replace(/var\((--[\w-]+)\)/g, (_, v: string) => css.getPropertyValue(v).trim());
      for (const w of new Set([f.weight, f.sub ?? f.weight])) void document.fonts?.load(`${w} 40px ${family}`).catch(() => {});
    }
  }, []);
  // The plan decides how many backgrounds the church can keep.
  const [plan, setPlan] = useState<Plan>("free");
  useEffect(() => {
    void churchPlan(churchId).then(setPlan);
  }, [churchId]);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    void listBackgrounds().then((list) => setUploads(list.map(toUpload)));
  }, [churchId]);

  // Lower third pictures (Design → Livestream): wide, uploaded there, and kept out of the projector's backgrounds.
  const bandInput = useRef<HTMLInputElement>(null);
  const bandPictures = uploads.filter((u) => !u.video && u.name === LOWER_THIRD_PICTURE);
  async function uploadBand(file: File) {
    setError("");
    setProgress(0);
    const task = startTask("design", "Uploading a lower third picture", undefined, true);
    try {
      const item = toUpload(
        await uploadLowerThirdPicture(
          file,
          (f) => {
            setProgress(f);
            task.progress(f);
          },
          task.signal,
        ),
      );
      setUploads((u) => [item, ...u]);
      setLower({ band: { type: "image", url: item.url } });
      task.done(open.current ? "Lower third picture uploaded." : "Lower third picture uploaded. Choose it in Design, Livestream.");
    } catch (e) {
      // Stopped from the pill: nothing to say.
      if (e instanceof Cancelled) return;
      const message = e instanceof Error ? e.message : "Upload failed.";
      setError(message);
      task.failed(`Upload failed: ${message}`);
    } finally {
      setProgress(null);
    }
  }

  /**
   * Backgrounds picked in one go, uploaded one after another. As many as the
   * plan has room for; one that fails (too big, too long) doesn't stop the
   * rest. The first to go up becomes the background.
   */
  async function upload(files: File[]) {
    setError("");
    const room = Number.isFinite(limit) ? Math.max(0, limit - ownCount) : files.length;
    const take = files.slice(0, room);
    const problems: string[] = [];
    if (take.length < files.length)
      problems.push(`The ${planName(plan)} plan has room for ${room} more, so ${files.length - take.length === 1 ? "1 wasn't" : `${files.length - take.length} weren't`} uploaded.`);
    let first = true;
    let uploaded = 0;
    const task = take.length ? startTask("design", take.length > 1 ? `Uploading ${take.length} backgrounds` : "Uploading a background", undefined, true) : null;
    for (let i = 0; i < take.length; i++) {
      const file = take[i];
      setBatch(take.length > 1 ? { at: i + 1, of: take.length } : null);
      setProgress(0);
      task?.progress(i / take.length, take.length > 1 ? `Uploading background ${i + 1} of ${take.length}` : undefined);
      try {
        const item = toUpload(
          await uploadBackground(
            file,
            (f) => {
              setProgress(f);
              task?.progress((i + f) / take.length);
            },
            undefined,
            task?.signal,
          ),
        );
        setUploads((u) => [item, ...u]);
        if (first) setBackground({ type: item.video ? "video" : "image", url: item.url });
        first = false;
        uploaded++;
      } catch (e) {
        // Stopped from the pill: the ones already up stay; the rest don't go.
        if (e instanceof Cancelled) break;
        problems.push(`${file.name}: ${e instanceof Error ? e.message : "Upload failed."}`);
      }
    }
    setProgress(null);
    setBatch(null);
    if (problems.length) setError(problems.join(" "));
    if (task?.signal.aborted) return;
    if (task) {
      const what = uploaded === 1 ? "Background uploaded." : `${uploaded} backgrounds uploaded.`;
      if (!uploaded) task.failed(`Upload failed: ${problems[0] ?? "try again."}`);
      else task.done(open.current ? (problems.length ? `${what} ${problems.length} didn't.` : what) : `${what} Choose it in Design.`);
    }
  }

  async function removeUpload(u: Upload) {
    const inUse = KINDS.filter((k) => {
      const b = draft[k].background;
      return (b.type === "image" || b.type === "video") && b.url === u.url;
    });
    const ok = await confirmDialog({
      title: "Delete this background?",
      body: inUse.length ? `It's in use for ${inUse.join(" and ")}; ${inUse.length > 1 ? "those go" : "that goes"} back to black.` : "It's removed from your church's backgrounds.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteBackground(u.id);
    } catch (e) {
      return setError(e instanceof Error ? e.message : "Couldn't delete it.");
    }
    setUploads((all) => all.filter((x) => x.id !== u.id));
    for (const k of inUse) setDraft((d) => ({ ...d, [k]: { ...d[k], background: { type: "color", color: "#000000" } } }));
  }

  async function save() {
    const missing = KINDS.find((k) => {
      const b = draft[k].background;
      return (b.type === "image" || b.type === "video") && !b.url;
    });
    if (missing) {
      setKind(missing);
      return setError(`Pick or upload a ${draft[missing].background.type === "video" ? "video" : "picture"} for ${missing}, or choose a colour.`);
    }
    setSaving(true);
    setError("");
    // The newest settings, read now, so nothing else in them is overwritten.
    const supabase = supabaseBrowser();
    const { data: current } = await supabase.from("churches").select("settings").eq("id", churchId).single();
    const { error } = await supabase
      .from("churches")
      .update({ settings: { ...((current?.settings as Record<string, unknown>) ?? {}), display: draft } })
      .eq("id", churchId);
    setSaving(false);
    if (error) return setError(error.message);
    // Open consoles switch to the new look at once, here and on other computers.
    void publishToConsoles(supabase, churchId, { type: "display", display: draft });
    onSaved?.(draft);
    if (variant === "page") router.refresh();
  }

  const bgType = theme.background.type;
  // A lower third's wide pictures aren't projector backgrounds.
  const media = useMemo(() => uploads.filter((u) => u.video === (bgType === "video") && u.name !== LOWER_THIRD_PICTURE), [uploads, bgType]);
  const library = media.filter((u) => u.shared);
  const own = media.filter((u) => !u.shared);
  // The plan's allowance for this kind. Only the church's own uploads count; the shared library is free.
  const mediaKind = bgType === "video" ? "video" : "image";
  const limit = PLAN_LIMITS[plan][mediaKind];
  const ownCount = own.length;
  const full = ownCount >= limit;
  const thumb = (u: Upload) => {
    const active = (theme.background.type === "image" || theme.background.type === "video") && theme.background.url === u.url;
    return (
      <div key={u.id} className={`group relative overflow-hidden rounded-lg ${active ? "ring-2 ring-accent" : "ring-1 ring-line"}`}>
        <button
          type="button"
          title={u.name || undefined}
          onClick={() => setBackground({ type: u.video ? "video" : "image", url: u.url })}
          className="block aspect-video w-full bg-black"
        >
          {u.video ? (
            <video src={u.url} muted playsInline preload="metadata" className="h-full w-full object-cover" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- a thumbnail of an uploaded background
            <img src={u.url} alt="" className="h-full w-full object-cover" />
          )}
        </button>
        {!u.shared && (
          <button
            type="button"
            aria-label="Delete this background"
            onClick={() => void removeUpload(u)}
            className="absolute top-1 right-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100"
          >
            <X size={13} />
          </button>
        )}
      </div>
    );
  };

  // The sections of the editor, one at a time so the page stays short.
  // Transition is for songs only.
  const sections = SECTIONS.filter((x) => x.key !== "transition" || kind === "songs" || kind === "scripture");
  // Scripture's transition is its own field (lib/display/theme.ts), none until chosen.
  const transitionOf = kind === "scripture" ? (theme.verseTransition ?? "none") : theme.transition;
  const shown = sections.some((x) => x.key === section) ? section : "theme";
  // The livestream section previews the lower third large; everything else the projector.
  const bigLower = shown === "livestream";

  return (
    <Shell variant={variant}>
      {variant === "page" && (
        <Link href="/settings" className="touch-hit inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
          <ArrowLeft size={15} /> Settings
        </Link>
      )}
      {/* Title, Scripture / Songs and Save: in the modal they stay in view while the controls scroll. */}
      <div className={`flex flex-wrap items-center gap-x-4 gap-y-3 ${variant === "page" ? "mt-2" : "sticky top-0 z-10 -mx-5 -mt-5 border-b border-line bg-bg px-5 py-4 sm:-mx-6 sm:-mt-6 sm:px-6"}`}>
        <div className="w-full min-w-0 sm:w-auto sm:flex-1">
          <h1 className="text-lg font-medium tracking-[-0.02em]">Display</h1>
          <p className="mt-0.5 text-sm text-muted">Customise how your projection looks.</p>
        </div>
        {/* Which look is being edited: a solid switch, unlike the section tabs below. */}
        <div role="radiogroup" aria-label="Look to edit" className="inline-flex rounded-md bg-surface-2 p-0.5">
          {KINDS.map((k) => {
            const Icon = ICONS[k];
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                onClick={() => setKind(k)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-[5px] px-3 text-[13px] font-medium transition ${kind === k ? "bg-surface-3 text-ink shadow-sm" : "text-muted hover:text-ink"}`}
              >
                <Icon size={15} />
                {nameOf(k)}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-2">
          {/* Undo only while there's something to undo. */}
          {changed && (
            <button type="button" disabled={saving} onClick={() => setDraft(display)} className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium text-muted transition hover:bg-surface-2 hover:text-ink disabled:opacity-50">
              <RotateCcw size={14} /> Undo changes
            </button>
          )}
          {/* Green while there are changes to save; "Saved" when there are none. */}
          <button
            type="button"
            disabled={!changed || saving}
            onClick={() => void save()}
            className={`inline-flex h-9 min-w-[5.5rem] items-center justify-center gap-1.5 rounded-md px-4 text-[13px] font-semibold transition ${changed ? "bg-accent-fill text-on-accent hover:brightness-105" : "bg-surface-2 text-muted"}`}
          >
            {saving ? <LoaderCircle size={14} className="animate-spin" /> : !changed ? <Check size={14} /> : null}
            {saving ? "Saving" : changed ? "Save" : "Saved"}
          </button>
          {onClose && (
            <IconButton label="Close" onClick={onClose} className="h-9 w-9">
              <X size={18} />
            </IconButton>
          )}
        </div>
      </div>

      {error && (
        <div className="mt-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}

      <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start">
        {/* Preview: the output this section is about, large; the others small underneath. */}
        <div className={`space-y-3 lg:sticky ${variant === "page" ? "lg:top-4" : "lg:top-28"}`}>
          <figure>
            <div className="overflow-hidden rounded-lg shadow-pop ring-1 ring-line">
              <div className="aspect-video" key={replay}>
                {bigLower ? <SlideView fitAfterPaint slide={SAMPLE[kind]} theme={theme} layout="lower" chroma={CHROMA_GREEN} /> : <SlideView fitAfterPaint slide={SAMPLE[kind]} theme={theme} />}
              </div>
            </div>
            <figcaption className="mt-2 flex items-center gap-2 text-xs text-muted">
              <span className="font-medium text-ink">{bigLower ? "Lower third, on green" : "Projector"}</span>
              {kind === "songs" && theme.transition !== "none" && (
                <button type="button" onClick={() => setReplay((n) => n + 1)} className="ml-auto inline-flex items-center gap-1 font-semibold text-accent hover:underline">
                  <Play size={12} /> Play transition
                </button>
              )}
            </figcaption>
          </figure>
          <div className="grid grid-cols-2 gap-3">
            <figure>
              <div className="overflow-hidden rounded-lg ring-1 ring-line">
                <div className="aspect-video">
                  {bigLower ? <SlideView fitAfterPaint slide={SAMPLE[kind]} theme={theme} /> : <SlideView fitAfterPaint slide={SAMPLE[kind]} theme={theme} layout="lower" chroma={CHROMA_GREEN} />}
                </div>
              </div>
              <figcaption className="mt-1.5 text-xs text-muted">{bigLower ? "Projector" : "Lower third, on green"}</figcaption>
            </figure>
            {/* A frame as wide and short as a typical lower-third text area: what OBS keys over the church's own design. */}
            <figure>
              <div className="grid aspect-video place-items-center overflow-hidden rounded-lg bg-surface-2 ring-1 ring-line">
                <div className="aspect-[1100/160] w-full">
                  <SlideView fitAfterPaint slide={SAMPLE[kind]} theme={theme} layout="frame" chroma={CHROMA_GREEN} />
                </div>
              </div>
              <figcaption className="mt-1.5 text-xs text-muted">Frame output, 1100 × 160</figcaption>
            </figure>
          </div>
          <p className="text-xs text-faint">After saving, open consoles on this computer switch at once; others the next time they&apos;re opened.</p>
        </div>

        {/* Controls, a section at a time. */}
        <div className="min-w-0">
          {/* The settings' sections: plain underlined tabs, so they never read as the Scripture / Songs switch. */}
          <div role="tablist" aria-label="Display settings" className="flex gap-3.5 overflow-x-auto sm:gap-5 border-b border-line [scrollbar-width:none]">
            {sections.map((x) => (
              <button
                key={x.key}
                role="tab"
                aria-selected={shown === x.key}
                type="button"
                onClick={() => setSection(x.key)}
                className={`-mb-px shrink-0 border-b-2 pt-1 pb-2.5 text-[13px] font-medium transition ${shown === x.key ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink"}`}
              >
                {x.label}
              </button>
            ))}
          </div>

          <div className="mt-4 divide-y divide-line card">
            {/* Songs: the theme is how the words are drawn; the font and size are under Text. */}
            {shown === "theme" && kind === "songs" && (
              <Panel title="Theme" hint="Change its font and size under Text.">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-3">
                  {SONG_THEMES.map((x) => {
                    const active = theme.style === x.key;
                    const f = FONTS.find((y) => y.key === theme.font)!;
                    return (
                      <button
                        key={x.name}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          // Ember draws its smoke over a plain colour: picked, it brings its own.
                          set(x.key === "ember" ? { style: x.key, background: { type: "color", color: EMBER_BACKGROUND } } : { style: x.key });
                          setReplay((n) => n + 1);
                        }}
                        className={`overflow-hidden rounded-lg text-left ring-offset-2 ring-offset-surface transition ${active ? "ring-2 ring-accent" : "ring-1 ring-line hover:ring-line-strong"}`}
                      >
                        <span className="grid aspect-video place-items-center bg-black">
                          {x.key === "ember" ? (
                            <span className="ember-card grid h-full w-full place-items-center">
                              <span className="ember-text block" style={{ fontSize: 26 }}>
                                Aa
                              </span>
                            </span>
                          ) : x.key === "neon" ? (
                            <span className="neon-glow">
                              <span className="neon-text block" style={{ fontSize: 26 }}>
                                Aa
                              </span>
                            </span>
                          ) : (
                            <span style={{ fontFamily: f.family, fontWeight: f.weight, color: "#ffffff", fontSize: 18 }}>Aa</span>
                          )}
                        </span>
                        <span className="block truncate bg-surface-2 px-2 py-1 text-[11px] font-medium">{x.name}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-3 text-xs text-muted">You can change the background under Background; the theme stays.</p>
              </Panel>
            )}
            {shown === "theme" && kind !== "songs" && (
              <Panel title="Start from a theme" hint="A ready-made look. Change anything after in the other sections.">
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-7 lg:grid-cols-4">
                  {PRESETS.map((p) => {
                    const f = FONTS.find((x) => x.key === p.theme.font)!;
                    const active = theme.preset === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => set({ ...p.theme, uppercase: kind === "scripture" ? false : theme.uppercase, transition: theme.transition, lower })}
                        title={p.name}
                        className={`overflow-hidden rounded-lg text-left ring-offset-2 ring-offset-surface transition ${active ? "ring-2 ring-accent" : "ring-1 ring-line hover:ring-line-strong"}`}
                      >
                        <span className="grid aspect-video place-items-center" style={{ background: backgroundCss(p.theme.background) }}>
                          <span style={{ fontFamily: f.family, fontWeight: f.weight, color: p.theme.textColor, fontSize: 16 }}>Aa</span>
                        </span>
                        <span className="block truncate bg-surface-2 px-2 py-1 text-[11px] font-medium">{p.name}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-3 text-xs text-muted">You can change the background under Background; the theme stays.</p>
              </Panel>
            )}

            {shown === "background" && (
              <Panel title="Background">
                <Segmented
                  value={bgType}
                  options={[
                    ["color", "Colour"],
                    ["gradient", "Gradient"],
                    ["image", "Picture"],
                    ["video", "Video"],
                  ]}
                  onChange={(t) => {
                    if (t === "color") setBackground({ type: "color", color: theme.background.type === "gradient" ? theme.background.from : "#000000" });
                    else if (t === "gradient") setBackground({ type: "gradient", from: "#0b1a3a", to: "#020617", angle: 160 });
                    else {
                      const first = uploads.find((u) => u.video === (t === "video"));
                      if (first) setBackground({ type: t as "image" | "video", url: first.url });
                      else set({ background: { type: t as "image" | "video", url: "" } as Background });
                    }
                  }}
                />
                {theme.background.type === "color" && (
                  <ColorField label="Colour" value={theme.background.color} onChange={(c) => setBackground({ type: "color", color: c })} />
                )}
                {theme.background.type === "gradient" && (
                  <GradientControls churchId={churchId} gradientLimit={PLAN_LIMITS[plan].gradient} plan={plan} background={theme.background} onChange={setBackground} />
                )}
                {(bgType === "image" || bgType === "video") && (
                  <div className="space-y-2">
                    {library.length > 0 && (
                      <>
                        <p className="design-label text-muted">Library</p>
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{library.map(thumb)}</div>
                        <p className="design-label text-muted pt-1">Your uploads</p>
                      </>
                    )}
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {own.map(thumb)}
                      <button
                        type="button"
                        onClick={() => fileInput.current?.click()}
                        disabled={progress !== null || full}
                        title={full ? `The ${planName(plan)} plan includes ${limitText(mediaKind, limit)}` : "Upload (pick several at once)"}
                        className="grid aspect-video place-items-center rounded-lg border-2 border-dashed border-line-strong text-muted transition hover:text-ink disabled:pointer-events-none disabled:opacity-40"
                      >
                        {progress !== null ? (
                          <span className="flex flex-col items-center gap-1 text-xs font-bold tabular-nums">
                            <LoaderCircle size={18} className="animate-spin" />
                            {batch && <span className="font-semibold text-faint">{batch.at} of {batch.of}</span>}
                            {Math.round(progress * 100)}%
                          </span>
                        ) : (
                          <ImagePlus size={18} />
                        )}
                      </button>
                    </div>
                    <p className="text-xs text-muted">
                      {bgType === "video"
                        ? `MP4, MOV or WebM, up to ${VIDEO_SECONDS} seconds and ${VIDEO_MAX / 1024 / 1024} MB. It loops silently.`
                        : "JPG, PNG or WebP, up to 8 MB. 1920 × 1080 is ideal."}
                    </p>
                    {/* The plan's allowance: pictures and videos together. */}
                    {Number.isFinite(limit) &&
                      (full ? (
                        <p className="rounded-lg bg-warning/12 px-3 py-2 text-xs font-semibold text-warning">
                          You&apos;ve used {ownCount} of {limitText(mediaKind, limit)} on the {planName(plan)} plan. Delete one to upload another, or upgrade to a paid plan for more.
                        </p>
                      ) : (
                        <p className="text-xs text-faint">
                          {ownCount} of {limitText(mediaKind, limit)} used on the {planName(plan)} plan.
                        </p>
                      ))}
                    <input
                      ref={fileInput}
                      type="file"
                      accept={bgType === "video" ? "video/mp4,video/quicktime,video/webm" : "image/jpeg,image/png,image/webp"}
                      className="hidden"
                      multiple
                      onChange={(e) => {
                        const picked = Array.from(e.target.files ?? []);
                        if (picked.length) void upload(picked);
                        e.target.value = "";
                      }}
                    />
                  </div>
                )}
                {/* How much the background is dimmed: a few clear steps, not a slider to drag. */}
                <div className="border-t border-line pt-4">
                  <span className="design-label text-muted mb-1.5 block">Dim the background</span>
                  <Segmented value={String(nearest(DIM_STEPS, Math.round(theme.dim * 100)))} options={DIM_STEPS.map((v) => [String(v), DIM_LABELS[v]])} onChange={(v) => set({ dim: Number(v) / 100 })} />
                  <p className="mt-1.5 text-xs text-muted">Darkens the background so the words stand out on a busy picture or video.</p>
                </div>
              </Panel>
            )}

            {shown === "text" && (
              <>
                <Panel title="Words">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <span className="design-label text-muted">Font</span>
                      <Dropdown
                        ariaLabel="Font"
                        value={neonOn ? (theme.neonFont ?? NEON_FONT) : theme.font}
                        onChange={(v) => set(neonOn ? { neonFont: v as FontKey } : { font: v as FontKey })}
                        options={FONTS.map((f) => ({ value: f.key, label: f.label }))}
                        className="mt-1.5 h-9 w-full text-sm [&_.dropdown-trigger]:rounded-md"
                      />
                    </div>
                    <NumberField label="Size" icon={<ALargeSmall size={15} />} value={Math.round(theme.scale * 100)} min={70} max={140} step={5} onChange={(v) => set({ scale: v / 100 })} />
                  </div>
                  {/* Neon draws its own colours, capitals and glow. */}
                  {!neonOn && (
                    <>
                      <div className="grid grid-cols-2 gap-3">
                        <ColorField label="Text" value={theme.textColor} onChange={(c) => set({ textColor: c })} />
                        <ColorField label={kind === "scripture" ? "Verse numbers" : kind === "slides" ? "Headings" : "Accent"} value={theme.accentColor} onChange={(c) => set({ accentColor: c })} />
                      </div>
                      <div className="flex flex-wrap gap-x-6 gap-y-2">
                        <Toggle label="Shadow under the words" checked={theme.shadow} onChange={(v) => set({ shadow: v })} />
                        <Toggle label="All capitals" checked={theme.uppercase} onChange={(v) => set({ uppercase: v })} />
                      </div>
                    </>
                  )}
                </Panel>
                <Panel title="Layout">
                  <div className="flex flex-wrap gap-x-6 gap-y-3">
                    <div>
                      <span className="design-label text-muted mb-1.5 block">Position</span>
                      <Segmented
                        value={theme.position}
                        options={[
                          ["top", "Top", AlignStartHorizontal],
                          ["middle", "Middle", AlignCenterHorizontal],
                          ["bottom", "Bottom", AlignEndHorizontal],
                        ]}
                        onChange={(v) => set({ position: v as DisplayTheme["position"] })}
                      />
                    </div>
                    {!neonOn && (
                      <div>
                        <span className="design-label text-muted mb-1.5 block">Align</span>
                        <Segmented
                          value={theme.align}
                          options={[
                            ["left", "Left", TextAlignStart],
                            ["center", "Centre", TextAlignCenter],
                          ]}
                          onChange={(v) => set({ align: v as DisplayTheme["align"] })}
                        />
                      </div>
                    )}
                  </div>
                </Panel>
                {kind === "scripture" && (
                  // The reference under the verse ("John 3:16 NKJV"): its own colours, size and place.
                  <Panel title="Reference" hint={reference.place.includes("-") ? "In a corner on the projector. On the livestream it stays under the verse." : "The book, verse and translation under each verse."}>
                    <div className="grid grid-cols-2 gap-3">
                      <ColorField label="Book and verse" value={reference.color ?? theme.accentColor} onChange={(c) => setReference({ color: c })} />
                      <ColorField label="Translation" value={reference.translationColor ?? theme.textColor} onChange={(c) => setReference({ translationColor: c })} />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <NumberField label="Size" icon={<ALargeSmall size={15} />} value={Math.round(reference.scale * 100)} min={60} max={200} step={10} onChange={(v) => setReference({ scale: v / 100 })} />
                      <div>
                        <span className="design-label text-muted">Place</span>
                        <Dropdown
                          ariaLabel="Where the reference goes"
                          value={reference.place}
                          onChange={(v) => setReference({ place: v as ReferencePlace })}
                          options={REFERENCE_PLACES.map((p) => ({ value: p.key, label: p.label }))}
                          className="mt-1.5 h-9 w-full text-sm [&_.dropdown-trigger]:rounded-md"
                        />
                      </div>
                    </div>
                  </Panel>
                )}
              </>
            )}

            {shown === "transition" && (
              <Panel title="Transition" hint={`How each new ${kind === "scripture" ? "verse" : "lyric slide"} comes onto the screen, on the projector and the lower third. The Frame outputs stay still.`}>
                <div className="grid gap-2 sm:grid-cols-2">
                  {TRANSITIONS.map((x) => {
                    const active = transitionOf === x.key;
                    return (
                      <button
                        key={x.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          set(kind === "scripture" ? { verseTransition: x.key } : { transition: x.key });
                          setReplay((n) => n + 1);
                        }}
                        className={`rounded-lg px-3 py-2.5 text-left transition ${active ? "bg-accent-fill/10 ring-2 ring-accent" : "bg-surface-2 ring-1 ring-line hover:ring-line-strong"}`}
                      >
                        <span className="flex items-center gap-1.5 text-sm font-medium">
                          {x.label}
                          {x.key === (kind === "scripture" ? "none" : "drop") && <span className="design-label text-muted">default</span>}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted">{x.hint}</span>
                      </button>
                    );
                  })}
                </div>
              </Panel>
            )}

            {/* The livestream outputs: separate from the projector look. */}
            {shown === "livestream" && (
              <Panel title="Lower third" hint="The livestream outputs. Long verses shrink to fit the box, up to the largest size. The font comes from Text; the projector isn't affected.">
                <div className="flex flex-wrap gap-x-6 gap-y-3">
                  <div>
                    <span className="design-label text-muted mb-1.5 block">Position</span>
                    <Segmented
                      value={lower.position}
                      options={[
                        ["top", "Top", AlignStartHorizontal],
                        ["bottom", "Bottom", AlignEndHorizontal],
                      ]}
                      onChange={(v) => setLower({ position: v as LowerThird["position"] })}
                    />
                  </div>
                  <div>
                    <span className="design-label text-muted mb-1.5 block">Align</span>
                    <Segmented
                      value={lower.align}
                      options={[
                        ["left", "Left", TextAlignStart],
                        ["center", "Centre", TextAlignCenter],
                        ["right", "Right", TextAlignEnd],
                      ]}
                      onChange={(v) => setLower({ align: v as LowerThird["align"] })}
                    />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <NumberField label="Box width" icon="W" value={lower.width} min={30} max={100} step={5} onChange={(v) => setLower({ width: v })} />
                  <NumberField label="Box height" icon="H" value={lower.height} min={15} max={60} step={5} onChange={(v) => setLower({ height: v })} />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <NumberField label="Largest text size" icon={<ALargeSmall size={15} />} value={Math.round(lower.scale * 100)} min={70} max={160} step={5} onChange={(v) => setLower({ scale: v / 100 })} />
                  <ColorField label="Text in the Frame outputs" value={lower.color} onChange={(c) => setLower({ color: c })} />
                </div>
                <div className="flex flex-wrap gap-x-6 gap-y-2">
                  <Toggle label="Shadow under the words" checked={!!lower.shadow} onChange={(v) => setLower({ shadow: v })} />
                  <Toggle label="All capitals" checked={lower.uppercase} onChange={(v) => setLower({ uppercase: v })} />
                </div>
                {/* A wide picture behind the words only; the rest of the lower third stays green. */}
                <div className="space-y-3 border-t border-line pt-4">
                  <div>
                    <span className="design-label text-muted mb-1.5 block">Picture behind the words</span>
                    <Segmented
                      value={lower.band ? "image" : "none"}
                      options={[
                        ["none", "None"],
                        ["image", "Picture"],
                      ]}
                      onChange={(t) => {
                        if (t === "none") setLower({ band: undefined });
                        else if (bandPictures[0]) setLower({ band: { type: "image", url: bandPictures[0].url } });
                        else bandInput.current?.click();
                      }}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {bandPictures.map((u) => {
                      const active = lower.band?.url === u.url;
                      return (
                        <div key={u.id} className={`group relative overflow-hidden rounded-lg ${active ? "ring-2 ring-accent" : "ring-1 ring-line"}`}>
                          <button type="button" onClick={() => setLower({ band: { type: "image", url: u.url } })} className="block aspect-[4/1] w-full bg-black">
                            {/* eslint-disable-next-line @next/next/no-img-element -- a thumbnail of an uploaded picture */}
                            <img src={u.url} alt="" className="h-full w-full object-cover" />
                          </button>
                          <button
                            type="button"
                            aria-label="Delete this picture"
                            onClick={() => void removeUpload(u)}
                            className="absolute top-1 right-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => bandInput.current?.click()}
                      disabled={progress !== null}
                      title="Upload a wide picture"
                      className="grid aspect-[4/1] place-items-center rounded-lg border-2 border-dashed border-line-strong text-muted transition hover:text-ink disabled:pointer-events-none disabled:opacity-40"
                    >
                      {progress !== null ? (
                        <span className="flex items-center gap-1.5 text-xs font-bold tabular-nums">
                          <LoaderCircle size={16} className="animate-spin" />
                          {Math.round(progress * 100)}%
                        </span>
                      ) : (
                        <ImagePlus size={18} />
                      )}
                    </button>
                  </div>
                  <input
                    ref={bandInput}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void uploadBand(f);
                      e.target.value = "";
                    }}
                  />
                  <p className="text-xs text-muted">
                    Landscape, <b>1584 × 396</b>. JPG, PNG or WebP, up to 8 MB.
                  </p>
                </div>
              </Panel>
            )}
          </div>
        </div>
      </div>
    </Shell>
  );
}

function Shell({ variant, children }: { variant: "page" | "modal"; children: React.ReactNode }) {
  return variant === "page" ? <main className="design-editor mx-auto w-full max-w-6xl px-4 py-8">{children}</main> : <div className="design-editor p-5 sm:p-6">{children}</div>;
}

type Gradient = Extract<Background, { type: "gradient" }>;

function GradientControls({
  churchId,
  plan,
  gradientLimit,
  background,
  onChange,
}: {
  churchId: string;
  plan: Plan;
  gradientLimit: number;
  background: Gradient;
  onChange: (b: Background) => void;
}) {
  const set = (patch: Partial<Gradient>) => onChange({ ...background, ...patch });
  const [gradients, setGradients] = useState<GradientPreset[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    void listGradients().then(setGradients);
  }, []);
  const library = gradients.filter((g) => g.shared);
  const saved = gradients.filter((g) => !g.shared);
  const same = (g: GradientPreset) => background.from === g.from && background.to === g.to && background.angle === g.angle;
  const alreadySaved = gradients.some(same);
  const full = saved.length >= gradientLimit;

  async function save() {
    setError("");
    setSaving(true);
    try {
      const g = await saveGradient(churchId, { name: `${background.from} → ${background.to}`, from: background.from, to: background.to, angle: background.angle });
      setGradients((all) => [...all, g]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save it.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(g: GradientPreset) {
    setError("");
    try {
      await deleteGradient(g.id);
      setGradients((all) => all.filter((x) => x.id !== g.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't delete it.");
    }
  }

  // Picking one keeps the animation choice.
  const swatch = (g: GradientPreset) => (
    <div key={g.id || g.name} className="group relative">
      <button
        type="button"
        title={g.name}
        aria-label={g.name}
        onClick={() => set({ from: g.from, to: g.to, angle: g.angle })}
        className={`block aspect-video w-full rounded-md ${same(g) ? "ring-2 ring-accent ring-offset-2 ring-offset-surface" : "ring-1 ring-line hover:ring-line-strong"}`}
        style={{ background: `linear-gradient(${g.angle}deg, ${g.from}, ${g.to})` }}
      />
      {!g.shared && (
        <button
          type="button"
          aria-label="Delete this saved gradient"
          onClick={() => void remove(g)}
          className="absolute -top-1.5 -right-1.5 grid h-5 w-5 place-items-center rounded-full bg-black/70 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100"
        >
          <X size={11} />
        </button>
      )}
    </div>
  );
  const grid = "grid grid-cols-4 gap-1.5 sm:grid-cols-8 lg:grid-cols-4 xl:grid-cols-8";

  return (
    <div className="space-y-3">
      {library.length > 0 && (
        <>
          {saved.length > 0 && <p className="design-label text-muted">Library</p>}
          <div className={grid}>{library.map(swatch)}</div>
        </>
      )}
      {saved.length > 0 && (
        <>
          <p className="design-label text-muted">Saved</p>
          <div className={grid}>{saved.map(swatch)}</div>
        </>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <ColorField label="From" value={background.from} onChange={(c) => set({ from: c })} />
        <ColorField label="To" value={background.to} onChange={(c) => set({ to: c })} />
      </div>
      <Direction value={background.angle} onChange={(v) => set({ angle: v })} />
      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          checked={!!background.animate}
          onChange={(e) => set({ animate: e.target.checked || undefined })}
          className="h-4 w-4 accent-[var(--color-accent-fill)]"
        />
        Animate gradient
        <span className="font-normal text-muted">the colours drift slowly</span>
      </label>
      {/* Keep a custom gradient to pick again later. Only this church sees it. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {/* Keeps this gradient among the swatches above, to pick again. */}
        <button
          type="button"
          disabled={alreadySaved || full || saving}
          onClick={() => void save()}
          className={`inline-flex items-center gap-1 text-xs font-medium transition ${alreadySaved || full ? "text-muted" : "text-accent hover:underline"}`}
        >
          {saving ? <LoaderCircle size={12} className="animate-spin" /> : alreadySaved ? <Check size={12} /> : <Plus size={12} />}
          {alreadySaved ? "Saved to your gradients" : "Save gradient"}
        </button>
        {Number.isFinite(gradientLimit) && (
          <span className={`text-xs ${full ? "font-semibold text-warning" : "text-faint"}`}>
            {saved.length} of {limitText("gradient", gradientLimit)} saved on the {planName(plan)} plan{full ? ". Delete one to save another." : "."}
          </span>
        )}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}

/** A section of the settings: a title, a line on what it's for, its controls. Sections sit in one card, divided by hairlines (as a design tool's inspector). */
function Panel({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3.5 p-4 sm:p-5">
      <div>
        <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">{title}</h2>
        {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

type SegmentIcon = React.ComponentType<{ size?: number }>;

/** One of a few choices, side by side. With an icon, the icon alone shows (its name on hover). */
function Segmented({ value, options, onChange }: { value: string; options: ([string, string] | [string, string, SegmentIcon])[]; onChange: (v: string) => void }) {
  return (
    <div className="inline-flex rounded-md bg-surface-2 p-0.5">
      {options.map(([v, label, Icon]) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          aria-label={Icon ? label : undefined}
          title={Icon ? label : undefined}
          onClick={() => onChange(v)}
          className={`h-8 rounded-[5px] text-xs font-medium transition ${Icon ? "grid w-9 place-items-center" : "px-3"} ${value === v ? "bg-surface-3 text-ink shadow-sm" : "text-muted hover:text-ink"}`}
        >
          {Icon ? <Icon size={15} /> : label}
        </button>
      ))}
    </div>
  );
}

/** A setting that's on or off. */
function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-[var(--color-accent-fill)]" />
      {label}
    </label>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="design-label text-muted">{label}</span>
      <span className="mt-1.5 flex h-9 items-center gap-2 rounded-md bg-surface-2 pr-3 pl-2 transition hover:bg-surface-3">
        {/* The browser's colour picker, cropped to a small square swatch. */}
        <span className="relative h-5 w-5 shrink-0 overflow-hidden rounded-[4px] ring-1 ring-line-strong">
          <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="absolute -inset-2 h-9 w-9 cursor-pointer border-0 bg-transparent p-0" />
        </span>
        <span className="font-mono text-[13px] text-ink uppercase">{value.replace("#", "")}</span>
      </span>
    </label>
  );
}

const STEP_BUTTON = "grid h-7 w-6 place-items-center rounded text-muted transition hover:bg-surface-2 hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent";

/**
 * A number in percent, in a small box as in a design tool's inspector:
 * typed, stepped with the arrow keys, or dragged left and right on its
 * icon. (A slider was hard to set to an exact value.)
 */
function NumberField({ label, icon, value, min, max, step, onChange }: { label: string; icon: React.ReactNode; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  const [typing, setTyping] = useState<string | null>(null);
  const drag = useRef<{ x: number; v: number } | null>(null);
  const put = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v))));
  const done = () => {
    const n = Number((typing ?? "").replace(/[^\d.]/g, ""));
    if (typing !== null && n > 0) put(n);
    setTyping(null);
  };
  return (
    <div>
      <span className="design-label text-muted">{label}</span>
      <div className="group/num mt-1.5 flex h-9 items-center rounded-md bg-surface-2 pr-1 ring-1 ring-transparent transition focus-within:ring-line-strong hover:bg-surface-3">
        {/* Drag sideways on it to change the value, a step every few pixels. */}
        <span
          aria-hidden
          title="Drag to change"
          className="grid h-full w-9 shrink-0 cursor-ew-resize touch-none place-items-center text-xs font-medium text-muted select-none"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, v: value };
          }}
          onPointerMove={(e) => {
            if (drag.current) put(drag.current.v + Math.round((e.clientX - drag.current.x) / 6) * step);
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        >
          {icon}
        </span>
        <input
          aria-label={`${label}, in percent`}
          inputMode="numeric"
          value={typing ?? String(value)}
          onFocus={(e) => {
            setTyping(String(value));
            requestAnimationFrame(() => e.target.select());
          }}
          onChange={(e) => setTyping(e.target.value)}
          onBlur={done}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            else if (e.key === "Escape") {
              setTyping(null);
              requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
            } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
              const by = e.shiftKey ? step * 2 : step;
              const next = Math.min(max, Math.max(min, e.key === "ArrowUp" ? Math.floor(value / by) * by + by : Math.ceil(value / by) * by - by));
              put(next);
              setTyping(String(next));
            }
          }}
          className="h-full min-w-0 flex-1 bg-transparent font-mono text-[13px] tabular-nums outline-none"
        />
        <span className="text-xs text-faint">%</span>
        {/* A step down or up in one click: shown on hover or while typing, and always on a touch screen. */}
        <span className="ml-1 flex opacity-0 transition group-hover/num:opacity-100 group-focus-within/num:opacity-100 [@media(hover:none)]:opacity-100">
          <button type="button" tabIndex={-1} aria-label={`${label}: less`} disabled={value <= min} onClick={() => put(Math.ceil(value / step) * step - step)} className={STEP_BUTTON}>
            <Minus size={13} />
          </button>
          <button type="button" tabIndex={-1} aria-label={`${label}: more`} disabled={value >= max} onClick={() => put(Math.floor(value / step) * step + step)} className={STEP_BUTTON}>
            <Plus size={13} />
          </button>
        </span>
      </div>
    </div>
  );
}

/** The background's dimming, in percent: none, then three clear steps. */
const DIM_STEPS = [0, 25, 45, 65];
const DIM_LABELS: Record<number, string> = { 0: "None", 25: "Light", 45: "Medium", 65: "Strong" };

/** The step closest to a value (a dimming saved before the steps, e.g. 30%, shows as Light). */
function nearest(steps: number[], v: number): number {
  return steps.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
}

/** The gradient's direction: eight arrows, the way it runs, instead of degrees on a slider. */
const DIRECTIONS = [
  [315, ArrowUpLeft, "Up and left"],
  [0, ArrowUp, "Up"],
  [45, ArrowUpRight, "Up and right"],
  [270, ArrowLeft, "Left"],
  [90, ArrowRight, "Right"],
  [225, ArrowDownLeft, "Down and left"],
  [180, ArrowDown, "Down"],
  [135, ArrowDownRight, "Down and right"],
] as const;

function Direction({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  // An angle saved before the arrows (e.g. 160°) shows on the closest one.
  const at = nearest(DIRECTIONS.map(([a]) => a), ((value % 360) + 360) % 360 > 337 ? 0 : ((value % 360) + 360) % 360);
  return (
    <div>
      <span className="design-label text-muted mb-1.5 block">Direction</span>
      <div role="radiogroup" aria-label="Direction" className="inline-flex flex-wrap rounded-md bg-surface-2 p-0.5">
        {DIRECTIONS.map(([angle, Icon, label]) => (
          <button
            key={angle}
            type="button"
            role="radio"
            aria-checked={at === angle}
            aria-label={label}
            title={label}
            onClick={() => onChange(angle)}
            className={`grid h-8 w-9 place-items-center rounded-[5px] transition ${at === angle ? "bg-surface-3 text-ink shadow-sm" : "text-muted hover:text-ink"}`}
          >
            <Icon size={15} />
          </button>
        ))}
      </div>
    </div>
  );
}
