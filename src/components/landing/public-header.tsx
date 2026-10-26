"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { APP_NAME } from "@/lib/brand";
import { LinkPending } from "./link-pending";

// The public pages' header, laid out after parloa.com's: a full-width bar
// 64 px tall. At the top of the page it's see-through, in white, over the
// dark hero. Once the page moves it turns solid in the page colour, tucks
// away while scrolling down and slides back on the way up. Links are small
// and light, turn green on hover, and a thin divider sets the sign-in side
// apart. On phones: the logo, Log in and a menu button for a drawer.

const LINKS = [
  { href: "/features", label: "Features" },
  { href: "/#platform", label: "How it works" },
  { href: "/pricing", label: "Pricing" },
  { href: "/contact", label: "Contact" },
];

/** `light`: the page starts on white (no dark hero), so the bar's words are dark from the top. */
export function PublicHeader({ signedIn, light = false }: { signedIn: boolean; light?: boolean }) {
  const [top, setTop] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(false);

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
      <nav className="mx-auto flex h-16 max-w-[80rem] items-center justify-between px-5 sm:px-12">
        <Link href="/" aria-label={`${APP_NAME} home`} className="inline-flex shrink-0 items-center" onClick={() => setOpen(false)}>
          {/* White over the hero; the theme's own logo on the solid bar. */}
          {clear ? (
            // eslint-disable-next-line @next/next/no-img-element -- a small SVG; next/image adds nothing here
            <img src="/brand/logo-header-on-dark.svg" alt={APP_NAME} className="h-6 w-auto" />
          ) : (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- as above */}
              <img src="/brand/logo-header-on-light.svg" alt={APP_NAME} className="logo-on-light h-6 w-auto" />
              {/* eslint-disable-next-line @next/next/no-img-element -- as above */}
              <img src="/brand/logo-header-on-dark.svg" alt={APP_NAME} className="logo-on-dark h-6 w-auto" />
            </>
          )}
        </Link>

        <div className="flex items-center gap-[30px]">
          {/* The page links, with the divider after them. */}
          <ul className="relative hidden items-center gap-8 pr-8 lg:flex">
            {LINKS.map((l) => (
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
              {LINKS.map((l) => (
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
