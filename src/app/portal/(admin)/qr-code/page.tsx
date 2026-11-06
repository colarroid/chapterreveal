import { cleanDisplay } from "@/lib/display/theme";
import { SITE_URL } from "@/lib/brand";
import { requirePortalAdmin, supabaseServer } from "@/lib/supabase/server";
import { MembersPanel } from "./panel";

export const metadata = { title: "QR code" };

export default async function QrCodePage() {
  const m = await requirePortalAdmin();
  const supabase = await supabaseServer();
  const [{ data: church }, { count }] = await Promise.all([
    supabase.from("churches").select("member_slug").eq("id", m.churchId).maybeSingle(),
    supabase.from("church_followers").select("user_id", { count: "exact", head: true }).eq("church_id", m.churchId),
  ]);
  return (
    <MembersPanel
      churchId={m.churchId}
      churchName={m.churchName}
      screenToken={m.screenToken}
      theme={cleanDisplay(m.settings.display).scripture}
      siteUrl={SITE_URL}
      slug={(church?.member_slug as string | undefined) ?? ""}
      count={count ?? 0}
      isAdmin={m.role === "admin"}
    />
  );
}
