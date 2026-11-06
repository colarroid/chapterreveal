import { APP_NAME } from "@/lib/brand";
import { BRAND_GREEN, MARK_BOX, MARK_PATH, WORD_BOX, WORD_PATHS } from "@/lib/brand-logo";

// The ReedArk logo, drawn inline: the reed mark in brand green and the name
// in the text colour around it (ink on light pages, white on dark ones), so
// one logo suits every background and theme. `className` sets the height
// (h-8, say); the width follows. `mark` draws the mark alone.
//
// `animate` (the website's header): the mark appears first, then the name
// slides out from behind it, left to right (globals.css, .brand-logo-in).
// Once per page load; still for anyone who prefers reduced motion.

const box = (b: { x: number; y: number; w: number; h: number }) => `${b.x} ${b.y} ${b.w} ${b.h}`;

export function BrandLogo({ className = "h-8", mark = false, animate = false, white = false }: { className?: string; mark?: boolean; animate?: boolean; white?: boolean }) {
  return (
    <span role="img" aria-label={APP_NAME} className={`inline-flex shrink-0 items-center ${animate ? "brand-logo-in" : ""} ${className}`}>
      <svg viewBox={box(MARK_BOX)} className="brand-mark block h-full w-auto shrink-0" aria-hidden>
        <path fill={white ? "#fff" : BRAND_GREEN} d={MARK_PATH} />
      </svg>
      {!mark && (
        // The name's box begins where the mark ends; clipped, so it comes out from behind the mark.
        <span className="block h-full overflow-hidden">
          <svg viewBox={box(WORD_BOX)} className="brand-word block h-full w-auto" fill="currentColor" aria-hidden>
            {WORD_PATHS.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </svg>
        </span>
      )}
    </span>
  );
}
