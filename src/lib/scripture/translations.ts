// The translations the app can show. The built-in ones are public domain,
// built by `npm run bible:all` into data/bibles and kept in the private
// "bibles" bucket under built-in/. Every Bible, built in or added, reaches a
// church only encrypted with its own key (/api/bible), and is kept that way
// in the browser for offline use. More are added
// from the admin site (separate repo, Scripture-Admin): their text sits in
// the "bibles" storage bucket and their details in the translations table.

export interface TranslationInfo {
  id: string;
  /** Shown on screen next to the reference. */
  short: string;
  name: string;
  /** Where the text is: always /api/bible, encrypted for the church. */
  url: string;
  /** Sent encrypted for this church (/api/bible): every Bible now, built in or added. */
  encrypted?: boolean;
  /** Credit line shown on the projector, when the licence asks for one. */
  copyright?: string;
}

/** The version name a built-in Bible is asked for under: /api/bible/<id>/builtin. */
export const BUILT_IN_VERSION = "builtin";
/** Where a built-in Bible's file is in the private bucket. */
export const builtInBiblePath = (id: string) => `built-in/${id}.json`;
const builtIn = (id: string, short: string, name: string): TranslationInfo => ({ id, short, name, url: `/api/bible/${id}/${BUILT_IN_VERSION}`, encrypted: true });

export const BUILT_IN_TRANSLATIONS: TranslationInfo[] = [
  builtIn("kjv", "KJV", "King James Version"),
  builtIn("bsb", "BSB", "Berean Standard Bible"),
  builtIn("nheb", "NHEB", "New Heart English Bible"),
  builtIn("asv", "ASV", "American Standard Version"),
  builtIn("bbe", "BBE", "Bible in Basic English"),
  builtIn("akjv", "AKJV", "American King James Version"),
  builtIn("ukjv", "UKJV", "Updated King James Version"),
  builtIn("dby", "DBY", "Darby Translation"),
  builtIn("ylt", "YLT", "Young's Literal Translation"),
  builtIn("wbt", "WBT", "Webster's Bible"),
  builtIn("acv", "ACV", "A Conservative Version"),
];

export const DEFAULT_TRANSLATION = "kjv";

export interface TranslationRow {
  id: string;
  short: string;
  name: string;
  copyright: string;
  version: number;
}

/** Where an added (licensed) translation's text comes from. */
export function storedBibleUrl(id: string, version: number): string {
  // Through the app, signed in and encrypted: the bucket is private (migration 0022).
  return `/api/bible/${id}/v${version}`;
}

export function fromRow(r: TranslationRow): TranslationInfo {
  return { id: r.id, short: r.short, name: r.name, url: storedBibleUrl(r.id, r.version), copyright: r.copyright || undefined, encrypted: true };
}

/** A row of translation_order: where the admin site put a translation, and whether it's hidden. */
export interface OrderRow {
  translation_id: string;
  position: number;
  hidden: boolean;
}

/**
 * The list in the admin site's order, each marked hidden or not. Ones the
 * admin hasn't placed yet (a new upload) go at the end in their usual order.
 * Same as inAdminOrder in Scripture-Admin; keep them in step.
 */
export function inAdminOrder<T extends { id: string }>(list: T[], order: OrderRow[]): (T & { hidden: boolean })[] {
  const byId = new Map(order.map((o) => [o.translation_id, o]));
  return list
    .map((t, i) => ({ t, i, o: byId.get(t.id) }))
    .sort((a, b) => (a.o?.position ?? Infinity) - (b.o?.position ?? Infinity) || a.i - b.i)
    .map(({ t, o }) => ({ ...t, hidden: !!o?.hidden }));
}

/** Starred translations first (in list order), then the rest. */
export function starredFirst<T extends { id: string }>(list: T[], starred: ReadonlySet<string>): T[] {
  return [...list.filter((t) => starred.has(t.id)), ...list.filter((t) => !starred.has(t.id))];
}

export function findTranslation(list: TranslationInfo[], id: string): TranslationInfo {
  return list.find((t) => t.id === id) ?? list[0];
}
