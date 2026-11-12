// A record half out of its sleeve, with the arm resting on it: the Song
// Lyrics console before a song is chosen. Flat shapes in the brand's greens
// on a sleeve in the page's own ink, faint, so it sits quietly on the light
// and the dark console alike.

export function RecordArt({ size = 112, className = "" }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 124 112" width={(size * 124) / 112} height={size} role="img" aria-label="A record in its sleeve" className={className}>
      {/* The sleeve, a shade deeper on its right where the record comes out. */}
      <rect x="8" y="8" width="70" height="96" rx="3" fill="currentColor" opacity="0.14" />
      <rect x="60" y="8" width="18" height="96" rx="3" fill="currentColor" opacity="0.1" />
      {/* The record: three shades of green, like light across the grooves. */}
      <g opacity="0.8">
      <circle cx="80" cy="58" r="36" fill="#1ed760" />
      <path d="M80 58 L80 22 A36 36 0 0 1 113.8 45.7 Z" fill="#17b550" />
      <path d="M80 58 L113.8 70.3 A36 36 0 0 1 52.4 81.1 Z" fill="#149c46" />
      <path d="M80 58 L52.4 81.1 A36 36 0 0 1 48.8 40 Z" fill="#1bc558" />
      </g>
      {/* Its label and the hole. */}
      <circle cx="80" cy="58" r="12" fill="#f4f7f2" />
      <circle cx="80" cy="58" r="3.4" fill="#17301f" opacity="0.8" />
      {/* The arm: its pivot on the sleeve, the head down on the record. */}
      <path d="M33 29 H86 Q99 29 99 42 V46" fill="none" stroke="currentColor" strokeOpacity="0.55" strokeWidth="3.2" strokeLinecap="round" />
      <rect x="94" y="44" width="10" height="10" rx="1.5" fill="currentColor" opacity="0.6" />
      <circle cx="33" cy="29" r="5.2" fill="#1ed760" opacity="0.8" />
    </svg>
  );
}
