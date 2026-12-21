// Turns transcript text into tokens with character offsets, folding spoken
// numbers into numeric tokens: "one hundred and nineteen" -> 119,
// "twenty three" -> 23, "three sixteen" -> 3, 16.

export interface Token {
  /** Lowercased text, or the digits for a number token. */
  text: string;
  /** Numeric value when the token is a number (digits or words). */
  num?: number;
  /** Said with "hundred" ("one hundred and ninety four"): one number, never digits run together. */
  hundred?: boolean;
  /** True when the token is punctuation such as ":" or ",". */
  punct?: boolean;
  start: number;
  end: number;
}

const UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
};
const TEENS: Record<string, number> = {
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

// (A digit glued to a units word, "6seven", is one token: tokenize reads it as 67.)
const TOKEN_RE = /\b[1-9](?:one|two|three|four|five|six|seven|eight|nine)\b|\d+(?:st|nd|rd|th)?|[a-z]+(?:'[a-z]+)?|[:,.;\-–—]/gi;

function rawTokens(text: string): Token[] {
  const out: Token[] = [];
  for (const m of text.matchAll(TOKEN_RE)) {
    const t = m[0].toLowerCase();
    const start = m.index!;
    const tok: Token = { text: t, start, end: start + t.length };
    if (/^\d+$/.test(t)) tok.num = Number(t);
    else if (/^[:,.;\-–—]$/.test(t)) tok.punct = true;
    out.push(tok);
  }
  return out;
}

const isWordNum = (t: string) => t in UNITS || t in TEENS || t in TENS || t === "hundred";

// Reads one spoken number starting at i. Returns its value and how many
// tokens it used, or null when tokens[i] does not start a number.
function readSpokenNumber(tokens: Token[], i: number): { value: number; used: number } | null {
  let j = i;
  let value = 0;
  const w = (k: number) => tokens[k]?.text;

  // [units] hundred [and]
  if (w(j) === "hundred" || (w(j)! in UNITS && w(j + 1) === "hundred")) {
    const lead = w(j) === "hundred" ? 1 : UNITS[w(j)!];
    j += w(j) === "hundred" ? 1 : 2;
    value = lead * 100;
    if (w(j) === "and" && isWordNum(w(j + 1) ?? "") && w(j + 1) !== "hundred") j += 1;
  }

  const t = w(j);
  if (t !== undefined && t in TENS) {
    value += TENS[t];
    j += 1;
    const u = w(j);
    if (u !== undefined && u in UNITS && UNITS[u] > 0) {
      value += UNITS[u];
      j += 1;
    }
  } else if (t !== undefined && t in TEENS) {
    value += TEENS[t];
    j += 1;
  } else if (t !== undefined && t in UNITS && !(value > 0 && UNITS[t] === 0)) {
    value += UNITS[t];
    j += 1;
  }

  if (j === i) return null;
  // "hundred and" with nothing after leaves a dangling "and": hand it back.
  if (tokens[j - 1].text === "and") j -= 1;
  return { value, used: j - i };
}

// "twenty-one" must not read as the range 20 to 1. Swapping the hyphen for a
// space keeps every character offset where it was.
const HYPHENATED_TENS = /\b(twenty|thirty|forty|fourty|fifty|sixty|seventy|eighty|ninety)-(?=(one|two|three|four|five|six|seven|eight|nine)\b)/gi;

// "6seven": the transcriber, mid-sentence, sometimes writes a tens word as
// its digit and glues the units word to it ("Psalm sixty seven" came as
// "Psalm 6seven", and Psalm 6 was found; "nine forty five" as "nine: 4five").
// Read as the number it was: 67, 45.
const GLUED_TENS = /^([1-9])(one|two|three|four|five|six|seven|eight|nine)$/i;
const UNIT_VALUE: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };

// "One one nine", "one zero five", "one o six": a number said digit by
// digit. At Hope Nation (2026-11-22) "Psalms one one nine" put up Psalm 1:1
// and "verse one zero three" verse 1. Only from "one", three digits and no
// more: Psalm chapters and Psalm 119's verses (to 176) are the only numbers
// over 99 a Bible reference needs, and "Genesis one one" stays 1:1.
const DIGIT: Record<string, number> = { zero: 0, o: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
function digitByDigit(raw: Token[], i: number): number | null {
  const d = (k: number) => (raw[k] && raw[k].num === undefined ? DIGIT[raw[k].text] : undefined);
  if (raw[i]?.text !== "one") return null;
  const b = d(i + 1);
  const c = d(i + 2);
  if (b === undefined || c === undefined || d(i + 3) !== undefined) return null;
  // "O" and "oh" are a zero only between digits: "one o one", not "one o" at the end.
  if (raw[i + 2].text === "o" || raw[i + 2].text === "oh") return null;
  return 100 + b * 10 + c;
}

// "John, the third chapter, the twenty seventh verse" (Sons of God is Zion,
// 2026-11-22: heard as nothing): an ordinal before "chapter" or "verse" is
// its number, as if said "chapter three", "verse twenty seven". Only there:
// "First Kings" and "the third day" stay as they are.
const ORDINAL_UNITS: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9 };
const ORDINAL_WORDS: Record<string, number> = {
  ...ORDINAL_UNITS, tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19,
  twentieth: 20, thirtieth: 30, fortieth: 40, fiftieth: 50, sixtieth: 60, seventieth: 70, eightieth: 80, ninetieth: 90, hundredth: 100,
};
const ORDINAL_TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const PLACE_KW = new Set(["chapter", "chapters", "verse", "verses"]);
/** An ordinal at i ("third", "twenty seventh", "27th"): its value and how many tokens it takes. */
export function readOrdinal(raw: Token[], i: number): { value: number; used: number } | null {
  const t = raw[i]?.text ?? "";
  const digits = t.match(/^(\d+)(?:st|nd|rd|th)$/);
  if (digits) return { value: Number(digits[1]), used: 1 };
  if (t in ORDINAL_WORDS) return { value: ORDINAL_WORDS[t], used: 1 };
  const next = raw[i + 1]?.text ?? "";
  if (t in ORDINAL_TENS && next in ORDINAL_UNITS) return { value: ORDINAL_TENS[t] + ORDINAL_UNITS[next], used: 2 };
  return null;
}

export function tokenize(text: string): Token[] {
  const raw = rawTokens(text.replace(HYPHENATED_TENS, "$1 "));
  const out: Token[] = [];
  for (let i = 0; i < raw.length; ) {
    const ord = readOrdinal(raw, i);
    const kw = ord ? raw[i + ord.used] : undefined;
    // Not when "chapter" has its own number after it: "first, chapter twenty seven" (Hope Nation) is chapter 27.
    const after = kw ? raw[i + ord!.used + 1] : undefined;
    const ownNumber = !!after && (after.num !== undefined || isWordNum(after.text));
    if (ord && kw && PLACE_KW.has(kw.text) && !ownNumber) {
      // "the third chapter" read as "chapter 3" (each token keeps its place in the text).
      out.push(kw, { text: String(ord.value), num: ord.value, start: raw[i].start, end: raw[i + ord.used - 1].end });
      i += ord.used + 1;
      continue;
    }
    const said = digitByDigit(raw, i);
    if (said !== null) {
      out.push({ text: String(said), num: said, start: raw[i].start, end: raw[i + 2].end });
      i += 3;
      continue;
    }
    const glued = raw[i].num === undefined ? raw[i].text.match(GLUED_TENS) : null;
    if (glued) {
      const value = Number(glued[1]) * 10 + UNIT_VALUE[glued[2].toLowerCase()];
      out.push({ ...raw[i], text: String(value), num: value });
      i += 1;
      continue;
    }
    if (raw[i].num === undefined && isWordNum(raw[i].text)) {
      const n = readSpokenNumber(raw, i);
      if (n) {
        const first = raw[i];
        const last = raw[i + n.used - 1];
        const hundred = raw.slice(i, i + n.used).some((t) => t.text === "hundred");
        out.push({ text: String(n.value), num: n.value, start: first.start, end: last.end, ...(hundred && { hundred }) });
        i += n.used;
        continue;
      }
    }
    out.push(raw[i]);
    i += 1;
  }
  return out;
}
