"use client";

// Slides → Templates: designed presentations every church can start from,
// published by ReedArk's admins and sorted into categories, with the ones the
// church saved (bookmarked, migration 0123) under Saved. The list shows each template's cover; opening one shows all its
// slides (its details), and Use template makes a presentation of the church's
// own (lib/slides/templates.ts), each part of every slide its own layer to
// change. The template itself never changes.

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Bookmark, ChevronLeft, LayoutTemplate } from "lucide-react";
import { CanvasView } from "@/components/canvas-view";
import { Button } from "@/components/ui";
import { Dropdown } from "@/components/dropdown";
import { supabaseBrowser } from "@/lib/supabase/client";
import { cleanTemplate, TEMPLATE_COLUMNS, templateLabel, type SlideTemplate, type TemplateCategory } from "@/lib/slides/templates";

/** The list's first choice: every template, the newest first. */
const LATEST = "latest";
/** The templates this church saved (migration 0123), after Latest. */
const SAVED = "saved";

export function TemplatesTab({ churchId, userId, onUse, search = "", first, category: start }: { /** Opened with this template open, or on this category. */ first?: SlideTemplate; category?: string; churchId: string; userId: string; onUse: (t: SlideTemplate, deckName: string) => Promise<string | void>; search?: string }) {
  const [category, setCategory] = useState(start ?? LATEST);
  /** The templates this church saved, for the whole media team; null until read. */
  const [saved, setSaved] = useState<Set<string> | null>(null);
  const [saveError, setSaveError] = useState("");
  const [open, setOpen] = useState<SlideTemplate | null>(first ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Read each time the tab opens: a template published since shows up.
  const [list, setList] = useState<{ templates: SlideTemplate[]; categories: TemplateCategory[] } | null>(null);
  const [loadError, setLoadError] = useState("");
  useEffect(() => {
    let live = true;
    const supabase = supabaseBrowser();
    void Promise.all([
      supabase.from("slide_template_categories").select("id, name, position").order("position").order("name"),
      supabase.from("slide_templates").select(TEMPLATE_COLUMNS).eq("published", true).order("created_at", { ascending: false }),
      supabase.from("saved_templates").select("template_id").eq("church_id", churchId),
    ]).then(([c, t, sv]) => {
      if (!live) return;
      if (c.error || t.error) return setLoadError("Couldn't load the templates. Check the connection and open Templates again.");
      setList({ categories: (c.data ?? []) as TemplateCategory[], templates: (t.data ?? []).flatMap((r) => cleanTemplate(r) ?? []) });
      // Saved ones only once the table is there (migration 0123); before it, none.
      setSaved(new Set(sv.error ? [] : (sv.data ?? []).map((r) => r.template_id as string)));
    });
    return () => {
      live = false;
    };
  }, [churchId]);

  /** Saves a template for the church, or takes it off its saved list: at once here, put back if the database says no. */
  const toggleSave = async (t: SlideTemplate) => {
    const was = saved?.has(t.id) ?? false;
    const flip = (on: boolean) =>
      setSaved((cur) => {
        const next = new Set(cur ?? []);
        if (on) next.add(t.id);
        else next.delete(t.id);
        return next;
      });
    setSaveError("");
    flip(!was);
    const supabase = supabaseBrowser();
    const { error: e } = was
      ? await supabase.from("saved_templates").delete().eq("church_id", churchId).eq("template_id", t.id)
      : await supabase.from("saved_templates").insert({ church_id: churchId, template_id: t.id, saved_by: userId });
    if (e) {
      flip(was);
      setSaveError(was ? "Couldn't take it off your saved templates. Check the connection." : "Couldn't save the template. Check the connection.");
    }
  };

  const categories = list?.categories ?? [];
  const categoryName = (id: string) => categories.find((c) => c.id === id)?.name ?? "";
  // The newest first. A search looks through every category.
  const q = search.trim().toLowerCase();
  const shown = (list?.templates ?? []).filter((t) =>
    q ? [t.name, categoryName(t.category_id)].some((x) => x.toLowerCase().includes(q)) : category === LATEST || (category === SAVED ? !!saved?.has(t.id) : t.category_id === category),
  );

  const use = async (t: SlideTemplate) => {
    setBusy(true);
    setError("");
    // Named after its category ("Prayer point"), as the church will look for it.
    const failed = await onUse(t, categoryName(t.category_id) || t.name);
    setBusy(false);
    if (failed) setError(failed);
  };

  if (open)
    return (
      <div className="flex flex-col gap-4">
        <button type="button" onClick={() => (setOpen(null), setError(""))} className="inline-flex items-center gap-1 self-start text-sm font-semibold text-muted hover:text-ink">
          <ChevronLeft size={16} /> All templates
        </button>
        <TemplateDetails
          template={open}
          category={categoryName(open.category_id)}
          busy={busy}
          error={error || saveError}
          saved={!!saved?.has(open.id)}
          onSave={() => void toggleSave(open)}
          onUse={() => void use(open)}
        />
      </div>
    );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Dropdown
          ariaLabel="Category"
          className="plain-dropdown h-10 w-56 [&_.dropdown-option]:text-sm [&_.dropdown-trigger]:text-sm [&_.dropdown-trigger]:font-semibold"
          value={category === SAVED ? LATEST : category}
          onChange={setCategory}
          options={[{ value: LATEST, label: "Latest" }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
        />
        {/* Beside the categories: the church's saved templates, and back (as the dropdown does too). */}
        <Button size="sm" variant={category === SAVED ? "secondary" : "outline"} aria-pressed={category === SAVED} onClick={() => setCategory((c) => (c === SAVED ? LATEST : SAVED))} className="h-10!">
          <Bookmark size={14} className={category === SAVED ? "fill-current text-accent" : ""} /> Saved
          {!!saved?.size && <span className="text-faint tabular-nums">{saved.size}</span>}
        </Button>
        {q && <p className="text-sm font-semibold text-muted">Matching “{search.trim()}” in every category</p>}
      </div>
      {saveError && <p className="text-sm font-semibold text-negative-ink">{saveError}</p>}
      {loadError ? (
        <p className="py-10 text-center text-sm text-muted">{loadError}</p>
      ) : !list ? (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4" aria-label="Loading templates">
          {[0, 1].map((i) => (
            <li key={i} className="aspect-[16/12] animate-pulse rounded-xl bg-surface-2" />
          ))}
        </ul>
      ) : shown.length ? (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
          {shown.map((t) => (
            <TemplateCover key={t.id} template={t} category={categoryName(t.category_id)} saved={!!saved?.has(t.id)} onSave={() => void toggleSave(t)} onOpen={() => setOpen(t)} />
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-center py-14 text-center text-sm text-muted">
          <LayoutTemplate size={40} className="mb-3 text-ink" />
          {q ? `No template matches “${search.trim()}”.` : category === SAVED ? "No saved templates yet. Press the bookmark on a template to keep it here." : "More templates are on the way."}
        </div>
      )}
    </div>
  );
}

/** Saved or not: a bookmark, filled once it's saved. */
function SaveMark({ saved, onSave, className = "" }: { saved: boolean; onSave: () => void; className?: string }) {
  return (
    <button type="button" onClick={onSave} aria-pressed={saved} aria-label={saved ? "Saved: take it off your saved templates" : "Save this template"} title={saved ? "Saved" : "Save"} className={className}>
      <Bookmark size={16} className={saved ? "fill-current" : ""} />
    </button>
  );
}

/** A template in the list: its first slide, its name and how many slides, and its bookmark. */
function TemplateCover({ template, category, saved, onSave, onOpen }: { template: SlideTemplate; category: string; saved: boolean; onSave: () => void; onOpen: () => void }) {
  return (
    <li className="group relative overflow-hidden rounded-xl bg-bg ring-1 ring-line transition hover:shadow-card hover:ring-ink/20">
      {/* On the cover's corner: always there once saved, on hover before. */}
      <SaveMark
        saved={saved}
        onSave={onSave}
        className={`absolute top-2 right-2 z-10 grid h-8 w-8 place-items-center rounded-full bg-black/55 backdrop-blur-sm transition hover:bg-black/75 ${saved ? "text-accent-fill" : "text-white opacity-0 group-hover:opacity-100 focus-visible:opacity-100"}`}
      />
      <button type="button" onClick={onOpen} className="block w-full text-left" aria-label={`See ${templateLabel(template, category)}`}>
        <div className="relative aspect-video overflow-hidden bg-black">
          <CanvasView doc={template.slides[0].canvas} still />
        </div>
        <div className="py-2 pr-1.5 pl-3.5">
          {/* What it's for ("Prayer point"), and how many slides it makes. */}
          <span className="block truncate text-sm font-bold">{templateLabel(template, category)}</span>
          <span className="block truncate text-xs text-muted">
            {template.slides.length} slide{template.slides.length === 1 ? "" : "s"}
          </span>
        </div>
      </button>
    </li>
  );
}

/** Every slide of a template, small (its details here, and the admins' list in Settings → Templates). */
export function TemplateSlides({ template }: { template: SlideTemplate }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">
      {template.slides.map((s, i) => (
        <figure key={i} className="min-w-0">
          <div className="relative aspect-video overflow-hidden rounded-lg bg-black ring-1 ring-line">
            <CanvasView doc={s.canvas} still />
          </div>
          <figcaption className="mt-1.5 truncate text-xs text-muted">{s.title}</figcaption>
        </figure>
      ))}
    </div>
  );
}

/** A template opened: every slide it makes, Save and Use template. */
function TemplateDetails({ template, category, busy, error, saved, onSave, onUse }: { template: SlideTemplate; category: string; busy: boolean; error: string; saved: boolean; onSave: () => void; onUse: () => void }) {
  const n = template.slides.length;
  return (
    <div className="rounded-xl bg-bg p-3 ring-1 ring-line">
      <TemplateSlides template={template} />
      <div className="mt-3 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold">{templateLabel(template, category)}</p>
          <p className="truncate text-xs text-muted">
            {n} slide{n === 1 ? "" : "s"}
          </p>
        </div>
        <Button size="sm" variant={saved ? "secondary" : "outline"} onClick={onSave} aria-pressed={saved}>
          <Bookmark size={14} className={saved ? "fill-current" : ""} /> {saved ? "Saved" : "Save"}
        </Button>
        <Button size="sm" onClick={onUse} disabled={busy}>
          {busy ? "Adding…" : "Use template"}
        </Button>
      </div>
      {error && <p className="mt-2 text-sm font-semibold text-negative-ink">{error}</p>}
    </div>
  );
}

const TIP_KEY = (userId: string) => `reedark.new.slide-templates:${userId}`;

/** When this person last opened Templates: the newest template then (its created_at), on this computer. */
const SEEN_KEY = (userId: string) => `reedark.templates-seen:${userId}`;
/** Someone who never opened Templates here: a template this recent is still new to them. */
const NEW_FOR_MS = 14 * 24 * 60 * 60_000;

/**
 * Whether a template was published since this person last opened Templates,
 * for the "New" tag on its tab, and what opening the tab calls to read them.
 */
export function useNewTemplates(userId: string): [boolean, () => void] {
  /** The newest template's created_at, when it's new to this person. */
  const [fresh, setFresh] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void supabaseBrowser()
      .from("slide_templates")
      .select("created_at")
      .eq("published", true)
      .order("created_at", { ascending: false })
      .limit(1)
      .then(({ data }) => {
        const newest = data?.[0]?.created_at as string | undefined;
        if (!live || !newest) return;
        let seen: string | null = null;
        try {
          seen = localStorage.getItem(SEEN_KEY(userId));
        } catch {}
        const at = Date.parse(newest);
        if (seen ? at > Date.parse(seen) : Date.now() - at < NEW_FOR_MS) setFresh(newest);
      });
    return () => {
      live = false;
    };
  }, [userId]);
  const read = () => {
    if (!fresh) return;
    try {
      localStorage.setItem(SEEN_KEY(userId), fresh);
    } catch {}
    setFresh(null);
  };
  return [!!fresh, read];
}

/**
 * Once, for people who know Slides already (they finished its guide): a bubble
 * under the Templates tab saying what's new. Gone for good once they open the
 * tab or press Got it. Newcomers meet Templates in the guide instead.
 */
export function TemplatesNewTip({ userId, seen }: { userId: string; seen: boolean }) {
  // Nothing is drawn until the tab is measured (after mounting), so the server's page and the first one match.
  const [show, setShow] = useState(() => {
    try {
      return !!localStorage.getItem(`reedark.tour.slides:${userId}`) && !localStorage.getItem(TIP_KEY(userId));
    } catch {
      return false;
    }
  });
  const [box, setBox] = useState<DOMRect | null>(null);

  const dismiss = () => {
    setShow(false);
    try {
      localStorage.setItem(TIP_KEY(userId), "1");
    } catch {}
  };
  // Opening the tab is reading it.
  if (seen && show) dismiss();

  useEffect(() => {
    if (!show) return;
    const place = () => {
      for (const el of document.querySelectorAll('[data-tour="slides-templates"]')) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return setBox(r);
      }
      setBox(null);
    };
    place();
    const t = window.setInterval(place, 500);
    window.addEventListener("resize", place);
    return () => {
      window.clearInterval(t);
      window.removeEventListener("resize", place);
    };
  }, [show]);

  if (!show || !box) return null;
  // The same bubble as the getting-started guides (guide.tsx), without dimming the page.
  const W = 300;
  const left = Math.min(window.innerWidth - W - 12, Math.max(12, box.left + box.width / 2 - W / 2));
  return createPortal(
    <div className="console-dark contents">
      <div
        role="dialog"
        aria-label="New: Templates"
        className="fixed z-[61] rounded-xl bg-menu p-4 text-left text-ink shadow-pop ring-1 ring-line-strong"
        style={{ left, width: W, top: box.bottom + 12 }}
      >
        <span aria-hidden className="absolute -top-1.5 h-3 w-3 rotate-45 border-t border-l border-line-strong bg-menu" style={{ left: box.left + box.width / 2 - left - 6 }} />
        <p className="text-sm font-semibold">
          <span className="mr-1.5 rounded bg-accent-fill/15 px-1.5 py-0.5 text-[11px] font-bold text-accent uppercase">New</span>
          Templates
        </p>
        <p className="mt-1 text-sm leading-snug text-muted">Ready-made slides to start from, like Prayer points. Use one and change any word, colour or picture.</p>
        <div className="mt-3 flex items-center">
          <button type="button" onClick={dismiss} className="ml-auto h-8 rounded-md bg-accent-fill px-3 text-xs font-semibold text-on-accent hover:brightness-105">
            Got it
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
