import { headers } from "next/headers";
import { planEnded, priceFor, serviceTimeUp } from "@/lib/plans";
import { ForceDark } from "@/components/theme";
import { requireMembership, supabaseServer } from "@/lib/supabase/server";
import { AppSidebar } from "./header";
import { BackgroundTasksPill } from "./background-tasks-pill";
import { NoticeDock } from "@/components/notice-dock";
import { InviteTeam } from "./invite-team";
import { OfflineNotice } from "./offline-notice";
import { ErrorReports } from "./error-reports";
import { PlanEnded } from "./plan-ended";
import { SessionWatch } from "./session-watch";
import { KeepCurrent } from "./keep-current";
import { UpgradeProvider } from "./upgrade";

// The church console and its settings are private.
export const metadata = { robots: { index: false, follow: false } };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const m = await requireMembership();
  const supabase = await supabaseServer();
  // A Pro plan past its end (migration 0045): the church is told once a day.
  // And Free's service time (migration 0050): used up before any service
  // running now, the consoles are locked until the church upgrades.
  const [{ data: plan }, { data: time }, head, { data: team }] = await Promise.all([
    supabase.from("church_plans").select("*").eq("church_id", m.churchId).maybeSingle(),
    supabase.rpc("service_time"),
    headers(),
    // How many are on the team, for nudging a lone admin to invite the rest.
    m.role === "admin" ? supabase.rpc("church_member_list") : Promise.resolve({ data: null }),
  ]);
  const locked = serviceTimeUp(time, "used_before_open");
  const until = (plan as { plan?: string; paid_until?: string | null } | null)?.paid_until ?? null;
  const endedOn = plan?.plan === "paid" && planEnded(until) ? until : null;
  return (
    <div className="console-dark flex min-h-dvh flex-col bg-[var(--page)] text-ink">
      {/* The app is dark (after taskwright.framer.website's dashboard), whatever the website's theme. */}
      <ForceDark />
      <UpgradeProvider locked={locked} price={priceFor(head.get("x-vercel-ip-country"))}>
        {/* The bar down the left side, the page beside it. */}
        <div className="flex flex-1">
          <AppSidebar churchName={m.churchName} email={m.email} firstName={m.firstName} lastName={m.lastName} isAdmin={m.role === "admin"} />
          <div className="flex min-w-0 flex-1 flex-col">{children}</div>
        </div>
        {/* The notices' one place at the bottom: stacked, never over one another. */}
        <NoticeDock />
        {/* Imports and uploads carrying on out of sight. */}
        <BackgroundTasksPill />
        <KeepCurrent />
        <OfflineNotice />
        <SessionWatch />
        <ErrorReports />
        {Array.isArray(team) && team.length < 2 && <InviteTeam churchId={m.churchId} />}
        {/* Locked, the upgrade sheet says it all. */}
        {!locked && <PlanEnded churchId={m.churchId} endedOn={endedOn} isAdmin={m.role === "admin"} />}
      </UpgradeProvider>
    </div>
  );
}
