// The blog's posts, newest first. The blog page lists them and the header's
// Resources menu links the latest. Plain data, so both server and client
// components can read it. Each post's own page carries Article data (article()
// in src/lib/seo.tsx).

/** What the blog covers; the blog page's filter chips. */
export const TOPICS = ["Media desk", "Scripture", "Worship", "Livestream", "Product news"] as const;

export interface Post {
  slug: string;
  title: string;
  excerpt: string;
  topic: (typeof TOPICS)[number];
  /** ISO date, e.g. "2026-11-15". */
  date: string;
  /** A few words for the cover, e.g. "Lower thirds in vMix". */
  cover: string;
}

export const POSTS: Post[] = [];

/** The menu card's picture until posts have their own: a media desk at a live event. */
export const MENU_IMAGE = "/landing/media-desk-live-event.jpg";
