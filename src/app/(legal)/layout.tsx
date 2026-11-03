import { SiteFooter } from "@/components/landing/site-chrome";
import { Logo } from "@/components/ui";

// Terms of Use and Privacy Policy: plain reading pages, open to everyone, in
// the site's type and with its footer.
export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="mx-auto flex w-full max-w-3xl items-center gap-3 px-5 py-6">
        <Logo variant="header" className="h-[18.7px]" />
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 pt-12 pb-24 sm:pt-16">{children}</main>
      <div className="border-t border-line">
        <SiteFooter />
      </div>
    </div>
  );
}
