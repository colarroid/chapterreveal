// Finding a sermon on a member's home screen. Every word typed has to appear
// somewhere in the sermon, in any order, whatever the capitals.

export interface Searchable {
  title: string;
  preacher: string | null;
  overview: string;
  service_name: string;
  church_name: string;
  preached_at: string;
}

const longDate = (at: string) => new Date(at).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export function matchesSermon(s: Searchable, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = [s.title, s.preacher, s.overview, s.service_name, s.church_name, longDate(s.preached_at)].filter(Boolean).join(" ").toLowerCase();
  return words.every((w) => text.includes(w));
}
