import { ForceLight } from "@/components/theme";
import { Logo } from "@/components/ui";
import { requirePortalAdmin } from "@/lib/supabase/server";
import { LaunchConsole } from "./launch-console";
import { PortalNav } from "./nav";

export const metadata = { title: { default: "Church admin", template: "%s · ReedArk" }, robots: { index: false, follow: false } };

// The church's admin platform: church.reedark.com, for its admins only.
export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const m = await requirePortalAdmin();
  return (
    <div className="flex min-h-dvh flex-col bg-[#f7f7f6]">
      <ForceLight />
      <header className="border-b border-line bg-bg">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-4 px-4">
          <Logo href="/" variant="header" className="h-[20.4px]" />
          <p className="hidden min-w-0 truncate text-sm text-muted sm:block">{m.churchName}</p>
          <div className="ml-auto flex shrink-0 items-center gap-3">
            <LaunchConsole />
            <a href="/auth/signout" className="text-sm text-muted hover:text-ink">
              Sign out
            </a>
          </div>
        </div>
        <PortalNav />
      </header>
      {children}
    </div>
  );
}
