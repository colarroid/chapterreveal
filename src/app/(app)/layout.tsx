import { planEnded } from "@/lib/plans";
import { requireMembership, supabaseServer } from "@/lib/supabase/server";
import { AppHeader } from "./header";
import { OfflineNotice } from "./offline-notice";
import { PlanEnded } from "./plan-ended";
import { UpdateNotice } from "./update-notice";

// The church console and its settings are private.
export const metadata = { robots: { index: false, follow: false } };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const m = await requireMembership();
  // A Paid plan past its end (migration 0045): the church is told once a day.
  const { data: plan } = await (await supabaseServer()).from("church_plans").select("*").eq("church_id", m.churchId).maybeSingle();
  const until = (plan as { plan?: string; paid_until?: string | null } | null)?.paid_until ?? null;
  const endedOn = plan?.plan === "paid" && planEnded(until) ? until : null;
  return (
    <div className="flex min-h-dvh flex-col bg-[#f7f7f6]">
      <AppHeader churchName={m.churchName} email={m.email} firstName={m.firstName} lastName={m.lastName} />
      {children}
      <UpdateNotice />
      <OfflineNotice />
      <PlanEnded churchId={m.churchId} endedOn={endedOn} isAdmin={m.role === "admin"} />
    </div>
  );
}
