"use client";

import { useEffect, useRef, type CSSProperties, type ElementType, type ReactNode } from "react";

// The public site's scroll reveals (the classes are in globals.css). A
// <Reveal> block starts its animations once, the first time it scrolls into
// view; inside it, <Words> sharpens a headline word by word, and the classes
// reveal-fade, reveal-cascade and reveal-line do the rest.

export function Reveal({
  as: Tag = "div",
  className = "",
  style,
  children,
  id,
}: {
  as?: ElementType;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  id?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // No observer (very old browsers): show it straight away.
    if (typeof IntersectionObserver === "undefined") {
      el.classList.add("is-in");
      return;
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        el.classList.add("is-in");
        io.disconnect();
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Tag ref={ref} id={id} className={`reveal ${className}`} style={style}>
      {children}
    </Tag>
  );
}

/** A headline's words, each its own span so they sharpen one after another. */
export function Words({ text, delay = 0 }: { text: string; delay?: number }) {
  const words = text.split(" ");
  return (
    <span className="reveal-words" style={{ "--delay": `${delay}s` } as CSSProperties}>
      {words.map((w, i) => (
        <span key={i} style={{ "--i": i } as CSSProperties}>
          {w}
          {i < words.length - 1 ? " " : ""}
        </span>
      ))}
    </span>
  );
}

