// The product name. Change it here and it changes everywhere.
export const APP_NAME = "ReedArk";

/** The public address. Canonical links, the sitemap and share cards use it. */
export const SITE_URL = "https://reedark.com";

/** Search engines and link previews. */
export const SITE_TITLE = `${APP_NAME} - AI Church Presentation & Bible Projection Software`;
export const SITE_DESCRIPTION =
  "Automatically project Bible verses as pastors preach and worship lyrics as your congregation sings. ReedArk is AI-powered church presentation software built for modern media teams.";
export const SITE_KEYWORDS = [
  "church presentation software",
  "AI church presentation software",
  "church projection software",
  "automatic Bible verse projection",
  "Bible projection software",
  "Bible verse presentation software",
  "church scripture projection",
  "church media presentation software",
  "worship lyrics projection software",
  "Bible verse detection",
  "worship lyrics software",
  "song lyrics projector",
  "sermon scripture display",
  "church slides software",
  "PowerPoint for church",
  "church media team",
  "vMix church",
  "OBS church lower third",
  "free church presentation software",
  "VideoPsalm alternative",
  "EasyWorship alternative",
  "ProPresenter alternative",
  "church livestream lower third",
  "Nigeria church software",
];

/**
 * ReedArk's official profiles: the footer's Follow us links and, for search
 * engines, the organisation's sameAs. Add new ones here.
 */
export const SOCIAL = [
  { name: "LinkedIn", url: "https://www.linkedin.com/company/reedark" },
  { name: "Instagram", url: "https://www.instagram.com/reedarkhq" },
  { name: "X", url: "https://x.com/Reedarkhq" },
];

/**
 * ReedArk's WhatsApp number, for the chat button on the contact page: digits
 * only, with the country code and no "+" or spaces (2348012345678). Empty:
 * the button isn't shown.
 */
export const WHATSAPP = "2348060410309";

/** Opens a WhatsApp chat with ReedArk, with a greeting ready to send. */
export const whatsappLink = (number: string = WHATSAPP, about = "I have a question.") => `https://wa.me/${number.replace(/\D/g, "")}?text=${encodeURIComponent(`Hello ${APP_NAME}, ${about}`)}`;

// Who runs the service, for the Terms of Use and Privacy Policy. Fill these
// in before launch (and have the pages read by a lawyer): until then the
// pages show "[to be confirmed]" where they're used.
export const LEGAL = {
  /** The registered business or person that runs the service. */
  operator: "Colaroid LLC",
  /** Where people send privacy requests and questions. */
  contactEmail: "hello@reedark.com",
  /** Help with the app. Replies to ReedArk emails go here too. */
  supportEmail: "support@reedark.com",
  /** The country whose law the Terms follow. */
  governingLaw: "the Federal Republic of Nigeria",
  /** Shown at the top of both pages; update when they change. */
  updated: "29 December 2026",
};
