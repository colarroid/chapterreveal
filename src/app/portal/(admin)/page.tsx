import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Chip } from "@/components/ui";
import { formatServiceTime, planEnded, planName, type Plan, type ServiceTime } from "@/lib/plans";
import { requirePortalAdmin, supabaseServer } from "@/lib/supabase/server";

export const metadata = { title: "Overview" };

const longDate = (at: string) => new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

function PlanSection({ plan, until, time }: { plan: Plan; until: string | null; time: Partial<ServiceTime> | null }) {
  const ended = plan === "paid" && planEnded(until);
  const left = typeof time?.limit === "number" && typeof time.used === "number" ? time.limit - time.used : null;
  return (
    <section aria-label="Your plan" className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="min-w-0 flex-1 font-bold">Your plan</h2>
        <Chip tone={ended ? "warn" : "ok"}>{ended ? "Ended" : "Active"}</Chip>
      </div>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-muted">Plan</dt>
          <dd className="mt-0.5 text-lg font-bold">{planName(plan)}</dd>
        </div>
        {plan === "paid" ? (
          <div>
            <dt className="text-sm text-muted">{ended ? "Ended on" : "Expires on"}</dt>
            <dd className="mt-0.5 text-lg font-bold">{until ? longDate(until) : "No expiry date"}</dd>
          </div>
        ) : (
          <div>
            <dt className="text-sm text-muted">Service time left</dt>
            <dd className="mt-0.5 text-lg font-bold">{left === null ? "Not available" : formatServiceTime(left)}</dd>
          </div>
        )}
      </dl>
      {(plan !== "paid" || ended) && (
        <a href="/pricing?billing=yearly" className="mt-4 inline-block text-sm font-semibold underline underline-offset-4">
          See pricing
        </a>
      )}
    </section>
  );
}

function Stat({ href, label, value, note }: { href: string; label: string; value: number; note: string }) {
  return (
    <Link href={href} className="card group flex items-center gap-3 p-5 transition hover:bg-surface-2">
      <div className="min-w-0 flex-1">
        <p className="text-sm text-muted">{label}</p>
        <p className="mt-0.5 text-2xl font-bold tabular-nums">{value.toLocaleString()}</p>
        <p className="mt-0.5 truncate text-xs text-muted">{note}</p>
      </div>
      <ChevronRight size={18} className="shrink-0 text-faint" />
    </Link>
  );
}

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
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
      <h1 className="text-2xl font-bold">{m.churchName}</h1>
      <div className="mt-6 space-y-4">
        <PlanSection plan={row?.plan === "paid" ? "paid" : "free"} until={row?.paid_until ?? null} time={time as Partial<ServiceTime> | null} />
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat href="/sermons" label="Waiting for approval" value={waiting ?? 0} note="Sermons to check and publish" />
          <Stat href="/sermons" label="Published" value={published ?? 0} note="Sermons your members can read" />
          <Stat href="/members" label="Members" value={members ?? 0} note="People who joined your church" />
        </div>
      </div>
    </main>
  );
}
