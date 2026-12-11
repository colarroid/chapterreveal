"use client";

// Slides → Templates: designed presentations every church can start from,
// sorted into categories. Using one makes a presentation of the church's own
// (lib/slides/templates.ts), each part of every slide its own layer to change.

import { useMemo, useState } from "react";
import { LayoutTemplate } from "lucide-react";
import { CanvasView } from "@/components/canvas-view";
import { Button } from "@/components/ui";
import { SLIDE_TEMPLATES, TEMPLATE_CATEGORIES, type SlideTemplate } from "@/lib/slides/templates";

export function TemplatesTab({ onUse }: { onUse: (t: SlideTemplate) => Promise<string | void> }) {
  const [category, setCategory] = useState(TEMPLATE_CATEGORIES[0].id);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const shown = SLIDE_TEMPLATES.filter((t) => t.category === category);

  const use = async (t: SlideTemplate) => {
    setBusy(t.id);
    setError("");
    const failed = await onUse(t);
    setBusy(null);
    if (failed) setError(failed);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Categories">
        {TEMPLATE_CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={category === c.id}
            onClick={() => setCategory(c.id)}
            className={`h-8 rounded-full px-3.5 text-sm font-semibold transition-colors ${category === c.id ? "bg-ink text-bg" : "bg-surface-2 text-muted hover:text-ink"}`}
          >
            {c.name}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted">Using one makes it a presentation of your own. Every word, number and line is its own layer, so change what you like.</p>
      {error && <p className="text-sm font-semibold text-negative-ink">{error}</p>}
      <ul className="grid gap-4">
        {shown.map((t) => (
          <TemplateCard key={t.id} template={t} busy={busy === t.id} disabled={!!busy} onUse={() => void use(t)} />
        ))}
      </ul>
      {!shown.length && (
        <div className="flex flex-col items-center py-14 text-center text-sm text-muted">
          <LayoutTemplate size={40} className="mb-3 text-ink" />
          More templates are on the way.
        </div>
      )}
    </div>
  );
}

function TemplateCard({ template, busy, disabled, onUse }: { template: SlideTemplate; busy: boolean; disabled: boolean; onUse: () => void }) {
  // Drawn once: each call makes new layer ids.
  const slides = useMemo(() => template.slides(), [template]);
  return (
    <li className="rounded-xl bg-bg p-3 ring-1 ring-line">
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
            {slides.length} slides · {template.look}
          </p>
        </div>
        <Button size="sm" onClick={onUse} disabled={disabled}>
          {busy ? "Adding…" : "Use template"}
        </Button>
      </div>
    </li>
  );
}
