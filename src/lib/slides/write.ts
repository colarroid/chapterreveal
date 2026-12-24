// "Write it, get slides": announcements as a church sends them round
// (WhatsApp, a bulletin) read into slides, as they're typed. No AI: dates,
// times, names and account numbers are found by how they're written, and
// marked in the words so whoever pasted them can check. Whatever isn't
// understood is still a slide with its own words, to change by hand.

import { MAX_ACCOUNTS, MAX_NAMES, type Account, type Said } from "./looks";

export interface Written {
  said: Said;
  /** The words it came from. */
  from: string;
}

export interface Read {
  slides: Written[];
  /** What was picked out, as places in the words: to mark there. */
  marks: { start: number; end: number }[];
}

/** The most slides made at once. */
export const MAX_WRITTEN = 30;

const WEEKDAY = "(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?s?";
const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const NTH = "\\d{1,2}(?:\\s?(?:st|nd|rd|th))?";
const TO = "\\s*(?:-|–|—|to|till|until|and|&)\\s*";
const DAY_MONTH = `${NTH}(?:${TO}${NTH})?(?:\\s+of)?[\\s,]+${MONTH}\\b\\.?|${MONTH}\\.?\\s+${NTH}(?:${TO}${NTH})?(?!\\d|:|\\s?[ap]\\.?m)`;
const YEAR = "(?:,?\\s+20\\d\\d)?";
const EACH = "(?:every|each|this|next|coming|this coming|on|first|second|third|last)";
const DATE = new RegExp(
  [
    // Sunday 10th January 2027; Sunday, January 10; Friday 1st to Sunday 3rd January.
    `(?:${EACH}\\s+){0,2}\\b${WEEKDAY}\\b\\.?,?\\s+(?:the\\s+)?(?:${NTH}${TO}(?:${WEEKDAY}\\b\\.?,?\\s+)?)?(?:${DAY_MONTH})${YEAR}`,
    `\\b(?:${DAY_MONTH})${YEAR}`,
    `\\b(?:${WEEKDAY}\\b\\.?,?\\s+)?\\d{1,2}[/.]\\d{1,2}[/.](?:20)?\\d\\d\\b`,
    // Every Wednesday; Monday to Friday; this Sunday.
    `(?:\\b${EACH}\\s+){0,2}\\b${WEEKDAY}\\b(?:\\s+(?:of|in)\\s+(?:the|every|each)\\s+month|${TO}${WEEKDAY}\\b)?`,
    `\\b(?:today|tomorrow|tonight|next week|this week|next month|daily)\\b`,
  ].join("|"),
  "gi",
);
const CLOCK = "\\d{1,2}(?:\\s?[:.]\\s?\\d\\d)?";
const AMPM = "\\s?(?:a\\.?\\s?m|p\\.?\\s?m)\\b\\.?";
const TIME = new RegExp(`\\b(?:${CLOCK}(?:${AMPM})?${TO}${CLOCK}${AMPM}|${CLOCK}${AMPM}|(?:[01]?\\d|2[0-3]):[0-5]\\d(?!\\d)|12\\s?noon|noon|midnight)`, "gi");

const WEEKDAYS: Record<string, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthOf = (w: string) => MONTHS.find((m) => m.toLowerCase().startsWith(w.toLowerCase().slice(0, 3)));

