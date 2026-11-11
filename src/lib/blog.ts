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
