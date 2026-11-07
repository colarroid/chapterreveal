import { ForceLight } from "@/components/theme";
import { requirePortalAdmin } from "@/lib/supabase/server";
import { PortalShell } from "./shell";

export const metadata = { title: { default: "Church admin", template: "%s · ReedArk" }, robots: { index: false, follow: false } };

// The church's admin platform: church.reedark.com, for its admins only.
export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const m = await requirePortalAdmin();
  return (
    <div className="portal min-h-dvh bg-bg text-ink">
      <ForceLight />
      <PortalShell churchName={m.churchName}>{children}</PortalShell>
    </div>
  );
}
