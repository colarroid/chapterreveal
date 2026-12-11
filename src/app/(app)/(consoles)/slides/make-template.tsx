"use client";

// Slides → a presentation's menu → Make it a template, for ReedArk's admins
// only (platform_admins): its slides become a general template every church
// sees in Slides → Templates. The template keeps its own copy of the slides,
// and the files they show stay while it does (template_file_ids), so the
// presentation can be deleted afterwards. Templates are listed, and deleted,
// on the admin site (Slide templates).

import { useEffect, useRef, useState } from "react";
import { Dropdown } from "@/components/dropdown";
import { supabaseBrowser } from "@/lib/supabase/client";
import { asTemplateSlide, templateFiles, type TemplateCategory } from "@/lib/slides/templates";

const ANSWER =
  "inline-flex h-9 items-center justify-center rounded-full px-4 text-[13px] font-semibold transition-[transform,background-color,opacity] duration-150 ease-out outline-none select-none focus-visible:ring-2 focus-visible:ring-ink/60 active:scale-[0.96] disabled:opacity-50";
const INPUT = "inset-field mt-1.5 block h-10 w-full rounded-lg bg-bg px-3 text-sm text-ink placeholder:text-faint";

/** Makes a presentation a general template. `onDone`: what to tell the operator (null: closed without making one). */
export function MakeTemplate({ deck, userId, onDone }: { deck: { id: string; name: string }; userId: string; onDone: (said: string | null) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [categories, setCategories] = useState<TemplateCategory[] | null>(null);
  const [name, setName] = useState(deck.name);
  const [category, setCategory] = useState("");
  const [look, setLook] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    dialog.current?.showModal();
    let live = true;
    void supabaseBrowser()
      .from("slide_template_categories")
      .select("id, name, position")
      .order("position")
      .order("name")
      .then(({ data }) => {
        if (!live) return;
        const list = (data ?? []) as TemplateCategory[];
        setCategories(list);
        setCategory((c) => c || list[0]?.id || "");
      });
    return () => {
      live = false;
    };
  }, []);

  async function make(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !category) return setError("Give it a name and a category.");
    setBusy(true);
    setError("");
    const supabase = supabaseBrowser();
    const { data: rows, error: readError } = await supabase.from("slides").select("title, kind, canvas, image_url, public_id, fit, position").eq("deck_id", deck.id).order("position");
    const slides = ((rows ?? []) as Parameters<typeof asTemplateSlide>[0][]).flatMap((r) => asTemplateSlide(r) ?? []).slice(0, 40);
    if (readError || !slides.length) {
      setBusy(false);
      return setError(readError?.message ?? "This presentation has no slides a template can show (designed slides and pictures).");
    }
    const left = (rows ?? []).length - slides.length;
    const { error: saveError } = await supabase
      .from("slide_templates")
      .insert({ category_id: category, name: name.trim().slice(0, 60), look: look.trim().slice(0, 120), slides, files: templateFiles(slides), published: true, created_by: userId });
    setBusy(false);
    if (saveError) return setError(saveError.message);
    onDone(
      `“${name.trim()}” is a template now: every church sees it in Templates. This presentation is yours to change or delete; the template stays.${left > 0 ? ` ${left} slide${left === 1 ? "" : "s"} (countdowns, videos or text slides) were left out.` : ""}`,
    );
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="make-template-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onDone(null);
      }}
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => e.target === e.currentTarget && !busy && onDone(null)}
      className="dialog-in modal-surface m-auto w-[min(440px,calc(100vw-32px))] overflow-visible p-0"
    >
      <form onSubmit={make} className="design-editor p-5">
        <h2 id="make-template-title" className="text-[15px] leading-snug font-semibold tracking-[-0.01em]">
          Make it a template
        </h2>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">
          Every church will see it in Slides → Templates and can make its own copy. Changing or deleting this presentation afterwards doesn&rsquo;t touch it.
        </p>
        <div className="mt-4 space-y-3.5">
          <label className="block">
            <span className="text-[13px] font-semibold">Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className={INPUT} />
          </label>
          <div>
            <span className="text-[13px] font-semibold">Category</span>
            {categories && !categories.length ? (
              <p className="mt-1.5 text-[13px] text-muted">No categories yet. Add one on the admin site (Slide templates).</p>
            ) : (
              <Dropdown
                ariaLabel="Category"
                value={category}
                onChange={setCategory}
                options={(categories ?? []).map((c) => ({ value: c.id, label: c.name }))}
                placeholder="Loading…"
                className="mt-1.5 h-10 w-full text-sm"
              />
            )}
          </div>
          <label className="block">
            <span className="text-[13px] font-semibold">About its look</span>
            <input value={look} onChange={(e) => setLook(e.target.value)} maxLength={120} placeholder="Black grain, warm and blue glow" className={INPUT} />
          </label>
        </div>
        {error && <p className="mt-3 text-[13px] font-semibold text-negative-ink">{error}</p>}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={() => onDone(null)} disabled={busy} className={`${ANSWER} bg-surface-2 text-ink ring-1 ring-line hover:bg-surface-3`}>
            Cancel
          </button>
          <button type="submit" disabled={busy || !category} className={`${ANSWER} bg-ink text-bg hover:opacity-90`}>
            {busy ? "Making it…" : "Make it a template"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