/** A date as a slide says it: "Thurs 31st of dec" → "Thursday 31 December". */
export function tidyDate(raw: string): string {
  let t = raw.replace(/\s+/g, " ").trim().replace(/[.,]+$/, "");
  const slashed = /^(?:([a-z]+)\.?,?\s+)?(\d{1,2})[/.](\d{1,2})[/.](?:20)?\d\d$/i.exec(t);
  if (slashed && Number(slashed[3]) >= 1 && Number(slashed[3]) <= 12) t = `${slashed[1] ?? ""} ${slashed[2]} ${MONTHS[Number(slashed[3]) - 1]}`.trim();
  t = t
    .replace(/^on\s+/i, "")
    .replace(/^(?:this\s+)?(?:coming\s+)?(?=[a-z]+day\b|(?:mon|tue|wed|thu|fri|sat|sun)\b)/i, "")
    .replace(/,?\s+20\d\d$/, "")
    .replace(/\bthe\s+(?=\d)/i, "")
    .replace(/(\d)\s?(?:st|nd|rd|th)\b/gi, "$1")
    .replace(/(\d)\s+of\s+/gi, "$1 ")
    .replace(/,/g, "");
  t = t.replace(new RegExp(`\\b(${MONTH})\\.?\\s+(\\d{1,2}(?:\\s*(?:-|–|—|to|and|&)\\s*\\d{1,2})?)$`, "i"), "$2 $1");
  t = t.replace(/\s*(?:-|–|—)\s*/g, " to ");
  const words = t.split(/\s+/).map((w) => {
    const key = w.toLowerCase().replace(/\.$/, "");
    const day = new RegExp(`^${WEEKDAY}$`, "i").test(key) ? WEEKDAYS[key.slice(0, 3)] : null;
    if (day) return /days$/.test(key) ? `${day}s` : day;
    return new RegExp(`^${MONTH}$`, "i").test(key) ? (monthOf(key) ?? w) : key;
  });
  const out = words.join(" ");
  return out.charAt(0).toUpperCase() + out.slice(1);
}

/** A time as a slide says it: "6pm" → "6:00 pm", "5-7pm" → "5:00 to 7:00 pm". */
export function tidyTime(raw: string): string {
  const t = raw.toLowerCase().replace(/\s+/g, " ").trim();
  if (/noon/.test(t)) return "12 noon";
  if (/midnight/.test(t)) return "Midnight";
  const parts = [...t.matchAll(/(\d{1,2})(?:\s?[:.]\s?(\d\d))?\s?(a|p)?/g)].map((m) => ({ h: Number(m[1]), m: m[2] ?? "00", p: m[3] ? `${m[3]}m` : "" }));
  const say = (x: (typeof parts)[number]) => {
    // 18:30, on a 24-hour clock.
    if (!x.p && parts.length === 1) return `${x.h % 12 || 12}:${x.m} ${x.h >= 12 ? "pm" : "am"}`;
    return `${x.h}:${x.m}${x.p ? ` ${x.p}` : ""}`;
  };
  const both = /and|&/.test(t) ? "and" : "to";
  if (parts.length > 1) return !parts[0].p || parts[0].p === parts[1].p ? `${say({ ...parts[0], p: "" })} ${both} ${say(parts[1])}` : `${say(parts[0])} ${both} ${say(parts[1])}`;
  return parts.length ? say(parts[0]) : t;
}

