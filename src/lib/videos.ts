// The demo videos, newest first, for /videos. Each opens where it's hosted
// (YouTube, say). Empty for now: the page shows a "coming soon" card instead.

export interface DemoVideo {
  title: string;
  /** Where it plays. */
  url: string;
  /** A few words for the cover, e.g. "Auto in a Sunday service". */
  cover: string;
  /** Shown above the title, e.g. "4 min". */
  length: string;
}

export const VIDEOS: DemoVideo[] = [];
