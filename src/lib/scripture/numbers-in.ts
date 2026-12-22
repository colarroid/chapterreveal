// The numbers in a verse or an answer, by value.

const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, score: 20, threescore: 60, fourscore: 80, sixscore: 120 };
const valueOf = (w: string): number | undefined => (/^\d+$/.test(w) ? Number(w) : ONES.includes(w) ? ONES.indexOf(w) : TENS[w]);

/**
 * The numbers said in `text`, however it's written: "sixteen", "16", "five and twenty", "an hundred
 * threescore and fifteen", "1,000". Not a lone "one", which is mostly somebody.
 */
export function numbersIn(text: string): Set<number> {
  const words = text.toLowerCase().replace(/(\d),(?=\d{3})/g, "$1").match(/[a-z]+|\d+|[.,;:?!]/g) ?? [];
  const out = new Set<number>();
  let total = 0;
  let part: number | null = null;
  const end = () => {
    if (part !== null && !(total + part === 1)) out.add(total + part);
    total = 0;
    part = null;
  };
  words.forEach((w, i) => {
    const v = valueOf(w);
    if (v !== undefined) part = (part ?? 0) + v;
    else if (w === "hundred") part = (part || 1) * 100;
    else if (w === "thousand") {
      total += (part || 1) * 1000;
      part = 0;
    } else if (!(w === "and" && part !== null && valueOf(words[i + 1] ?? "") !== undefined)) end();
  });
  end();
  return out;
}
