import { headers } from "next/headers";
import { planEnded, priceFor, serviceTimeUp } from "@/lib/plans";
import { ForceLight } from "@/components/theme";
import { requireMembership, supabaseServer } from "@/lib/supabase/server";
import { AppHeader } from "./header";
import { OfflineNotice } from "./offline-notice";
import { PlanEnded } from "./plan-ended";
import { SessionWatch } from "./session-watch";
import { UpdateNotice } from "./update-notice";
import { UpgradeProvider } from "./upgrade";

// The church console and its settings are private.
export const metadata = { robots: { index: false, follow: false } };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const m = await requireMembership();
  const supabase = await supabaseServer();
  // A Pro plan past its end (migration 0045): the church is told once a day.
  // And Free's service time (migration 0050): used up before any service
  // running now, the consoles are locked until the church upgrades.
  const [{ data: plan }, { data: time }, head] = await Promise.all([
    supabase.from("church_plans").select("*").eq("church_id", m.churchId).maybeSingle(),
    supabase.rpc("service_time"),
    headers(),
  ]);
  const locked = serviceTimeUp(time, "used_before_open");
  const until = (plan as { plan?: string; paid_until?: string | null } | null)?.paid_until ?? null;
  const endedOn = plan?.plan === "paid" && planEnded(until) ? until : null;
  return (
    <div className="flex min-h-dvh flex-col bg-[#f7f7f6]">
      {/* The app is light only; the theme choice is the website's. */}
      <ForceLight />
      <UpgradeProvider locked={locked} price={priceFor(head.get("x-vercel-ip-country"))}>
        <AppHeader churchName={m.churchName} email={m.email} firstName={m.firstName} lastName={m.lastName} isAdmin={m.role === "admin"} />
        {children}
        <UpdateNotice />
        <OfflineNotice />
        <SessionWatch />
        {/* Locked, the upgrade sheet says it all. */}
        {!locked && <PlanEnded churchId={m.churchId} endedOn={endedOn} isAdmin={m.role === "admin"} />}
      </UpgradeProvider>
    </div>
  );
}
