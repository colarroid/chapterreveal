import { ThemeToggle } from "@/components/theme";
import { Logo } from "@/components/ui";
import { AskAi } from "./ask-ai";
import { HoverLink } from "./hover-link";
import { PromoBar } from "./promo-bar";
import { PublicHeader } from "./public-header";
import { WhatsappLogo } from "@phosphor-icons/react/dist/ssr";
import { APP_NAME, LEGAL, SOCIAL, WHATSAPP, whatsappLink } from "@/lib/brand";
import { SOLUTION_PAGES } from "@/lib/solution-pages";

/** The public pages' header (components/landing/public-header.tsx). */
export function SiteHeader({ signedIn = false, light = false }: { home?: boolean; signedIn?: boolean; light?: boolean }) {
  return <PublicHeader signedIn={signedIn} light={light} />;
}

const COLUMNS = [
  {
    title: "Product",
    links: [
      { href: "/features", label: "Features" },
      { href: "/your-companion", label: "Sermon summaries" },
      { href: "/pricing", label: "Pricing" },
      { href: "/faq", label: "FAQ" },
      { href: "/about", label: "About" },
      { href: "/blog", label: "Blog" },
      { href: "/videos", label: "Demo videos" },
    ],
  },
  {
    title: "Solutions",
    links: SOLUTION_PAGES,
  },
  {
    title: "Legal",
    links: [
      { href: "/terms", label: "Terms of Use" },
      { href: "/privacy", label: "Privacy Policy" },
    ],
  },
  {
    title: "Contact",
    links: [
      { href: "/contact", label: "Contact us" },
      { href: `mailto:${LEGAL.contactEmail}`, label: LEGAL.contactEmail },
      { href: `mailto:${LEGAL.supportEmail}`, label: LEGAL.supportEmail },
    ],
  },
];

/**
 * The public pages' footer, laid out after parloa.com's: on a 12-column
 * grid, the logo and a line about ReedArk on the left (four columns) with the
 * copyright at the foot; on the right (eight), "Ask your AI" with its
 * buttons, then the links in columns, small and light. Spacing as Parloa's:
 * 82 px above, 43 below, links 32 px apart (trimmed text, 23 px gaps).
 */
// `home` is still passed by the home page; nothing in the footer depends on it now.
export function SiteFooter({}: { home?: boolean }) {
  return (
    <footer className="bg-bg">
      <div className="mx-auto grid max-w-[80rem] gap-12 px-5 pt-[82px] pb-[43px] sm:px-12 lg:grid-cols-12 lg:gap-x-5">
        <div className="flex flex-col lg:col-span-4">
          <Logo variant="header" className="h-[20.4px]" />
          {/* data-nosnippet: the same line on every page, and Google was showing it
              as Pricing's and the companion page's description instead of their own. */}
          <p data-nosnippet className="mt-6 max-w-xs type-small text-muted">
            {APP_NAME} listens to the sermon and the singing, and puts scripture and song lyrics on your projector and livestream. Start free; upgrade when
            your church needs more.
          </p>
          {/* A quick word with the team. */}
          {WHATSAPP && (
            <a
              href={whatsappLink()}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex w-fit items-center gap-2.5 rounded-full bg-surface py-1.5 pr-4 pl-1.5 text-sm leading-none font-medium text-ink transition-colors duration-[var(--speed-md)] hover:bg-surface-2"
            >
              <span className="grid h-7 w-7 place-items-center rounded-full bg-[#25d366] text-white">
                <WhatsappLogo size={17} weight="fill" aria-hidden />
              </span>
              Chat on WhatsApp
            </a>
          )}
          {/* Light or dark for the whole site, beside the copyright line. */}
          <div className="mt-12 flex items-center gap-4 lg:mt-auto">
            <p className="type-caption text-muted">
              © {new Date().getFullYear()} {LEGAL.operator}. All rights reserved.
            </p>
            <ThemeToggle />
          </div>
        </div>
        <div className="lg:col-span-8">
          <AskAi />
          <nav aria-label="Footer" className="mt-14 grid grid-cols-2 gap-x-5 gap-y-[42px] sm:grid-cols-4 lg:mt-[100px]">
            {COLUMNS.map((c) => (
              <div key={c.title}>
                <h2 className="text-sm font-medium [text-box:cap_alphabetic]">{c.title}</h2>
                <ul className="mt-[39px] space-y-[23px]">
                  {c.links.map((l) => (
                    <li key={l.href}>
                      <HoverLink href={l.href} className="block w-fit type-caption wrap-anywhere text-muted transition-colors duration-[var(--speed-sm)] hover:text-ink">
                        {l.label}
                      </HoverLink>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
          {/* The official profiles (SOCIAL in lib/brand.ts), after parloa.com's:
              a row of plain links 71 px under the columns, 15 px apart. */}
          <div className="mt-[71px] flex flex-wrap gap-x-[15px] gap-y-3">
            {SOCIAL.map((s) => (
              <a
                key={s.url}
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-base leading-normal font-light transition-colors duration-[var(--speed-sm)] [text-box:cap_alphabetic] hover:text-accent"
              >
                {s.name}
              </a>
            ))}
          </div>
        </div>
      </div>
      {/* The current offer, along the bottom of every public page. */}
      <PromoBar />
    </footer>
  );
}
