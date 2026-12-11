import { redirect } from "next/navigation";
import { requireMembership, supabaseServer } from "@/lib/supabase/server";
import { TEMPLATE_COLUMNS } from "@/lib/slides/templates";
import { TemplatesAdmin, type DeckChoice } from "./templates-admin";

export const metadata = { title: "Templates" };

// ReedArk's admins only (platform_admins): the slide templates every church
// can start from, made from the admin's own presentations, kept as drafts
// until published. The database allows nobody else to change them (0119).
export default async function TemplatesAdminPage() {
  const m = await requireMembership();
  const supabase = await supabaseServer();
  const { data: admin } = await supabase.rpc("is_platform_admin");
  if (admin !== true) redirect("/settings");

  const [{ data: categories }, { data: templates }, { data: decks }, { data: slides }] = await Promise.all([
    supabase.from("slide_template_categories").select("id, name, position").order("position").order("name"),
    supabase.from("slide_templates").select(TEMPLATE_COLUMNS).order("created_at", { ascending: false }),
    supabase.from("slide_decks").select("id, name, position").eq("church_id", m.churchId).order("position"),
    // How many designed slides each presentation has (only those become a template's).
    supabase.from("slides").select("deck_id, kind").eq("church_id", m.churchId).not("deck_id", "is", null),
  ]);
  const counts = new Map<string, { designed: number; other: number }>();
  for (const s of (slides ?? []) as { deck_id: string; kind: string }[]) {
    const c = counts.get(s.deck_id) ?? { designed: 0, other: 0 };
    if (s.kind === "canvas") c.designed++;
    else c.other++;
    counts.set(s.deck_id, c);
  }
  const choices: DeckChoice[] = ((decks ?? []) as { id: string; name: string }[]).map((d) => ({ id: d.id, name: d.name, ...(counts.get(d.id) ?? { designed: 0, other: 0 }) }));

  return <TemplatesAdmin userId={m.userId} categories={categories ?? []} templates={templates ?? []} decks={choices} />;
}
