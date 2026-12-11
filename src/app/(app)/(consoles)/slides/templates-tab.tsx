"use client";

// Slides → Templates: designed presentations every church can start from,
// sorted into categories. The list shows each template's cover; opening one
// shows all its slides (its details), and Use template makes a presentation of
// the church's own (lib/slides/templates.ts), each part of every slide its own
// layer to change.

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, LayoutTemplate } from "lucide-react";
import { CanvasView } from "@/components/canvas-view";
import { Button } from "@/components/ui";
import { Dropdown } from "@/components/dropdown";
import { SLIDE_TEMPLATES, TEMPLATE_CATEGORIES, type SlideTemplate } from "@/lib/slides/templates";

/** The list's first choice: every template, the newest first. */
const LATEST = "latest";

export function TemplatesTab({ onUse, search = "" }: { onUse: (t: SlideTemplate) => Promise<string | void>; search?: string }) {
  const [category, setCategory] = useState(LATEST);
  const [open, setOpen] = useState<SlideTemplate | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const categoryName = (id: string) => TEMPLATE_CATEGORIES.find((c) => c.id === id)?.name ?? "";
  // Newest are added last to SLIDE_TEMPLATES. A search looks through every category.
  const q = search.trim().toLowerCase();
  const shown = [...SLIDE_TEMPLATES].reverse().filter((t) => (q ? [t.name, categoryName(t.category)].some((x) => x.toLowerCase().includes(q)) : category === LATEST || t.category === category));

  const use = async (t: SlideTemplate) => {
    setBusy(true);
    setError("");
    const failed = await onUse(t);
    setBusy(false);
    if (failed) setError(failed);
  };

  if (open)
    return (
      <div className="flex flex-col gap-4">
        <button type="button" onClick={() => (setOpen(null), setError(""))} className="inline-flex items-center gap-1 self-start text-sm font-semibold text-muted hover:text-ink">
          <ChevronLeft size={16} /> All templates
        </button>
        <TemplateDetails template={open} category={categoryName(open.category)} busy={busy} error={error} onUse={() => void use(open)} />
      </div>
    );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Dropdown
          ariaLabel="Category"
          className="plain-dropdown h-10 w-56 [&_.dropdown-option]:text-sm [&_.dropdown-trigger]:text-sm [&_.dropdown-trigger]:font-semibold"
          value={category}
          onChange={setCategory}
          options={[{ value: LATEST, label: "Latest" }, ...TEMPLATE_CATEGORIES.map((c) => ({ value: c.id, label: c.name }))]}
        />
        {q && <p className="text-sm font-semibold text-muted">Matching “{search.trim()}” in every category</p>}
      </div>
      {shown.length ? (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
          {shown.map((t) => (
            <TemplateCover key={t.id} template={t} category={categoryName(t.category)} onOpen={() => setOpen(t)} />
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-center py-14 text-center text-sm text-muted">
          <LayoutTemplate size={40} className="mb-3 text-ink" />
          {q ? `No template matches “${search.trim()}”.` : "More templates are on the way."}
        </div>
      )}
    </div>
  );
}

/** A template in the list: its first slide, its name and how many slides. */
function TemplateCover({ template, category, onOpen }: { template: SlideTemplate; category: string; onOpen: () => void }) {
  const slides = useMemo(() => template.slides(), [template]);
  return (
    <li className="group overflow-hidden rounded-xl bg-bg ring-1 ring-line transition hover:shadow-card hover:ring-ink/20">
      <button type="button" onClick={onOpen} className="block w-full text-left" aria-label={`See ${template.name}`}>
        <div className="relative aspect-video overflow-hidden bg-black">
          <CanvasView doc={slides[0].doc} still />
        </div>
        <div className="py-2 pr-1.5 pl-3.5">
          <span className="block truncate text-sm font-bold">{template.name}</span>
          <span className="block truncate text-xs text-muted">
            {category} · {slides.length} slides
          </span>
        </div>
      </button>
    </li>
  );
}

/** A template opened: every slide it makes, and Use template. */
function TemplateDetails({ template, category, busy, error, onUse }: { template: SlideTemplate; category: string; busy: boolean; error: string; onUse: () => void }) {
  // Drawn once: each call makes new layer ids.
  const slides = useMemo(() => template.slides(), [template]);
  return (
    <div className="rounded-xl bg-bg p-3 ring-1 ring-line">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {slides.map((s, i) => (
          <figure key={i} className="min-w-0">
            <div className="relative aspect-video overflow-hidden rounded-lg bg-black ring-1 ring-line">
              <CanvasView doc={s.doc} still />
            </div>
            <figcaption className="mt-1.5 truncate text-xs text-muted">{s.title}</figcaption>
          </figure>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold">{template.name}</p>
          <p className="truncate text-xs text-muted">
            {category} · {slides.length} slides · {template.look}
          </p>
        </div>
        <Button size="sm" onClick={onUse} disabled={busy}>
          {busy ? "Adding…" : "Use template"}
        </Button>
      </div>
      {error && <p className="mt-2 text-sm font-semibold text-negative-ink">{error}</p>}
    </div>
  );
}

const TIP_KEY = (userId: string) => `reedark.new.slide-templates:${userId}`;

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
