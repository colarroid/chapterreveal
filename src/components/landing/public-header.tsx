"use client";

import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { onApp } from "@/lib/app-host";
import { MENU_IMAGE } from "@/lib/blog";
import { APP_NAME } from "@/lib/brand";
import { LinkPending } from "./link-pending";
import { HoverLink } from "./hover-link";
import { useSignedIn } from "./start-link";
import { BrandLogo } from "@/components/brand-logo";

// The public pages' header, laid out after parloa.com's: a full-width bar
// 64 px tall. At the top of the page it's see-through, in white, over the
// dark hero. Once the page moves it turns solid in the page colour, tucks
// away while scrolling down and slides back on the way up. Links are small
// and light, turn green on hover, and a thin divider sets the sign-in side
// apart. On phones: the logo, Log in and a menu button for a drawer.
//
// Features and Resources open panels under their links, after parloa.com's.
// Features is laid out like its Platform menu: a title row with a ball, then
// boxes with a small label, a title and a list, split by thin lines. Resources
// is a small label over its links, and a picture card for the latest blog post.
// They open on hover or click, and close on leaving, a click elsewhere or Escape.
// While one is open the bar is solid, so its links can be read over any page.

const LINKS = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/pricing", label: "Pricing" },
  { href: "/contact", label: "Contact" },
];

const FEATURES = {
  overview: { href: "/features", label: "Features overview" },
  boxes: [
    { href: "/features", label: "All features", title: "Projections", items: ["Scriptures", "Song lyrics", "Slides"] },
    { href: "/your-companion", label: "Sermon Summary", title: "Companion", items: ["Members Signup", "Sermon summary", "AI Chat"] },
  ],
};

/** Resources: one group for now, under its label. */
const RESOURCES = {
  label: "Knowledge hub",
  links: [
    { href: "/blog", label: "Blog & articles" },
    { href: "/videos", label: "Demo videos" },
    { href: "/faq", label: "FAQ" },
  ],
};

/** The menu's card: the blog. (Posts live in the database now, and the menu is drawn in the browser.) */
const LATEST = { href: "/blog", title: "Blog & articles", line: "Guides and news for church media teams." };

