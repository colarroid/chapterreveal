import type { ServiceTime } from "@/lib/plans";
import { requirePortalAdmin, supabaseServer } from "@/lib/supabase/server";
import { Overview } from "./overview";

export const metadata = { title: "Overview" };

// The platform's home: the church's plan, and what's waiting for an admin.
export default async function PortalHomePage() {
  const m = await requirePortalAdmin();
  const supabase = await supabaseServer();
  const count = { count: "exact", head: true } as const;
  const [{ data: plan }, { data: time }, { count: members }, { count: waiting }, { count: published }] = await Promise.all([
    supabase.from("church_plans").select("*").eq("church_id", m.churchId).maybeSingle(),
    supabase.rpc("service_time"),
    supabase.from("church_followers").select("user_id", count).eq("church_id", m.churchId),
    supabase.from("sermon_summaries").select("id", count).eq("church_id", m.churchId).eq("status", "draft"),
    supabase.from("sermon_summaries").select("id", count).eq("church_id", m.churchId).eq("status", "published"),
  ]);
  const row = plan as { plan?: string; paid_until?: string | null } | null;
  return (
    <Overview
      churchName={m.churchName}
      plan={row?.plan === "paid" ? "paid" : "free"}
      until={row?.paid_until ?? null}
      time={time as Partial<ServiceTime> | null}
      waiting={waiting ?? 0}
      published={published ?? 0}
      members={members ?? 0}
    />
  );
}
