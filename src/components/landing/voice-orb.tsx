"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "./use-playback";

/**
 * The Companion's glass ball (public/landing/companion-orb.mp4), cut out on
 * its own, small, and in ReedArk's green, for the hero's cards. It turns
 * faster and swells a little while someone is heard.
 */
export function VoiceOrb({ play, heard, className = "" }: { play: boolean; heard: boolean; className?: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (play && !reduced) void v.play().catch(() => {});
    else v.pause();
  }, [play, reduced]);
  useEffect(() => {
    if (video.current) video.current.playbackRate = heard ? 2 : 1;
  }, [heard]);
  return (
    <span aria-hidden className={`pointer-events-none block rounded-full shadow-[0_6px_18px_rgb(4_10_40/0.28)] transition-transform duration-500 ease-out motion-reduce:transition-none ${heard ? "scale-108" : ""} ${className}`}>
      {/* The first frame is shown until it plays, and stays for anyone who prefers no motion. */}
      <video ref={video} src="/landing/hero/orb.mp4#t=0.01" muted loop playsInline preload={play ? "auto" : "none"} tabIndex={-1} className="block size-full rounded-full object-cover [clip-path:circle(49.5%)]" />
    </span>
  );
}
