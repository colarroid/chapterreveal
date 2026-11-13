// Small pictures for the consoles' empty places, in the same hand as the
// record (record-art.tsx): a faint shape in the page's own ink with one part
// in the brand's green, softened, so they sit quietly on light and dark.

const GREEN = "#1ed760";
const GREEN_DEEP = "#149c46";
const PAPER = "#f4f7f2";

/**
 * An open Bible lying at an angle, with a ribbon: the Scriptures console
 * before a chapter is open. The pages are a faint tint of the page's ink, the
 * cover's edge and a panel on the right page in green.
 */
export function BibleArt({ size = 52, className = "" }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 124 112" width={(size * 124) / 112} height={size} role="img" aria-label="An open Bible" className={className}>
      {/* The cover's edge, showing under the pages. */}
      <path d="M4 80 Q40 78 62 99 Q92 79 122 72 L122 78 Q92 85 62 106 Q40 85 4 87 Z" fill={GREEN_DEEP} opacity="0.75" />
      {/* The thickness of the pages. */}
      <path d="M8 72 Q40 70 62 90 L62 98 Q40 78 8 80 Z" fill="currentColor" opacity="0.2" />
      <path d="M62 90 Q92 70 118 64 L118 72 Q92 78 62 98 Z" fill="currentColor" opacity="0.26" />
      {/* The left page, flat, with its lines of text. */}
      <path d="M8 72 L30 30 Q52 26 70 40 L62 90 Q40 70 8 72 Z" fill="currentColor" opacity="0.1" />
      <g fill="none" stroke="currentColor" strokeOpacity="0.22" strokeWidth="4" strokeLinecap="round">
        <path d="M31 44 L59 51" />
        <path d="M27 53 L58 61" />
        <path d="M23 62 L56 71" />
        <path d="M19 71 L42 77" />
      </g>
      {/* The right page, lifting, with a green panel on it. */}
      <path d="M62 90 L70 40 Q92 24 112 22 L118 64 Q92 70 62 90 Z" fill="currentColor" opacity="0.07" />
      <path d="M75 46 Q92 33 107 31 L111 58 Q92 63 72 77 Z" fill={GREEN} opacity="0.78" />
      <path d="M90 36.5 L99 33 L93 63.5 L82 70 Z" fill={PAPER} opacity="0.3" />
      {/* The ribbon, out from the foot of the spine. */}
      <path d="M58 99 L66 101 L67 112 L62 108 L57 111 Z" fill={GREEN} opacity="0.8" />
    </svg>
  );
}

/** Two slides, one over the other: the Slides console with nothing chosen. */
export function SlidesArt({ size = 52, className = "" }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 124 112" width={(size * 124) / 112} height={size} role="img" aria-label="Two slides" className={className}>
      {/* The slide behind, in the page's ink. */}
      <rect x="8" y="14" width="86" height="58" rx="5" fill="currentColor" opacity="0.14" />
      <rect x="18" y="26" width="34" height="5" rx="2.5" fill="currentColor" opacity="0.22" />
      {/* The slide in front, in green, a shade deeper along its foot. */}
      <rect x="30" y="38" width="86" height="60" rx="5" fill={GREEN} opacity="0.8" />
      <path d="M30 80 H116 V93 a5 5 0 0 1 -5 5 H35 a5 5 0 0 1 -5 -5 Z" fill={GREEN_DEEP} opacity="0.55" />
      {/* Its heading and two lines. */}
      <rect x="42" y="50" width="40" height="6" rx="3" fill={PAPER} opacity="0.95" />
      <rect x="42" y="62" width="60" height="4" rx="2" fill={PAPER} opacity="0.7" />
      <rect x="42" y="70" width="46" height="4" rx="2" fill={PAPER} opacity="0.7" />
      {/* Which one is up. */}
      <circle cx="104" cy="89" r="3.6" fill={PAPER} opacity="0.95" />
    </svg>
  );
}
