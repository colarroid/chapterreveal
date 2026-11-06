import { ArrowRight, ClipboardCheck, Smartphone, type LucideIcon } from "lucide-react";
import { portalUrl } from "@/lib/portal";

// Already with us? Two ways in, after uber.com's sustainability page: outlined
// cards with a large icon, a bold line and an arrow. Members read on the main
// site; pastors and admins review on their own platform.

const CARDS: { href: string; icon: LucideIcon; title: string }[] = [
  { href: "/login", icon: Smartphone, title: "Already a member? Log in to read your church's sermons" },
  { href: portalUrl("/login"), icon: ClipboardCheck, title: "Pastor or church admin? Log in to review sermons" },
];

export function LoginCards() {
  return (
    <section aria-label="Log in" className="mx-auto max-w-[80rem] px-5 pb-24 sm:px-12 sm:pb-32">
      <ul className="grid gap-5 lg:grid-cols-2 lg:gap-9">
        {CARDS.map(({ href, icon: Icon, title }) => (
          <li key={href}>
            <a href={href} className="group flex min-h-[9rem] items-center gap-5 border border-line-strong/60 p-5 transition-colors hover:border-ink sm:min-h-[12.5rem] sm:gap-8 sm:p-6">
              <span className="grid w-14 shrink-0 place-items-center sm:w-[7.5rem]">
                <Icon strokeWidth={2.25} className="h-12 w-12 sm:h-[4.5rem] sm:w-[4.5rem]" aria-hidden />
              </span>
              <span className="min-w-0 flex-1 text-[19px] leading-[1.3] font-semibold sm:text-2xl">{title}</span>
              <ArrowRight size={24} strokeWidth={2} className="shrink-0 transition-transform duration-[var(--speed-md)] group-hover:translate-x-1" aria-hidden />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
