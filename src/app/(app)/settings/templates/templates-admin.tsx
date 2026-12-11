"use client";

// Settings → Templates, for ReedArk's admins: the slide templates every
// church can start from (Slides → Templates). A template is made from one of
// the admin's own presentations (its designed slides), kept as a draft until
// published, and can be renamed, moved to another category, given the slides
// of a presentation again, unpublished or deleted. Churches that already used
// it keep their copies as they are.

import { ArrowLeft, Eye, EyeOff, LayoutTemplate, Pencil, Plus, Tags, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { confirmDialog } from "@/components/confirm";
import { Dropdown } from "@/components/dropdown";
import { Button, Chip, Field, Notice } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { categoryId, cleanTemplate, templateFiles, TEMPLATE_COLUMNS, type SlideTemplate, type TemplateCategory } from "@/lib/slides/templates";
import { TemplateSlides } from "../../(consoles)/slides/templates-tab";

/** One of the admin's presentations, and how many of its slides are designed (only those go into a template). */
export interface DeckChoice {
  id: string;
  name: string;
  designed: number;
  other: number;
}

type Msg = { tone: "ok" | "error"; text: string } | null;

/** A presentation's designed slides as a template's: [{ title, canvas }], or why there are none. */
async function slidesOf(deckId: string): Promise<{ title: string; canvas: unknown }[] | string> {
  const { data, error } = await supabaseBrowser().from("slides").select("title, kind, canvas, position").eq("deck_id", deckId).eq("kind", "canvas").order("position");
  if (error) return error.message;
  const slides = ((data ?? []) as { title: string | null; canvas: unknown }[]).filter((s) => s.canvas).map((s) => ({ title: (s.title ?? "").slice(0, 120), canvas: s.canvas }));
  return slides.length ? slides.slice(0, 40) : "That presentation has no designed slides. Templates are made from designed slides only.";
}

const deckLabel = (d: DeckChoice) => `${d.name} · ${d.designed} designed slide${d.designed === 1 ? "" : "s"}${d.other ? ` (${d.other} other${d.other === 1 ? "" : "s"} left out)` : ""}`;

export function TemplatesAdmin({
  userId,
  categories: initialCategories,
  templates: initialTemplates,
  decks,
}: {
  userId: string;
  categories: TemplateCategory[];
  templates: unknown[];
  decks: DeckChoice[];
}) {
  const [categories, setCategories] = useState(initialCategories);
  const [templates, setTemplates] = useState<SlideTemplate[]>(() => initialTemplates.flatMap((r) => cleanTemplate(r) ?? []));
  const [msg, setMsg] = useState<Msg>(null);
  const usable = decks.filter((d) => d.designed > 0);
  const categoryOptions = categories.map((c) => ({ value: c.id, label: c.name }));
  const deckOptions = usable.map((d) => ({ value: d.id, label: deckLabel(d) }));
  const nameOf = (id: string) => categories.find((c) => c.id === id)?.name ?? id;

  const supabase = supabaseBrowser();
  const save = (t: SlideTemplate) => setTemplates((list) => (list.some((x) => x.id === t.id) ? list.map((x) => (x.id === t.id ? t : x)) : [t, ...list]));

  return (
    <main className="design-editor mx-auto w-full max-w-6xl px-4 py-8">
      <Link href="/settings" className="touch-hit inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={15} /> Settings
      </Link>
      <div className="mt-2">
        <h1 className="text-lg font-medium tracking-[-0.02em]">Templates</h1>
        <p className="mt-0.5 text-sm text-muted">Designed presentations every church can start from, in Slides → Templates. Only ReedArk admins see this page.</p>
      </div>
      {msg && (
        <div className="mt-5">
          <Notice tone={msg.tone}>{msg.text}</Notice>
        </div>
      )}
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <TemplateList
          templates={templates}
          categoryName={nameOf}
          categoryOptions={categoryOptions}
          deckOptions={deckOptions}
          onSaved={save}
          onDeleted={(id) => setTemplates((list) => list.filter((t) => t.id !== id))}
          setMsg={setMsg}
        />
        <div className="space-y-6">
          <NewTemplate userId={userId} categoryOptions={categoryOptions} deckOptions={deckOptions} hasDecks={decks.length > 0} onMade={save} setMsg={setMsg} />
          <Categories categories={categories} inUse={(id) => templates.some((t) => t.category_id === id)} onChange={setCategories} supabase={supabase} setMsg={setMsg} />
        </div>
      </div>
    </main>
  );
}

function Card({ icon: Icon, title, description, children }: { icon: typeof Plus; title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="card p-5">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-2 text-ink">
          <Icon size={16} />
        </span>
        <div className="min-w-0">
          <h2 className="font-semibold leading-tight">{title}</h2>
          {description && <p className="mt-0.5 text-sm leading-snug text-muted">{description}</p>}
        </div>
      </div>
      <div className="mt-5 space-y-4">{children}</div>
    </section>
  );
}

/** Its label above a dropdown, as Field has. */
function Labelled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <span className="text-sm font-bold">{label}</span>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

function NewTemplate({
  userId,
  categoryOptions,
  deckOptions,
  hasDecks,
  onMade,
  setMsg,
}: {
  userId: string;
  categoryOptions: { value: string; label: string }[];
  deckOptions: { value: string; label: string }[];
  hasDecks: boolean;
  onMade: (t: SlideTemplate) => void;
  setMsg: (m: Msg) => void;
}) {
  const [deck, setDeck] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState(categoryOptions[0]?.value ?? "");
  const [look, setLook] = useState("");
  const [busy, setBusy] = useState(false);

  async function make(e: React.FormEvent) {
    e.preventDefault();
    if (!deck || !name.trim() || !category) return setMsg({ tone: "error", text: "Choose a presentation and a category, and give the template a name." });
    setBusy(true);
    setMsg(null);
    const slides = await slidesOf(deck);
    if (typeof slides === "string") {
      setBusy(false);
      return setMsg({ tone: "error", text: slides });
    }
    const { data, error } = await supabaseBrowser()
      .from("slide_templates")
      .insert({ category_id: category, name: name.trim().slice(0, 60), look: look.trim().slice(0, 120), slides, files: templateFiles(slides), published: false, created_by: userId })
      .select(TEMPLATE_COLUMNS)
      .single();
    setBusy(false);
    const made = cleanTemplate(data);
    if (error || !made) return setMsg({ tone: "error", text: error?.message ?? "Couldn't make the template." });
    onMade(made);
    setDeck("");
    setName("");
    setLook("");
    setMsg({ tone: "ok", text: `“${made.name}” is saved as a draft. Publish it when it's ready.` });
  }

  return (
    <Card icon={Plus} title="New template" description="From one of your presentations: design it in Slides first. It stays a draft until you publish it.">
      {!hasDecks ? (
        <p className="text-sm text-muted">Make a presentation in Slides first, then come back.</p>
      ) : !deckOptions.length ? (
        <p className="text-sm text-muted">None of your presentations has designed slides yet. Templates are made from designed slides.</p>
      ) : (
        <form onSubmit={make} className="space-y-4">
          <Labelled label="Presentation">
            <Dropdown ariaLabel="Presentation" value={deck} onChange={setDeck} options={deckOptions} placeholder="Choose one" className="h-11 w-full" />
          </Labelled>
          <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Night" />
          <Labelled label="Category">
            <Dropdown ariaLabel="Category" value={category} onChange={setCategory} options={categoryOptions} placeholder="Choose one" className="h-11 w-full" />
          </Labelled>
          <Field label="About its look" hint="A short line under its name." value={look} onChange={(e) => setLook(e.target.value)} maxLength={120} placeholder="Black grain, warm and blue glow" />
          <Button type="submit" loading={busy} className="w-full">
            Save as a draft
          </Button>
        </form>
      )}
    </Card>
  );
}

function Categories({
  categories,
  inUse,
  onChange,
  supabase,
  setMsg,
}: {
  categories: TemplateCategory[];
  inUse: (id: string) => boolean;
  onChange: (c: TemplateCategory[]) => void;
  supabase: ReturnType<typeof supabaseBrowser>;
  setMsg: (m: Msg) => void;
}) {
  const [adding, setAdding] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const name = adding.trim();
    if (!name) return;
    const id = categoryId(name);
    if (categories.some((c) => c.id === id || c.name.toLowerCase() === name.toLowerCase())) return setMsg({ tone: "error", text: `There's a “${name}” category already.` });
    setBusy(true);
    const position = categories.length ? Math.max(...categories.map((c) => c.position)) + 1 : 0;
    const { error } = await supabase.from("slide_template_categories").insert({ id, name: name.slice(0, 40), position });
    setBusy(false);
    if (error) return setMsg({ tone: "error", text: error.message });
    onChange([...categories, { id, name: name.slice(0, 40), position }]);
    setAdding("");
    setMsg({ tone: "ok", text: `“${name}” added. Churches see it once a published template is in it.` });
  }

  async function rename() {
    if (!editing?.name.trim()) return;
    setBusy(true);
    const { error } = await supabase
      .from("slide_template_categories")
      .update({ name: editing.name.trim().slice(0, 40) })
      .eq("id", editing.id);
    setBusy(false);
    if (error) return setMsg({ tone: "error", text: error.message });
    onChange(categories.map((c) => (c.id === editing.id ? { ...c, name: editing.name.trim().slice(0, 40) } : c)));
    setEditing(null);
  }

  async function remove(c: TemplateCategory) {
    if (inUse(c.id)) return setMsg({ tone: "error", text: `Move or delete the templates in “${c.name}” first.` });
    if (!(await confirmDialog({ title: `Delete “${c.name}”?`, confirmLabel: "Delete", danger: true }))) return;
    const { error } = await supabase.from("slide_template_categories").delete().eq("id", c.id);
    if (error) return setMsg({ tone: "error", text: error.message });
    onChange(categories.filter((x) => x.id !== c.id));
  }

  return (
    <Card icon={Tags} title="Categories" description="How churches find templates: Latest shows every one, then each category.">
      <ul className="divide-y divide-line">
        {categories.map((c) => (
          <li key={c.id} className="flex items-center gap-2 py-2">
            {editing?.id === c.id ? (
              <>
                <input
                  autoFocus
                  value={editing.name}
                  maxLength={40}
                  onChange={(e) => setEditing({ id: c.id, name: e.target.value })}
                  onKeyDown={(e) => (e.key === "Enter" ? void rename() : e.key === "Escape" && setEditing(null))}
                  aria-label="Category name"
                  className="inset-field min-w-0 flex-1 rounded-md bg-bg px-3 py-2 text-sm"
                />
                <Button size="sm" onClick={() => void rename()} loading={busy}>
                  Save
                </Button>
              </>
            ) : (
              <>
                <span className="min-w-0 flex-1 truncate text-sm">{c.name}</span>
                <button
                  type="button"
                  onClick={() => setEditing({ id: c.id, name: c.name })}
                  className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-ink"
                  aria-label={`Rename ${c.name}`}
                >
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => void remove(c)}
                  className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-negative-ink"
                  aria-label={`Delete ${c.name}`}
                >
                  <Trash2 size={14} />
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="flex gap-2">
        <input
          value={adding}
          onChange={(e) => setAdding(e.target.value)}
          maxLength={40}
          placeholder="New category, like Offering"
          aria-label="New category"
          className="inset-field min-w-0 flex-1 rounded-md bg-bg px-3 py-2 text-sm placeholder:text-faint"
        />
        <Button size="sm" type="submit" variant="secondary" loading={busy} disabled={!adding.trim()}>
          Add
        </Button>
      </form>
    </Card>
  );
}

function TemplateList({
  templates,
  categoryName,
  categoryOptions,
  deckOptions,
  onSaved,
  onDeleted,
  setMsg,
}: {
  templates: SlideTemplate[];
  categoryName: (id: string) => string;
  categoryOptions: { value: string; label: string }[];
  deckOptions: { value: string; label: string }[];
  onSaved: (t: SlideTemplate) => void;
  onDeleted: (id: string) => void;
  setMsg: (m: Msg) => void;
}) {
  const published = useMemo(() => templates.filter((t) => t.published).length, [templates]);
  return (
    <Card
      icon={LayoutTemplate}
      title="Templates"
      description={`${published} published, ${templates.length - published} draft${templates.length - published === 1 ? "" : "s"}. Newest first, as churches see them. Changes reach churches that use a template from now on; copies already made stay as they are.`}
    >
      {templates.length ? (
        <ul className="space-y-4">
          {templates.map((t) => (
            <TemplateRow
              key={t.id}
              template={t}
              categoryName={categoryName(t.category_id)}
              categoryOptions={categoryOptions}
              deckOptions={deckOptions}
              onSaved={onSaved}
              onDeleted={onDeleted}
              setMsg={setMsg}
            />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">No templates yet. Make one from a presentation.</p>
      )}
    </Card>
  );
}

function TemplateRow({
  template: t,
  categoryName,
  categoryOptions,
  deckOptions,
  onSaved,
  onDeleted,
  setMsg,
}: {
  template: SlideTemplate;
  categoryName: string;
  categoryOptions: { value: string; label: string }[];
  deckOptions: { value: string; label: string }[];
  onSaved: (t: SlideTemplate) => void;
  onDeleted: (id: string) => void;
  setMsg: (m: Msg) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(t.name);
  const [category, setCategory] = useState(t.category_id);
  const [look, setLook] = useState(t.look);
  /** A presentation whose designed slides replace the template's; none: they stay. */
  const [deck, setDeck] = useState("");
  const [busy, setBusy] = useState(false);

  async function update(change: Record<string, unknown>, ok: string) {
    setBusy(true);
    setMsg(null);
    const { data, error } = await supabaseBrowser()
      .from("slide_templates")
      .update({ ...change, updated_at: new Date().toISOString() })
      .eq("id", t.id)
      .select(TEMPLATE_COLUMNS)
      .single();
    setBusy(false);
    const saved = cleanTemplate(data);
    if (error || !saved) return (setMsg({ tone: "error", text: error?.message ?? "Couldn't save the template." }), false);
    onSaved(saved);
    setMsg({ tone: "ok", text: ok });
    return true;
  }

  async function saveEdits() {
    if (!name.trim()) return setMsg({ tone: "error", text: "Give the template a name." });
    const change: Record<string, unknown> = { name: name.trim().slice(0, 60), category_id: category, look: look.trim().slice(0, 120) };
    if (deck) {
      const slides = await slidesOf(deck);
      if (typeof slides === "string") return setMsg({ tone: "error", text: slides });
      change.slides = slides;
      change.files = templateFiles(slides);
    }
    if (await update(change, `“${name.trim()}” saved.`)) {
      setEditing(false);
      setDeck("");
    }
  }

  async function togglePublished() {
    if (t.published && !(await confirmDialog({ title: `Unpublish “${t.name}”?`, body: "Churches stop seeing it in Templates. Presentations already made from it stay.", confirmLabel: "Unpublish" })))
      return;
    await update({ published: !t.published }, t.published ? `“${t.name}” is a draft again.` : `“${t.name}” is published: every church can use it now.`);
  }

  async function remove() {
    if (!(await confirmDialog({ title: `Delete “${t.name}”?`, body: "It's gone from Templates for good. Presentations churches already made from it stay.", confirmLabel: "Delete", danger: true })))
      return;
    const { error } = await supabaseBrowser().from("slide_templates").delete().eq("id", t.id);
    if (error) return setMsg({ tone: "error", text: error.message });
    onDeleted(t.id);
    setMsg({ tone: "ok", text: `“${t.name}” deleted.` });
  }

  return (
    <li className="rounded-xl bg-bg p-3 ring-1 ring-line">
      <TemplateSlides template={t} />
      {editing ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
          <Labelled label="Category">
            <Dropdown ariaLabel="Category" value={category} onChange={setCategory} options={categoryOptions} className="h-11 w-full" />
          </Labelled>
          <Field label="About its look" value={look} onChange={(e) => setLook(e.target.value)} maxLength={120} />
          <Labelled label="Slides">
            <Dropdown
              ariaLabel="Slides"
              value={deck}
              onChange={setDeck}
              options={[{ value: "", label: "Keep these slides" }, ...deckOptions.map((d) => ({ value: d.value, label: `From ${d.label}` }))]}
              className="h-11 w-full"
            />
          </Labelled>
          <div className="flex gap-2 sm:col-span-2">
            <Button size="sm" onClick={() => void saveEdits()} loading={busy}>
              Save
            </Button>
            <Button size="sm" variant="ghost" onClick={() => (setEditing(false), setName(t.name), setCategory(t.category_id), setLook(t.look), setDeck(""))}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-sm font-bold">
              <span className="truncate">{t.name}</span>
              <Chip tone={t.published ? "ok" : "neutral"}>{t.published ? "Published" : "Draft"}</Chip>
            </p>
            <p className="truncate text-xs text-muted">
              {categoryName} · {t.slides.length} slide{t.slides.length === 1 ? "" : "s"}
              {t.look ? ` · ${t.look}` : ""}
            </p>
          </div>
          <Button size="sm" variant={t.published ? "secondary" : "primary"} onClick={() => void togglePublished()} loading={busy}>
            {t.published ? <EyeOff size={14} /> : <Eye size={14} />} {t.published ? "Unpublish" : "Publish"}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
            <Pencil size={14} /> Edit
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void remove()} aria-label={`Delete ${t.name}`}>
            <Trash2 size={14} />
          </Button>
        </div>
      )}
    </li>
  );
}
