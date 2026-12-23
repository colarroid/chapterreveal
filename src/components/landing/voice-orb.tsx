import { SpikeOrb } from "@/components/spike-orb";

/** The orb, small, for the hero's cards: livelier, and a little bigger, while someone is heard. */
export function VoiceOrb({ play, heard, className = "" }: { play: boolean; heard: boolean; className?: string }) {
  return (
    <span aria-hidden className={`pointer-events-none block transition-transform duration-500 ease-out motion-reduce:transition-none ${heard ? "scale-108" : ""} ${className}`}>
      {/* Its shadow, on a round shape just inside it (the orb's own edge moves). */}
      <span className="absolute inset-[12%] rounded-full shadow-[0_6px_16px_4px_rgb(4_8_14/0.35)]" />
      <SpikeOrb play={play} lively={heard} className="relative size-full" />
    </span>
  );
}
