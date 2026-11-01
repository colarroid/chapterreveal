"use client";

import Image from "next/image";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { MENU_IMAGE, POSTS } from "@/lib/blog";
import { APP_NAME } from "@/lib/brand";
import { LinkPending } from "./link-pending";
import { BrandLogo } from "@/components/brand-logo";

// The public pages' header, laid out after parloa.com's: a full-width bar
// 64 px tall. At the top of the page it's see-through, in white, over the
// dark hero. Once the page moves it turns solid in the page colour, tucks
// away while scrolling down and slides back on the way up. Links are small
// and light, turn green on hover, and a thin divider sets the sign-in side
// apart. On phones: the logo, Log in and a menu button for a drawer.
//
// Resources opens a panel under the bar, after parloa.com's: a small label
// over its links on the left, and a picture card for the latest blog post on
// the right. It opens on hover or click, and closes on leaving it, a click
// elsewhere or Escape.

const LINKS = [
  { href: "/features", label: "Features" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/pricing", label: "Pricing" },
  { href: "/contact", label: "Contact" },
];

/** Resources: one group for now, under its label. */
const RESOURCES = {
  label: "Knowledge",
  links: [
    { href: "/blog", label: "Blog & articles" },
    { href: "/videos", label: "Demo videos" },
  ],
};

/** The latest post for the menu's card, or the blog itself until there is one. */
const LATEST = POSTS[0]
  ? { href: `/blog/${POSTS[0].slug}`, title: POSTS[0].title, line: POSTS[0].excerpt }
  : { href: "/blog", title: "Blog & articles", line: "Guides for church media teams. The first posts are on their way." };

/** `light`: the page starts on white (no dark hero), so the bar's words are dark from the top. */
export function PublicHeader({ signedIn, light = false }: { signedIn: boolean; light?: boolean }) {
  const [top, setTop] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);
  // A short grace period, so moving from the link down to the panel doesn't close it.
  const showMenu = () => {
    clearTimeout(closing.current);
    setMenu(true);
  };
  const hideMenu = () => {
    clearTimeout(closing.current);
    closing.current = setTimeout(() => setMenu(false), 120);
  };

  useEffect(() => {
    if (!menu) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    // A click anywhere outside the link and the panel closes it too.
    const away = (e: PointerEvent) => {
      if (!(e.target as Element).closest?.("#resources-menu, [aria-controls='resources-menu']")) setMenu(false);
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

  // See-through at the top; white words only over a dark hero.
  const bare = top && !open;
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
      <nav className="relative mx-auto flex h-16 max-w-[80rem] items-center justify-between px-5 sm:px-12">
        <Link href="/" aria-label={`${APP_NAME} home`} className="inline-flex shrink-0 items-center" onClick={() => setOpen(false)}>
          {/* The name takes the header's text colour: white over the hero, ink on the bar. */}
          <BrandLogo className="h-7 sm:h-8" animate />
        </Link>

        <div className="flex items-center gap-[30px]">
          {/* The page links, with the divider after them. */}
          <ul className="relative hidden items-center gap-8 pr-8 lg:flex">
            {LINKS.slice(0, 3).map((l) => (
              <li key={l.href}>
                <Link href={l.href} className={`flex h-16 items-center text-[13px] font-light transition-colors ${hover}`} style={ease}>
                  {l.label}
                </Link>
              </li>
            ))}
            <li onMouseEnter={showMenu} onMouseLeave={hideMenu}>
              <button
                type="button"
                aria-expanded={menu}
                aria-controls="resources-menu"
                onClick={showMenu}
                className={`flex h-16 items-center gap-1 text-[13px] font-light transition-colors ${hover} ${menu ? (clear ? "text-[#1ed760]" : "text-accent") : ""}`}
                style={ease}
              >
                Resources
                <ChevronDown size={13} strokeWidth={1.5} className={`transition-transform ${menu ? "rotate-180" : ""}`} style={ease} />
              </button>
            </li>
            {LINKS.slice(3).map((l) => (
              <li key={l.href}>
                <Link href={l.href} className={`flex h-16 items-center text-[13px] font-light transition-colors ${hover}`} style={ease}>
                  {l.label}
                </Link>
              </li>
            ))}
            <li
              aria-hidden
              className={`absolute top-1/2 right-0 h-6 w-px -translate-y-1/2 transition-opacity ${clear ? "bg-white/40" : "bg-line-strong"}`}
            />
          </ul>

          <div className="flex items-center gap-6 lg:gap-8">
            {!signedIn && (
              <Link href="/login" className={`flex h-16 items-center text-[13px] font-light transition-colors ${hover}`} style={ease}>
                Log in
              </Link>
            )}
            <Link
              href={signedIn ? "/dashboard" : "/signup"}
              // Signed in, the console is where they're going: fetch it while they read.
              prefetch={signedIn ? true : undefined}
              className={`hidden h-[34px] items-center gap-2 rounded-md px-3.5 text-sm font-medium transition-[background-color,color,filter] hover:brightness-95 sm:flex ${
                clear ? "bg-white text-black" : "bg-accent-fill text-on-accent"
              }`}
              style={ease}
            >
              <LinkPending />
              {signedIn ? "Open console" : "Set up your church"}
            </Link>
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

        {/* The Resources panel: across the content width, just under the bar. */}
        <div
          id="resources-menu"
          onMouseEnter={showMenu}
          onMouseLeave={hideMenu}
          className={`absolute inset-x-5 top-[calc(100%-6px)] hidden transition-[opacity,translate] sm:inset-x-12 lg:block ${
            menu ? "translate-y-0 opacity-100" : "pointer-events-none invisible -translate-y-1 opacity-0"
          }`}
          style={ease}
        >
          <div className="flex justify-between gap-8 rounded-md bg-bg p-[18px] pl-8 text-ink shadow-[0_10px_40px_rgba(18,18,17,0.12)] ring-1 ring-line">
            <div className="py-3.5">
              <p className="text-[12.3px] font-light text-muted">{RESOURCES.label}</p>
              <ul className="mt-5 space-y-4">
                {RESOURCES.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} onClick={() => setMenu(false)} className="text-[13px] transition-colors hover:text-accent">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            {/* The latest post, as a picture card. */}
            <Link
              href={LATEST.href}
              onClick={() => setMenu(false)}
              className="group relative isolate flex h-[220px] w-[250px] shrink-0 flex-col overflow-hidden rounded-[5px] p-4 text-white"
            >
              <Image src={MENU_IMAGE} alt="" fill sizes="250px" className="-z-10 object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
              <span aria-hidden className="absolute inset-0 -z-10 bg-[#0d4a26] mix-blend-color" />
              <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-[#030d07]/75 via-[#030d07]/30 to-[#030d07]/10" />
              <span className="text-[13px] font-medium">{LATEST.title}</span>
              <span className="mt-1 text-[12.3px] leading-[1.45] font-light text-white/70">{LATEST.line}</span>
            </Link>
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
              {[...LINKS.slice(0, 3), ...RESOURCES.links, ...LINKS.slice(3)].map((l) => (
                <li key={l.href} className="border-b border-line">
                  <Link href={l.href} onClick={() => setOpen(false)} className="flex h-14 items-center font-serif text-2xl font-[440] tracking-[-0.01em] transition-colors hover:text-accent">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
            <Link
              href={signedIn ? "/dashboard" : "/signup"}
              onClick={() => setOpen(false)}
              className="mt-6 flex h-12 items-center justify-center rounded-md bg-accent-fill text-sm font-medium text-on-accent"
            >
              {signedIn ? "Open console" : "Set up your church"}
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}
