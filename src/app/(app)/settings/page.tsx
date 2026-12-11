import { getTranslations } from "@/lib/scripture/translations-server";
import { requireMembership, supabaseServer } from "@/lib/supabase/server";
import { Settings, type JoinRequest, type Member } from "./settings";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const m = await requireMembership();
  const supabase = await supabaseServer();
  const isAdmin = m.role === "admin";

  const [{ data: members }, { data: invites }, { data: profile }, translations, { data: planRow }, { data: time }, { data: requests }, { data: platformAdmin }] = await Promise.all([
    supabase.rpc("church_member_list"),
    isAdmin
      ? supabase
          .from("church_invites")
          .select("id, code, role, expires_at")
          .eq("church_id", m.churchId)
          .is("used_at", null)
          .gt("expires_at", new Date().toISOString())
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    supabase.from("profiles").select("first_name, last_name, phone").eq("id", m.userId).maybeSingle(),
    getTranslations(),
    // The plan and when a Pro plan ends (migration 0045; before it, just the plan).
    supabase.from("church_plans").select("*").eq("church_id", m.churchId).maybeSingle(),
    // Service time used (migration 0050; before it, nothing shows).
    supabase.rpc("service_time"),
    // People asking to join (migration 0077; before it, none).
    isAdmin ? supabase.rpc("church_join_requests") : Promise.resolve({ data: [] }),
    // ReedArk's own admins: the templates every church can use (Settings → Templates).
    supabase.rpc("is_platform_admin"),
  ]);
  const row = planRow as { plan?: string; paid_until?: string | null } | null;

  return (
    <Settings
      churchId={m.churchId}
      churchName={m.churchName}
      userId={m.userId}
      isAdmin={isAdmin}
      platformAdmin={platformAdmin === true}
      screenToken={m.screenToken}
      members={(members ?? []) as Member[]}
      profile={{ firstName: profile?.first_name ?? "", lastName: profile?.last_name ?? "", phone: profile?.phone ?? "" }}
      address={m.address}
      invites={(invites ?? []) as { id: string; code: string; role: string; expires_at: string }[]}
      requests={(Array.isArray(requests) ? requests : []) as JoinRequest[]}
      settings={m.settings}
      translations={translations}
      plan={{ paid: row?.plan === "paid", until: row?.paid_until ?? null, usedSeconds: typeof time?.used === "number" ? time.used : null }}
    />
  );
}