const GREETING = /^(?:good (?:morning|evening|afternoon|day)|hello|hi|hey|dear|beloved|greetings|calvary greetings|praise (?:the lord|god)|shalom|happy (?:sunday|new month|new week|new year)\b(?!.*\b(?:to|birthday)\b)|grace and peace|blessings|welcome to|(?:please )?find below|kindly (?:find|note)(?: that)?(?: the following)?|(?:here|these|below) are|the following|see below|trust (?:you|this))/i;
const HEADER = /^(?:the |our |weekly |church |sunday |midweek |general |today'?s |this week'?s |upcoming |important )*(?:announcements?|notices?|bulletin|programmes?|programs?|events|activities|information|reminders?)(?: (?:for|of) .{0,40})?$/i;
const SIGNED = /^(?:god bless(?: you)?(?: all)?|thank(?:s| you)\b.{0,30}|remain blessed|stay blessed|signed|regards|yours|see you (?:there|then)|amen|(?:the )?(?:church )?(?:management|secretary|secretariat|admin|media team))\W*$/i;
/** "Date:", "Time -", "Venue:": what the line holds. */
const LABEL = /^(date|day|time|venue|place|location|where|when|theme|topic|speaker|minister(?:ing)?|host|guest(?: (?:minister|speaker))?|fee|cost|contact|register|registration|dress code|colou?rs?|link|rsvp|note|account name|acct name|account number|acct (?:no|number)|account no|bank|name)\s*[:\-–]\s*(.+)$/i;
const BULLET = /^(?:\(?\d{1,2}\s?[.)\]:](?!\d)|\d{1,2}\uFE0F?\u20E3|[•●▪◦‣*➢➤►✓✔\-–—]+(?=\s)|\p{Extended_Pictographic}(?:\uFE0F|\u200D|\p{Extended_Pictographic}|\p{Emoji_Modifier})*)\s*/u;
const NUMBERED = /^(?:\(?\d{1,2}\s?[.)\]:](?!\d)|\d{1,2}\uFE0F?\u20E3)/u;
/** A small picture that says what its line holds (a calendar, a clock, a pin): more about the one above it, never a new one. */
const DETAIL = /^(?:[\u{1F4C5}\u{1F4C6}\u{1F5D3}\u{23F0}-\u{23F3}\u{231A}\u{231B}\u{1F550}-\u{1F567}\u{1F4CD}\u{1F5FA}\u{1F3E0}\u{26EA}\u{1F3A4}\u{1F399}\u{1F4DE}\u{260E}\u{1F4F1}\u{1F517}\u{1F454}\u{1F457}])/u;
const EMOJI = /[\p{Extended_Pictographic}\uFE0F\u200D\u20E3]/gu;
const ACCOUNT = /(?<![\d+])\d(?:[ -]?\d){7,17}(?!\d)/g;
/** A bank's name, to tell it from whose account it is. */
const BANK = /\b(?:\w*bank|gtb|gtco|zenith|access|uba|fcmb|fidelity|sterling|wema|polaris|keystone|stanbic|jaiz|opay|moniepoint|palmpay|kuda|barclays|hsbc|lloyds|natwest|monzo|santander|chase|wells fargo)\b/i;
const GIVING = /\b(?:offerings?|tithes?|giving|give|account|acct|bank|sort code|transfer|donat\w+|seed|pledge|payment|pay|fund)\b/i;
/** What it turns on: "…holds this Wednesday", "…is coming up", "…starts on". */
const TURN = /\s+(?:(?:will|shall|is|are|would)\s+(?:be\s+)?(?:hold(?:ing)?|held|tak(?:e|ing) place|start(?:ing)?|begin(?:ning)?|com(?:e|ing) up|commenc(?:e|ing)|scheduled|resum(?:e|ing)|on|by|for)|(?:holds|hold|starts?|begins?|comes up|takes? place|commences?|resumes?|kicks? off|continues?|is|are|will be|has been (?:fixed|scheduled|moved)(?: (?:for|to))?|comes? up)(?=\s|$))/i;
const LEAD = /^(?:please (?:note that|be reminded (?:that|of)|be informed that|join us for)|kindly (?:note that|be reminded (?:that|of))|(?:this is to )?(?:remind|inform) (?:you|us|everyone|the church)(?: that| of)?|remember(?: that)?|reminder\s*[:\-–]?|don'?t miss|you are (?:all )?(?:cordially |specially )?invited to|join us (?:for|at|as we)|come (?:and )?join us (?:for|at)|there (?:will|shall) be|there(?: is|'s)|we (?:will|shall) be (?:having|holding)|we(?:'re| are) having|we (?:will|shall) (?:have|hold)|we have)\s+/i;
const ARTICLE = /^(?:the|our|a|an)\s+/i;

const clean = (t: string) =>
  t
    .replace(EMOJI, "")
    .replace(/[*_~`]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
/** The ends of words left over once a date's been taken out. */
const trimEnds = (t: string) =>
  t
    .replace(/\(\s*\)/g, "")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/,(?:\s*,)+/g, ",")
    .replace(/^(?:[\s,.;:!\-–—|&@]+|the(?=\s*,)|(?:and|at|by|on|from|in|for|is|are|as|to|prompt|sharp|,)\s+)+/i, "")
    .replace(/(?:[\s,;:\-–—|&@]+|[\s,]+(?:and|at|by|on|from|in|for|to|the|is|of|with|every|each|this|next|holding|prompt(?:ly)?|sharp|starting|starts|latest))+$/i, "")
    .replace(/\s+/g, " ")
    .trim();
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** All capitals, softened: "NIGHT OF WORSHIP" → "Night of worship". Short ones (RCCG, KJV) and single words of four letters or fewer stay. */
export function soften(t: string): string {
  const letters = t.replace(/[^\p{L}]/gu, "");
  if (letters.length < 6 || letters !== letters.toUpperCase()) return t;
  return cap(t.toLowerCase()).replace(new RegExp(`\\b(?:${WEEKDAY}|${MONTH})\\b`, "gi"), (w) => (/^(?:may|mar|sat|sun|wed)$/i.test(w) ? w : cap(w)));
}

interface Line {
  text: string;
  start: number;
  /** Starts with a number or a bullet. */
  marked: boolean;
  /** Says when, where or who for the one above it. */
  detail: boolean;
  numbered: boolean;
}

/** The words as separate announcements: by their numbers or bullets, the blank lines between them, or a line each. */
function split(text: string): Line[][] {
  const lines: (Line | null)[] = [];
  let at = 0;
  for (const raw of text.split("\n")) {
    const start = at;
    at += raw.length + 1;
    const lead = raw.length - raw.trimStart().length;
    let body = raw.trim();
    // WhatsApp's bold around a whole line, or its number: "*1. Midweek service*".
    let skip = 0;
    const bold = /^[*_~]+(?=\S)/.exec(body);
    if (bold) {
      skip = bold[0].length;
      body = body.slice(skip);
    }
    const bullet = BULLET.exec(body);
    const mark = bullet?.[0].length ?? 0;
    const rest = body.slice(mark);
    if (!clean(rest)) {
      lines.push(null);
      continue;
    }
    lines.push({ text: rest, start: start + lead + skip + mark, marked: mark > 0, detail: DETAIL.test(body) || LABEL.test(clean(rest)), numbered: !!bullet && NUMBERED.test(body) });
  }
  // A numbered list: only its numbers start a new one (a bullet or an emoji inside belongs to it).
  const numbered = lines.filter((l) => l?.numbered).length >= 2;
  const items: Line[][] = [];
  let open: Line[] | null = null;
  let gap = true;
  for (const l of lines) {
    if (!l) {
      gap = true;
      continue;
    }
    const label = l.detail;
    const starts = numbered ? l.numbered : l.marked && !label;
    const has = (re: RegExp, t: string) => new RegExp(re.source, re.flags.replace("g", "")).test(t);
    const already = open?.map((x) => x.text).join(" ") ?? "";
    // With no list marks: a line of its own once the one before has its day, and this has another.
    const another = !label && has(DATE, l.text) && has(DATE, already) && !/^\W*(?:date|time)/i.test(l.text);
    if (!open || starts || (gap && !label) || (!l.marked && another && !numbered)) {
      open = [l];
      items.push(open);
    } else open.push(l);
    gap = false;
  }
  return items;
}

/** The names in some words: "Tolu Adeyemi, Bro. Emeka Obi and Sis. Ada (3rd)". */
function namesIn(text: string): string[] {
  return text
    .replace(/\([^)]*\)/g, " ")
    .split(/\n|,|;|&|\band\b|\s[-–]\s/i)
    .map((n) => trimEnds(clean(n).replace(new RegExp(DATE.source, "gi"), " ").replace(/^\d+[.)]?\s*/, "").replace(/[.!]+$/, "")))
    .map((n) => n.replace(/^(?:to|our|also|happy birthday to|celebrating)\s+/i, ""))
    .filter((n) => /^(?:\p{Lu}[\p{L}.'’-]*)(?:\s+(?:\p{Lu}[\p{L}.'’-]*|\p{L}{1,3}))*$/u.test(n) && n.split(" ").length <= 6 && n.length > 2)
    .map((n) => (n === n.toUpperCase() && n.length > 4 ? n.toLowerCase().replace(/(^|[\s'’-])\p{L}/gu, (c) => c.toUpperCase()) : n));
}

/** Reads the words into slides. */
export function readWords(text: string): Read {
  const marks: Read["marks"] = [];
  const slides: Written[] = [];
  /** Marks words found in one of the lines, wherever they are in it. */
  const mark = (lines: Line[], found: string) => {
    if (!found.trim()) return;
    for (const l of lines) {
      const i = l.text.indexOf(found);
      if (i >= 0) return void marks.push({ start: l.start + i, end: l.start + i + found.length });
    }
  };
  for (const all of split(text)) {
    if (slides.length >= MAX_WRITTEN) break;
    // Greetings, the heading and the sign-off aren't announcements.
    const lines = all.filter((l) => {
      const t = clean(l.text).replace(/[:.!,\s]+$/, "");
      const dated = new RegExp(DATE.source, "i").test(t) && new RegExp(TIME.source, "i").test(t);
      return !(HEADER.test(t) || SIGNED.test(t) || (GREETING.test(t) && t.length < 90 && !dated));
    });
    if (!lines.length) continue;
    const words = lines.map((l) => l.text).join("\n");
    // The same words twice are still two slides.
    const twice = slides.filter((s) => s.from.split("\u0000")[0] === words).length;
    const from = twice ? `${words}\u0000again${twice}` : words;
    const said = readOne(lines, words, (found) => mark(lines, found));
    const last = slides.at(-1)?.said;
    if (said.length === 1 && !said[0].title && said[0].kind === "say") {
      if (last && (last.kind === "event" || last.kind === "say")) last.line = [last.line, said[0].line].filter(Boolean).join(last.line && !/[.!?]$/.test(last.line) ? ". " : " ");
      else slides.push({ said: { kind: "say", title: said[0].line, line: "" }, from });
      continue;
    }
    for (const s of said) slides.push({ said: s, from: said.length > 1 ? `${from}\u0000${slides.length}` : from });
  }
  marks.sort((a, b) => a.start - b.start);
  return { slides: slides.slice(0, MAX_WRITTEN), marks: marks.filter((m, i) => i === 0 || m.start >= marks[i - 1].end) };
}

function readOne(lines: Line[], from: string, mark: (found: string) => void): Said[] {
  // Names: birthdays and anniversaries.
  const happy = /\b(?:happy (?:birthday|(?:wedding )?anniversary)|birthdays?|celebrants?|wedding anniversar(?:y|ies))\b/i.exec(from);
  if (happy) {
    const after = from.slice(happy.index + happy[0].length);
    const names = namesIn(after.replace(/^[^:\n]*?(?:\bto\b|:)/i, (m) => (/\bto\b|:/.test(m) ? "\n" : m)).split(/(?<=[a-z]{3})[.!](?=\s|$)/)[0]);
    if (names.length) {
      for (const n of names) mark(n);
      const title = /anniversar/i.test(happy[0]) ? "Happy anniversary" : "Happy birthday";
      const pages: Said[] = [];
      for (let i = 0; i < names.length; i += MAX_NAMES) pages.push({ kind: "names", title, names: names.slice(i, i + MAX_NAMES) });
      return pages;
    }
  }

  // Where to give: an account number, with giving or a bank said about it (a phone number is neither).
  if (GIVING.test(from)) {
    const accounts: Account[] = [];
    let name = "";
    let title = "";
    let bank = "";
    for (const l of lines) {
      const t = clean(l.text);
      const field = LABEL.exec(t);
      if (field && /^(?:account|acct) name|^name$/i.test(field[1])) name = field[2];
      else if (field && /^bank$/i.test(field[1])) bank = field[2];
      let last = 0;
      let any = false;
      for (const m of t.matchAll(ACCOUNT)) {
        const digits = m[0].replace(/\D/g, "");
        if (/^0[789][01]\d{8}$/.test(digits) || /^234\d{10}$/.test(digits)) continue;
        any = true;
        const before = trimEnds(t.slice(last, m.index).replace(/\b(?:account|acct)\.?\s*(?:number|no\.?|details)?\s*[:\-–]?\s*$/i, "").replace(/[:\-–(]\s*$/, ""));
        accounts.push({ label: before, number: digits });
        mark(l.text.includes(m[0]) ? m[0] : digits);
        last = m.index + m[0].length;
      }
      // What follows the number, when nothing came before it: "0123456789 GTBank".
      const tail = trimEnds(t.slice(last).replace(/^[)\s,:\-–]+/, ""));
      if (any && tail && accounts.at(-1)) {
        const a = accounts.at(-1)!;
        a.label = a.label ? `${a.label}, ${tail}` : tail;
      }
      if (!any && !field && !title) title = trimEnds(t);
    }
    if (accounts.length) {
      // "Offering: Hope Chapel, Your Bank 0123456789": what it's for, whose it is, then the bank.
      const first = /^((?:[^:]*\b(?:offerings?|tithes?|giving|fund|project|welfare|seed|donations?)\b)[^:]*)\s*[:\-–]\s*(.*)$/i.exec(accounts[0].label);
      if (first && accounts.length === 1) {
        title ||= first[1];
        accounts[0].label = first[2];
      }
      if (accounts.length === 1) {
        const parts = accounts[0].label.split(/\s*,\s*/);
        if (parts.length > 1) {
          // The bank is its label whichever side of the number it was on; the rest is whose it is.
          const at = parts.findLastIndex((p) => BANK.test(p));
          const bankAt = at < 0 ? parts.length - 1 : at;
          name ||= parts.filter((_, i) => i !== bankAt).join(", ");
          accounts[0].label = parts[bankAt];
        }
      }
      for (const a of accounts) a.label = cap(a.label || bank);
      const short = title && title.length <= 40 && !/\b(?:account|acct|give|pay|transfer)\b/i.test(title);
      return [{ kind: "give", title: short ? soften(cap(title)) : "Offering", line: soften(name) || (!short && title.length <= 60 ? soften(cap(title)) : ""), accounts: accounts.slice(0, MAX_ACCOUNTS) }];
    }
  }

  // An event, or just something said.
  let day = "";
  let time = "";
  const fields: string[] = [];
  const said: string[] = [];
  const take = (t: string) => {
    const times = [...t.matchAll(TIME)];
    if (times.length && !time) {
      // "8am and 10am": both.
      time = times.slice(0, 2).map((m) => tidyTime(m[0])).join(" and ");
      times.slice(0, 2).forEach((m) => mark(m[0].trim().replace(/[.,]+$/, "")));
      for (const m of times.slice(0, 2).reverse()) t = t.slice(0, m.index) + "\u0001" + t.slice(m.index + m[0].length);
      t = t.replace(/\u0001\s*(?:and|&|,)\s*\u0001/, "\u0001");
    }
    // "Sunday service", "Friday night prayer": a name, not when.
    const date = [...t.matchAll(DATE)].find((m) => !/^(?:sun|sat|may|mar|march|second|last)$/i.test(m[0].trim()) && !(/^[a-z]+day$/i.test(m[0].trim()) && /^\s+(?:service|school|worship|night|morning|evening|vigil|fellowship|bible study|prayers?)\b/i.test(t.slice(m.index + m[0].length))));
    if (date && !day) {
      day = tidyDate(date[0]);
      mark(date[0].trim().replace(/^on\s+/i, "").replace(/[.,]+$/, ""));
      t = t.slice(0, date.index) + "\u0001" + t.slice(date.index + date[0].length);
    }
    return t;
  };
  for (const l of lines) {
    const t = clean(l.text);
    const field = LABEL.exec(t);
    if (!field && l.detail) {
      // "📍 Main auditorium"
      const rest = trimEnds(take(t).replace(/\u0001/g, " "));
      if (/\p{L}{2}/u.test(rest)) fields.push(cap(soften(rest)));
      continue;
    }
    if (field) {
      const rest = trimEnds(take(field[2]).replace(/\u0001/g, " "));
      if (!rest) continue;
      if (/^(?:theme|topic)$/i.test(field[1])) fields.unshift(`“${soften(rest).replace(/^["“]|["”]$/g, "")}”`);
      else if (/^(?:date|day|time|when)$/i.test(field[1])) continue;
      else if (/^(?:venue|place|location|where)$/i.test(field[1])) fields.push(cap(soften(rest)));
      else fields.push(`${cap(field[1].toLowerCase())}: ${rest}`);
    } else said.push(take(t));
  }
  // The title: what it is, up to when it is ("…holds this Wednesday"), or a colon or dash.
  const words = said.join("\n");
  const [firstLine = "", ...others] = words.split("\n");
  const sentence = /^(.*?(?:[a-z\u0001)]{2}|\u0001))[.!?](?=\s|$)([\s\S]*)$/i.exec(firstLine);
  let head = (sentence ? sentence[1] : firstLine).replace(LEAD, "").replace(LEAD, "");
  const tail: string[] = [];
  const colon = /^([^:\u0001]{3,48})(?::\s+|\s+[-–—]\s+)(.+)$/.exec(head);
  const turn = TURN.exec(head);
  const when = head.indexOf("\u0001");
  if (colon && (!turn || colon[1].length <= turn.index)) {
    head = colon[1];
    tail.push(colon[2]);
  } else if (turn && turn.index > 2 && (when >= 0 || head.length > 48)) {
    tail.push(head.slice(turn.index + turn[0].length));
    head = head.slice(0, turn.index);
  } else if (when > 2) {
    tail.push(head.slice(when));
    head = head.slice(0, when);
  }
  const plainly = (t: string) => trimEnds(t.replace(/\u0001/g, " "));
  // Nothing about when: its own words, whole ("For counselling, call…").
  let title = day || time ? plainly(head).replace(ARTICLE, "") : head.trim().replace(/[\s,;:\-–—]+$/, "");
  const lineParts = [...tail, ...(sentence ? [sentence[2]] : []), ...others]
    .flatMap((t) => t.split(/(?<=[a-z\u0001)]{2}[.!?])\s+/i))
    .map((t) => plainly(t).replace(/^in the\s+/i, "").replace(/^the\s+(?=[a-z\s]{3,30}$)/i, ""))
    .filter((t) => /\p{L}{2}/u.test(t) && !SIGNED.test(t));
  if (!title && lineParts.length) title = lineParts.shift()!.replace(ARTICLE, "");
  // Only a day or a time: more about the one before ("Service times", then a line for each).
  if (!title) return day || time ? [{ kind: "say", title: "", line: [day, time].filter(Boolean).join(", ") }] : [];
  title = soften(cap(title)).replace(/[.:]+$/, "");
  const parts = [...lineParts.map((t) => soften(cap(t))), ...fields];
  const line = parts
    .map((p, i) => (i < parts.length - 1 && !/[.!?”]$/.test(p) ? `${p}.` : p))
    .join(" ")
    .slice(0, 180);
  const finished = line && parts.length > 1 && !/[.!?”]$/.test(line) ? `${line}.` : line;
  return [day || time ? { kind: "event", title, day, time, line: finished } : { kind: "say", title, line: finished }];
}
