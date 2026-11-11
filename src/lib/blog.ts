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
}

/** A post with its words (Markdown; see src/lib/blog-markdown.tsx). */
export interface FullPost extends Post {
  body: string;
}

/** The menu card's picture: a media desk at a live event. */
export const MENU_IMAGE = "/landing/media-desk-live-event.jpg";

/**
 * The colours behind a post's cover words when it has no picture: light at
 * the top left, deep at the bottom right. Each post keeps the one its address
 * picks, so the blog is a mix of colours and a post never changes colour.
 */
const COVER_COLOURS: [string, string, string][] = [
  ["#5fd47a", "#2fa152", "#0e6b34"], // green
  ["#ffb169", "#e2622b", "#7c2408"], // amber
  ["#6cb4ff", "#2b6fe0", "#0f2f7a"], // blue
  ["#ff8fa3", "#d43d63", "#701532"], // rose
  ["#5fd9cf", "#17968f", "#07504d"], // teal
  ["#a78bfa", "#6d3fd6", "#2e1672"], // violet
];

/** The cover background for a post without a picture, from its address. */
export function coverGradient(slug: string): string {
  let h = 0;
  for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) >>> 0;
  const [a, b, c] = COVER_COLOURS[h % COVER_COLOURS.length];
  return `radial-gradient(120% 120% at 0% 0%, ${a} 0%, ${b} 45%, ${c} 100%)`;
}
