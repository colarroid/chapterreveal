// Small pictures for the consoles' empty places, in the same hand as the
// record (record-art.tsx): a faint shape in the page's own ink with one part
// in the brand's green, softened, so they sit quietly on light and dark.

const GREEN = "#1ed760";
const GREEN_DEEP = "#149c46";
const PAPER = "#f4f7f2";

/** An open Bible with a ribbon: the Scriptures console before a chapter is open. */
export function BibleArt({ size = 52, className = "" }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 124 112" width={(size * 124) / 112} height={size} role="img" aria-label="An open Bible" className={className}>
      {/* The cover showing under the pages. */}
      <path d="M8 30 Q36 20 62 32 Q88 20 116 30 V98 Q88 90 62 102 Q36 90 8 98 Z" fill="currentColor" opacity="0.1" />
      {/* The left page, in the page's ink; the right one in green. */}
      <path d="M14 24 Q38 14 62 26 V94 Q38 84 14 92 Z" fill="currentColor" opacity="0.16" />
      <path d="M62 26 Q86 14 110 24 V92 Q86 84 62 94 Z" fill={GREEN} opacity="0.8" />
      <path d="M62 26 Q86 14 110 24 V50 Q86 42 62 54 Z" fill="#17b550" opacity="0.8" />
      {/* Lines of text. */}
      <g fill="none" strokeLinecap="round" strokeWidth="3.4">
        <path d="M23 40 Q38 35 53 41 M23 53 Q38 48 53 54 M23 66 Q34 62 45 65" stroke="currentColor" strokeOpacity="0.32" />
        <path d="M71 41 Q86 35 101 40 M71 54 Q86 48 101 53 M71 67 Q82 63 93 65" stroke={PAPER} strokeOpacity="0.9" />
      </g>
      {/* The ribbon, hanging from the spine. */}
      <path d="M57 90 H67 V110 L62 105 L57 110 Z" fill={GREEN_DEEP} opacity="0.85" />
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
