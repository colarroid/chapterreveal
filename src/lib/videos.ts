// The how-to videos for /videos, one task each, grouped by what they're about.
// Each opens where it's hosted. A section shows once it has a video, in the
// order of CATEGORIES; within one, list the newest first.

export const CATEGORIES = ["Getting started", "Scriptures", "Song lyrics", "Slides and announcements", "Livestream", "Design", "After the service"] as const;

export interface DemoVideo {
  title: string;
  category: (typeof CATEGORIES)[number];
  /** Where it plays. */
  url: string;
  /** In public/, 16:9. */
  thumbnail: string;
  /** Shown above the title, e.g. "5 min". */
  length: string;
  /** For search engines: how long, as PT5M32S, and when it went up. */
  duration: string;
  uploaded: string;
  /** For search engines: a line on what it shows. */
  about: string;
}

export const VIDEOS: DemoVideo[] = [
  {
    title: "How to create your church account and invite your media team on ReedArk",
    category: "Getting started",
    url: "https://youtu.be/R1BzvHuOUuo",
    thumbnail: "/landing/video-create-church-account.webp",
    length: "3 min",
    duration: "PT3M32S",
    uploaded: "2026-11-11T12:48:47-08:00",
    about: "How to set up your church on ReedArk and bring your media team into the same account.",
  },
  {
    title: "How to project song lyrics automatically during a sermon using ReedArk",
    category: "Song lyrics",
    url: "https://youtu.be/AAhFGRWES3w",
    thumbnail: "/landing/video-project-song-lyrics.webp",
    length: "4 min",
    duration: "PT4M3S",
    uploaded: "2026-11-11T11:31:44-08:00",
    about: "How ReedArk listens to the worship team, finds the song being sung and follows its lyrics on screen, slide by slide.",
  },
  {
    title: "How to project scriptures automatically during a sermon using ReedArk",
    category: "Scriptures",
    url: "https://youtu.be/ChmHQ4YBxs4",
    thumbnail: "/landing/video-project-scriptures.webp",
    length: "5 min",
    duration: "PT5M32S",
    uploaded: "2026-11-07T10:53:52-08:00",
    about: "How ReedArk listens to the sermon and puts each Bible verse on screen as it's preached.",
  },
];
