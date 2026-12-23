"use client";

import Link from "next/link";
import { useState, type ComponentProps } from "react";

/**
 * A link whose page is fetched ahead when someone points at it or tabs to it,
 * not as soon as it's in view: the menu and the footer name every page, and
 * fetching them all was a sixth of the home page's download.
 */
export function HoverLink({ onPointerEnter, onFocus, onTouchStart, ...rest }: ComponentProps<typeof Link>) {
  const [near, setNear] = useState(false);
  return (
    <Link
      {...rest}
      prefetch={near ? null : false}
      onPointerEnter={(e) => {
        setNear(true);
        onPointerEnter?.(e);
      }}
      onFocus={(e) => {
        setNear(true);
        onFocus?.(e);
      }}
      onTouchStart={(e) => {
        setNear(true);
        onTouchStart?.(e);
      }}
    />
  );
}
