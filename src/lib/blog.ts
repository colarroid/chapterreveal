// The blog. Posts are written on the admin site and kept in the database
// (blog_posts, migration 0075); src/lib/blog-posts.ts reads the published
// ones for the website. Plain types and constants here, so server and client
// components can both use them. Each post's own page carries Article data
// (article() in src/lib/seo.tsx).

/** What the blog covers; the blog page's filter chips. */
export const TOPICS = ["Media desk", "Scripture", "Worship", "Livestream", "Product news"] as const;

export interface Post {
  slug: string;
  title: string;
  excerpt: string;
  topic: string;
  /** When it was published: an ISO date and time. */
  date: string;
  /** When it was last changed. */
  updated: string;
  /** A few words for the cover when there's no featured image, e.g. "Lower thirds in vMix". */
  cover: string;
  /** The featured image, if it has one. */
  image: string | null;
  /** Its place among the published posts, oldest first: picks its cover colour. */
  tone?: number;
}

/** A post with its words (Markdown; see src/lib/blog-markdown.tsx). */
export interface FullPost extends Post {
  body: string;
}

/** The menu card's picture: a media desk at a live event. */
export const MENU_IMAGE = "/landing/media-desk-live-event.jpg";

/**
 * The colours behind a post's cover words when it has no picture, after
 * parloa.com's covers: one soft colour that drifts lighter towards one corner
 * and deeper towards the opposite one, with a fine grain over it. Each is
 * [base, light, deep].
 */
const COVER_COLOURS: [string, string, string][] = [
  ["#c98bc6", "#e3b2d4", "#b06bb8"], // orchid
  ["#e98f36", "#f0a95c", "#e2711f"], // orange
  ["#5f93e6", "#93b8f2", "#3f6fd0"], // blue
  ["#35b06a", "#7fd29c", "#1f8f4f"], // green
  ["#e2708c", "#f0a3b4", "#cf4d70"], // rose
  ["#2fa9a4", "#7fd0c8", "#1c8580"], // teal
  ["#8478e4", "#b1a8f0", "#6357cf"], // indigo
  ["#d9a02b", "#ecc468", "#c4861a"], // gold
];

/**
 * The cover background for a post without a picture. `tone` is the post's
 * place among the published posts, oldest first (set by listPosts), so every
 * post has its own colour, neighbours never share one, and a post keeps its
 * colour as newer ones are published. Without it the address picks one.
 */
export function coverGradient(slug: string, tone?: number): string {
  let h = 0;
  for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) >>> 0;
  const [base, light, deep] = COVER_COLOURS[(tone ?? h) % COVER_COLOURS.length];
  return `radial-gradient(85% 75% at 10% 62%, ${light} 0%, transparent 62%), radial-gradient(80% 80% at 100% 100%, ${deep} 0%, transparent 66%), radial-gradient(70% 60% at 100% 0%, ${light}99 0%, transparent 60%), ${base}`;
}

/** A fine grain laid over a cover, as a picture. */
export const COVER_GRAIN = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.5 0"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>',
)}")`;