/** `light`: the page starts on white (no dark hero), so the bar's words are dark from the top. */
/** `signedIn` from the server where a page knows it (pricing); otherwise checked in the browser. */
export function PublicHeader({ signedIn: known = false, light = false }: { signedIn?: boolean; light?: boolean }) {
  const checked = useSignedIn();
  const signedIn = known || checked;
  const [top, setTop] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState<"features" | "resources" | null>(null);
  /** The panels' pictures, only once someone has gone to open one. */
  const [pictures, setPictures] = useState(false);
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);
  // A short grace period, so moving from the link down to the panel doesn't close it.
  const showMenu = (which: "features" | "resources") => {
    clearTimeout(closing.current);
    setPictures(true);
    setMenu(which);
  };
  const hideMenu = () => {
    clearTimeout(closing.current);
    closing.current = setTimeout(() => setMenu(null), 120);
  };

  useEffect(() => {
    if (!menu) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setMenu(null);
    // A click anywhere outside the link and the panel closes it too.
    const away = (e: PointerEvent) => {
      if (!(e.target as Element).closest?.("#features-menu, #resources-menu, [aria-controls='features-menu'], [aria-controls='resources-menu']")) setMenu(null);
    };
    window.addEventListener("keydown", key);
    window.addEventListener("pointerdown", away);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("pointerdown", away);
    };
  }, [menu]);

  useEffect(() => {
    let last = window.scrollY;
    const on = () => {
      const y = window.scrollY;
      setTop(y < 8);
      if (Math.abs(y - last) < 6) return;
      setHidden(y > last && y > 160);
      last = y;
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  // The drawer closes on Escape, and the page behind it doesn't scroll.
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", key);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", key);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  // See-through at the top; white words only over a dark hero. Solid with a panel open.
  const bare = top && !open && !menu;
  const clear = bare && !light;
  const hover = clear ? "hover:text-[#1ed760]" : "hover:text-accent";
  const ease = { transitionDuration: "var(--speed-md)", transitionTimingFunction: "var(--ease-soft)" };

  return (
    <header
      // Tabbing into it brings it back.
      onFocusCapture={() => setHidden(false)}
      className={`fixed inset-x-0 top-0 z-50 transition-[background-color,color,translate,box-shadow] motion-reduce:transition-none ${
        bare ? (clear ? "bg-transparent text-white" : "bg-transparent text-ink") : "bg-bg text-ink shadow-[0_1px_0_var(--line)]"
      }`}
      style={{ ...ease, translate: hidden && !open ? "0 -100%" : "0 0" }}
    >
      <nav className="mx-auto flex h-16 max-w-[80rem] items-center justify-between px-5 sm:px-12">
        <HoverLink href="/" aria-label={`${APP_NAME} home`} className="inline-flex shrink-0 items-center" onClick={() => setOpen(false)}>
          {/* The name takes the header's text colour: white over the hero, ink on the bar. */}
          <BrandLogo className="h-[20.4px]" animate />
        </HoverLink>

        <div className="flex items-center gap-[30px]">
          {/* The page links, with the divider after them. */}
          <ul className="relative hidden items-center gap-8 pr-8 lg:flex">
            <li className="relative" onMouseEnter={() => showMenu("features")} onMouseLeave={hideMenu}>
              <button
                type="button"
                aria-expanded={menu === "features"}
                aria-controls="features-menu"
                onClick={() => (menu === "features" ? setMenu(null) : showMenu("features"))}
                className={`flex h-16 items-center text-[13px] font-light transition-colors ${hover} ${menu === "features" ? "text-accent" : ""}`}
                style={ease}
              >
                Features
              </button>
              {/* The panel, after parloa.com's Platform menu: 10 px under the bar, the gap bridged so the mouse can cross it. */}
              <div
                id="features-menu"
                className={`fixed top-16 left-[max(3rem,calc((100%-80rem)/2+3rem))] pt-2.5 transition-[opacity,translate] ${
                  menu === "features" ? "translate-y-0 opacity-100" : "pointer-events-none invisible -translate-y-1 opacity-0"
                }`}
                style={ease}
              >
                <div className="flex w-[860px] gap-5 rounded-md bg-bg p-5 pt-3 text-ink shadow-[0_10px_40px_rgba(18,18,17,0.12)] ring-1 ring-line">
                  <div className="w-[530px] shrink-0">
                  <HoverLink href={FEATURES.overview.href} onClick={() => setMenu(null)} className="group flex items-center gap-3 px-6 py-5 text-[18px] leading-[25.2px] font-medium">
                    <span aria-hidden className="h-6 w-6 shrink-0 rounded-full bg-[radial-gradient(circle_at_35%_30%,#a5f0bb,#1ed760_55%,#0e8a3e)]" />
                    {FEATURES.overview.label}
                    <ArrowRight size={14} strokeWidth={1.75} className="opacity-0 transition-[opacity,translate] group-hover:translate-x-0.5 group-hover:opacity-100" aria-hidden />
                  </HoverLink>
                  <div className="mt-2 grid grid-cols-2 gap-2.5">
                    {FEATURES.boxes.map((box, i) => (
                      <HoverLink
                        key={box.title}
                        href={box.href}
                        onClick={() => setMenu(null)}
                        className={`group relative flex h-[246px] flex-col rounded-md p-6 transition-colors hover:bg-surface hover:before:opacity-0 focus-visible:before:opacity-0 [&:hover+a]:before:opacity-0 [&:focus-visible+a]:before:opacity-0 ${i ? "before:absolute before:inset-y-0 before:-left-[5px] before:w-px before:bg-line" : ""}`}
                      >
                        <span className="text-[13px] leading-[15.6px] font-light text-faint">{box.label}</span>
                        <span className="mt-3 text-[18px] leading-[25.2px] font-medium transition-colors group-hover:text-accent">{box.title}</span>
                        <ul className="mt-auto space-y-2.5 text-[14px] leading-[19.6px] font-medium text-muted">
                          {box.items.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </HoverLink>
                    ))}
                  </div>
                  </div>
                  {/* The member app on a phone, cut off by the foot of its frame. */}
                  <HoverLink href="/your-companion" onClick={() => setMenu(null)} aria-label="See the Companion" className="group relative mt-2 block w-[270px] shrink-0 overflow-hidden rounded-md bg-[#06371d]">
                    {pictures && <Image src="/brand/companion-phone-tilt.webp" alt="" width={960} height={2530} sizes="240px" className="absolute top-5 left-1/2 w-[220px] max-w-none -translate-x-1/2 transition-transform duration-500 group-hover:-translate-y-1.5" />}
                  </HoverLink>
                </div>
              </div>
            </li>
            {LINKS.slice(0, 2).map((l) => (
              <li key={l.href}>
                <HoverLink href={l.href} className={`flex h-16 items-center text-[13px] font-light transition-colors ${hover}`} style={ease}>
                  {l.label}
                </HoverLink>
              </li>
            ))}
            <li className="relative" onMouseEnter={() => showMenu("resources")} onMouseLeave={hideMenu}>
              <button
                type="button"
                aria-expanded={menu === "resources"}
                aria-controls="resources-menu"
                onClick={() => (menu === "resources" ? setMenu(null) : showMenu("resources"))}
                className={`flex h-16 items-center text-[13px] font-light transition-colors ${hover} ${menu === "resources" ? "text-accent" : ""}`}
                style={ease}
              >
                Resources
              </button>
              {/* The Resources panel: a compact card under the link, after parloa.com's. */}
              <div
                id="resources-menu"
                className={`absolute top-[calc(100%-6px)] left-1/2 -translate-x-1/2 transition-[opacity,translate] ${
                  menu === "resources" ? "translate-y-0 opacity-100" : "pointer-events-none invisible -translate-y-1 opacity-0"
                }`}
                style={ease}
              >
                <div className="flex w-[626px] gap-6 rounded-md bg-bg p-3.5 pl-[30px] text-ink shadow-[0_10px_40px_rgba(18,18,17,0.12)] ring-1 ring-line">
                  <div className="flex-1 pt-[22px]">
                    <p className="text-[15px] font-light text-muted">{RESOURCES.label}</p>
                    <ul className="mt-7 space-y-[26px]">
                      {RESOURCES.links.map((l) => (
                        <li key={l.href}>
                          <HoverLink href={l.href} onClick={() => setMenu(null)} className="text-[16px] transition-colors hover:text-accent">
                            {l.label}
                          </HoverLink>
                        </li>
                      ))}
                    </ul>
                  </div>
                  {/* The latest post, as a picture card. */}
                  <HoverLink
                    href={LATEST.href}
                    onClick={() => setMenu(null)}
                    className="group relative isolate flex h-[271px] w-[312px] shrink-0 flex-col overflow-hidden rounded-5 p-5 text-white"
                  >
                    {pictures && <Image src={MENU_IMAGE} alt="" fill sizes="312px" className="-z-10 object-cover transition-transform duration-500 group-hover:scale-[1.04]" />}
                    <span aria-hidden className="absolute inset-0 -z-10 bg-[#0d4a26] mix-blend-color" />
                    <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-[#030d07]/75 via-[#030d07]/30 to-[#030d07]/10" />
                    <span className="text-[16px] leading-[1.4]">{LATEST.title}</span>
                    <span className="text-[16px] leading-[1.4] font-light text-white/65">{LATEST.line}</span>
                  </HoverLink>
                </div>
              </div>
            </li>
            {LINKS.slice(2).map((l) => (
              <li key={l.href}>
                <HoverLink href={l.href} className={`flex h-16 items-center text-[13px] font-light transition-colors ${hover}`} style={ease}>
                  {l.label}
                </HoverLink>
              </li>
            ))}
            <li
              aria-hidden
              className={`absolute top-1/2 right-0 h-6 w-px -translate-y-1/2 transition-opacity ${clear ? "bg-white/40" : "bg-line-strong"}`}
            />
          </ul>

          <div className="flex items-center gap-6 lg:gap-8">
            {!signedIn && (
              <HoverLink href={onApp("/login")} className={`flex h-16 items-center text-[13px] font-light transition-colors ${hover}`} style={ease}>
                Log in
              </HoverLink>
            )}
            <HoverLink
              href={onApp(signedIn ? "/scriptures" : "/signup")}
              className={`hidden h-[34px] items-center gap-2 rounded-md px-3.5 text-sm font-medium transition-[background-color,color,filter] hover:brightness-95 sm:flex ${
                clear ? "bg-white text-black" : "bg-accent-fill text-on-accent"
              }`}
              style={ease}
            >
              <LinkPending />
              {signedIn ? "Open console" : "Set up your church"}
            </HoverLink>
            {/* Phones and tablets: the menu. Two bars that cross into an X. */}
            <button
              type="button"
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
              aria-controls="site-menu"
              onClick={() => setOpen((o) => !o)}
              className="relative -mr-2 grid h-11 w-11 place-items-center lg:hidden"
            >
              {[0, 1].map((i) => (
                <span
                  key={i}
                  aria-hidden
                  className="absolute h-[1.5px] w-5 rounded-full bg-current transition-transform motion-reduce:transition-none"
                  style={{
                    transitionDuration: "260ms",
                    transitionTimingFunction: "cubic-bezier(0.14, 0.875, 0.33, 0.915)",
                    transform: open ? `rotate(${i ? -45 : 45}deg)` : `translateY(${i ? 3.5 : -3.5}px)`,
                  }}
                />
              ))}
            </button>
          </div>
        </div>

      </nav>

      {/* The page dims behind the open drawer; a click there closes it. */}
      <div
        aria-hidden
        onClick={() => setOpen(false)}
        className={`absolute top-full left-0 h-dvh w-full bg-black transition-opacity lg:hidden ${open ? "opacity-20" : "pointer-events-none opacity-0"}`}
        style={ease}
      />
      {/* The drawer, under the bar. */}
      <div
        id="site-menu"
        className={`grid bg-bg text-ink transition-[grid-template-rows] motion-reduce:transition-none lg:hidden ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
        style={ease}
      >
        <div className={`overflow-hidden ${open ? "" : "invisible"}`}>
          <div className="mx-auto max-w-[80rem] px-5 pt-2 pb-8 sm:px-12">
            <ul>
              {[{ href: "/features", label: "Projections" }, { href: "/your-companion", label: "Companion" }, ...LINKS.slice(0, 2), ...RESOURCES.links, ...LINKS.slice(2)].map((l) => (
                <li key={l.href} className="border-b border-line">
                  <HoverLink href={l.href} onClick={() => setOpen(false)} className="flex h-14 items-center font-serif text-2xl font-[440] tracking-[-0.01em] transition-colors hover:text-accent">
                    {l.label}
                  </HoverLink>
                </li>
              ))}
            </ul>
            <HoverLink
              href={onApp(signedIn ? "/scriptures" : "/signup")}
              onClick={() => setOpen(false)}
              className="mt-6 flex h-12 items-center justify-center rounded-md bg-accent-fill text-sm font-medium text-on-accent"
            >
              {signedIn ? "Open console" : "Set up your church"}
            </HoverLink>
          </div>
        </div>
      </div>
    </header>
  );
}
