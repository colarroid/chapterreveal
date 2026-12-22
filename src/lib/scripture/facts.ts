// Facts preachers ask for in the middle of a sermon, or stop to check ("I think he ruled for either
// sixteen or twelve years, let me fact check that", Hope Nation, 2026-12-20): how long a king
// reigned, how old someone was, how many there were, who it was. Answered here at once, with no
// internet and no AI; what isn't here goes to the AI (lib/live/question-ai.ts).
//
// Each has who it's about, the words that ask for it, the answer, where it is, and the KJV's own
// words there: a test checks every one against the text.

import { KJV_SHAPE } from "./kjv-shape";
import { parseSearch, type VerseRef } from "./parser";

export interface Fact {
  who: RegExp;
  what: RegExp;
  answer: string;
  ref: string;
  /** The verse's own words for it: lit up when the verse is shown. */
  has: string;
}

const REIGN = "reign\\w*|rul(?:e|ed|ing)|became king|become king|(?:was|as|been) king|on the throne|how old|years old|what age";
const LIVED = "(?:how old|how long|how many years|years|age|lived?).{0,40}(?:liv\\w+|die\\w*|death|lifespan|age)|(?:liv\\w+|die\\w*|death|lifespan).{0,40}(?:how old|how long|how many years|years|age)|how long .{0,20}live|how old was";
const f = (who: string, what: string, answer: string, ref: string, has: string): Fact => ({ who: new RegExp(`\\b(?:${who})\\b`, "gi"), what: new RegExp(`\\b(?:${what})`, "i"), answer, ref, has });
/** A king's age when he began, and how long he reigned. */
const king = (who: string, answer: string, ref: string, has: string) => f(who, REIGN, answer, ref, has);

export const FACTS: Fact[] = [
  // Kings. (Names as they're also misheard.)
  king("rehoboam", "King at 41, reigned 17 years", "1 Kings 14:21", "reigned seventeen years"),
  king("abijah|abijam", "Reigned 3 years", "2 Chronicles 13:2", "reigned three years"),
  king("asa", "Reigned 41 years", "1 Kings 15:10", "forty and one years reigned he"),
  king("jehoshaphat", "King at 35, reigned 25 years", "1 Kings 22:42", "reigned twenty and five years"),
  king("athaliah", "Ruled 6 years", "2 Kings 11:3", "six years"),
  king("joash|jehoash", "King at 7, reigned 40 years", "2 Chronicles 24:1", "seven years old"),
  king("amaziah", "King at 25, reigned 29 years", "2 Chronicles 25:1", "reigned twenty and nine years"),
  king("uzziah|azariah", "King at 16, reigned 52 years", "2 Chronicles 26:3", "reigned fifty and two years"),
  king("jotham", "King at 25, reigned 16 years", "2 Chronicles 27:1", "reigned sixteen years"),
  king("ahaz|eaz|ahas", "King at 20, reigned 16 years", "2 Kings 16:2", "reigned sixteen years"),
  king("hezekiah", "King at 25, reigned 29 years", "2 Chronicles 29:1", "reigned nine and twenty years"),
  king("manasseh", "King at 12, reigned 55 years", "2 Kings 21:1", "reigned fifty and five years"),
  king("amon", "King at 22, reigned 2 years", "2 Kings 21:19", "reigned two years"),
  king("josiah", "King at 8, reigned 31 years", "2 Kings 22:1", "reigned thirty and one years"),
  king("jehoahaz", "King at 23, reigned 3 months", "2 Kings 23:31", "reigned three months"),
  king("jehoiakim", "King at 25, reigned 11 years", "2 Kings 23:36", "reigned eleven years"),
  king("jehoiachin", "King at 18, reigned 3 months", "2 Kings 24:8", "eighteen years old"),
  king("zedekiah", "King at 21, reigned 11 years", "2 Kings 24:18", "reigned eleven years"),
  king("jeroboam", "Reigned 22 years", "1 Kings 14:20", "two and twenty years"),
  king("omri", "Reigned 12 years", "1 Kings 16:23", "twelve years"),
  king("ahab", "Reigned 22 years", "1 Kings 16:29", "twenty and two years"),
  king("jehu", "Reigned 28 years", "2 Kings 10:36", "twenty and eight years"),
  king("hoshea", "Reigned 9 years", "2 Kings 17:1", "nine years"),
  king("solomon", "Reigned 40 years", "1 Kings 11:42", "forty years"),
  king("david", "King at 30, reigned 40 years", "2 Samuel 5:4", "thirty years old when he began to reign"),
  king("saul", "Reigned 40 years", "Acts 13:21", "forty years"),
  f("ahaz|eaz|ahas", "two kings|kings? .{0,40}(?:oppos|fight|against|attack)|(?:oppos|fight|against|attack)\\w* .{0,40}kings?|trying to find the name", "Rezin of Syria and Pekah of Israel", "Isaiah 7:1", "Rezin the king of Syria, and Pekah"),
  f("esther|ahasuerus|xerxes", "provinces", "127 provinces", "Esther 1:1", "hundred and seven and twenty provinces"),

  // How long they lived, and how old they were.
  f("adam", LIVED, "930 years", "Genesis 5:5", "nine hundred and thirty years"),
  f("seth", LIVED, "912 years", "Genesis 5:8", "nine hundred and twelve years"),
  f("enoch", LIVED, "365 years, then God took him", "Genesis 5:23", "three hundred sixty and five years"),
  f("methuselah", LIVED, "969 years", "Genesis 5:27", "nine hundred sixty and nine years"),
  f("noah", "flood.{0,60}(?:how old|age|years)|(?:how old|age|years).{0,60}flood", "600 years old when the flood came", "Genesis 7:6", "six hundred years old"),
  f("noah", LIVED, "950 years", "Genesis 9:29", "nine hundred and fifty years"),
  f("abra(?:ha)?m", "(?:how old|what age|years old).{0,60}(?:left|leave|leav|called|haran|depart)|(?:left|leave|leav|called|haran|depart).{0,60}(?:how old|what age|years old)", "75 when he left Haran", "Genesis 12:4", "seventy and five years old"),
  f("abra(?:ha)?m", "(?:how old|age|years).{0,60}isaac|isaac.{0,60}(?:how old|age|years)", "100 when Isaac was born", "Genesis 21:5", "hundred years old"),
  f("abra(?:ha)?m", "(?:how old|age|years).{0,60}ishmael|ishmael.{0,60}(?:how old|age|years)", "86 when Ishmael was born", "Genesis 16:16", "fourscore and six years old"),
  f("abra(?:ha)?m", LIVED, "175 years", "Genesis 25:7", "hundred threescore and fifteen years"),
  f("sarah|sarai", "(?:how old|age|years).{0,60}(?:isaac|birth|born|conceiv|pregnan|child)|(?:isaac|birth|born|conceiv|pregnan|child).{0,60}(?:how old|age|years old)", "90 years old", "Genesis 17:17", "ninety years old"),
  f("sarah|sarai", LIVED, "127 years", "Genesis 23:1", "hundred and seven and twenty years old"),
  f("isaac", "(?:how old|age|years).{0,60}(?:marr|rebe)|(?:marr|rebe).{0,60}(?:how old|age|years)", "40 when he married Rebekah", "Genesis 25:20", "forty years old"),
  f("isaac", LIVED, "180 years", "Genesis 35:28", "hundred and fourscore years"),
  f("jacob", "(?:how (?:many|long)|years).{0,60}(?:rachel|laban)|(?:rachel|laban).{0,60}(?:how (?:many|long)|years)", "7 years for Rachel, then 7 more", "Genesis 29:20", "seven years"),
  f("jacob", LIVED, "147 years", "Genesis 47:28", "hundred forty and seven years"),
  f("joseph", "(?:how old|age|years).{0,60}(?:sold|dream|coat|feeding|slave)|(?:sold|dream|coat|slave).{0,60}(?:how old|age|years old)", "17 years old", "Genesis 37:2", "seventeen years old"),
  f("joseph", "(?:how old|age|years).{0,60}(?:pharaoh|prime minister|governor|palace|stood before|throne)|(?:pharaoh|prime minister|governor|palace|throne).{0,60}(?:how old|age|years old)", "30 when he stood before Pharaoh", "Genesis 41:46", "thirty years old"),
  f("joseph", "(?:how much|sold for|pieces|silver).{0,40}|sold .{0,30}for", "20 pieces of silver", "Genesis 37:28", "twenty pieces of silver"),
  f("joseph", LIVED, "110 years", "Genesis 50:26", "hundred and ten years old"),
  f("moses", "(?:how old|age|years).{0,60}pharaoh|pharaoh.{0,60}(?:how old|years old)", "80 when he spoke to Pharaoh", "Exodus 7:7", "fourscore years old"),
  f("moses", "(?:how (?:many|long)|days).{0,60}(?:mountain|mount|sinai)|(?:mountain|mount|sinai).{0,60}(?:how (?:many|long)|days)", "40 days and 40 nights", "Exodus 24:18", "forty days and forty nights"),
  f("moses", LIVED, "120 years", "Deuteronomy 34:7", "hundred and twenty years old"),
  f("joshua", LIVED, "110 years", "Joshua 24:29", "hundred and ten years old"),
  f("caleb", "(?:how old|age|years old).{0,60}(?:mountain|strong|promis|land)|(?:mountain|strong|promis|land).{0,60}(?:how old|years old)", "85, and as strong as at 40", "Joshua 14:10", "fourscore and five years old"),
  f("eli", LIVED, "98 years old", "1 Samuel 4:15", "ninety and eight years old"),
  f("jesus|christ", "(?:how old|age|years old).{0,60}(?:ministry|baptis|began|start)|(?:ministry|baptis|began|start).{0,60}(?:how old|age|years old)", "About 30", "Luke 3:23", "about thirty years of age"),
  f("jesus|christ", "(?:how old|age|years old).{0,60}(?:temple|teachers|doctors)|(?:temple|teachers|doctors).{0,60}(?:how old|years old)", "12 years old", "Luke 2:42", "twelve years old"),
  f("jairus", "how old|age|years old", "About 12", "Luke 8:42", "about twelve years of age"),
  f("anna", "how old|age|years", "A widow of about 84 years", "Luke 2:37", "fourscore and four years"),

  // How many, how long, how big.
  f("goliath", "how (?:tall|high|big)|height|cubits|feet", "Six cubits and a span", "1 Samuel 17:4", "six cubits and a span"),
  f("david", "how many stones|(?:five|four|three) (?:smooth )?stones", "5 smooth stones", "1 Samuel 17:40", "five smooth stones"),
  f("jesse", "how many (?:sons|children|boys)|(?:seven|eight) (?:sons|children|boys)", "8 sons", "1 Samuel 17:12", "eight sons"),
  f("jacob|israel", "how many (?:sons|boys)|(?:eleven|twelve|thirteen) sons", "12 sons", "Genesis 35:22", "sons of Jacob were twelve"),
  f("job", "how many (?:children|sons|daughters)|(?:sons|children) .{0,20}did he have", "7 sons and 3 daughters", "Job 1:2", "seven sons and three daughters"),
  f("job", "how (?:many|long).{0,40}(?:liv|years|after)", "140 years after his trial", "Job 42:16", "hundred and forty years"),
  f("gideon|midianites", "how many (?:men|soldiers|people|were)|(?:how many|number).{0,40}(?:left|army|fight|fought)", "300 men", "Judges 7:7", "three hundred men that lapped"),
  f("solomon", "how many wives|(?:hundred|thousand) wives|wives .{0,20}how many|concubines", "700 wives and 300 concubines", "1 Kings 11:3", "seven hundred wives, princesses, and three hundred concubines"),
  f("solomon|temple", "how (?:long|many years).{0,40}(?:build|built)|(?:build|built).{0,40}how (?:long|many years)", "7 years", "1 Kings 6:38", "seven years in building"),
  f("israel\\w*|children of israel", "how (?:long|many years).{0,60}(?:egypt|slave|bondage|captiv)|(?:years|four hundred).{0,40}(?:egypt|bondage)", "430 years", "Exodus 12:40", "four hundred and thirty years"),
  f("israel\\w*|children of israel|wilderness", "how (?:long|many years).{0,60}(?:wilderness|desert|manna)|manna .{0,40}(?:years|how long)", "40 years", "Exodus 16:35", "forty years"),
  f("spies", "how many", "12: one from every tribe", "Deuteronomy 1:23", "twelve men"),
  f("jericho", "how many (?:times|days)|(?:six|seven|thirteen) (?:times|days)", "Once a day for 6 days, 7 times on the seventh", "Joshua 6:15", "seven times"),
  f("noah|flood|ark", "how (?:many days|long).{0,40}(?:rain|flood)|(?:rain|flood)\\w*.{0,40}how (?:many days|long)", "40 days and 40 nights", "Genesis 7:12", "forty days and forty nights"),
  f("ark|noah", "how many (?:people|souls|were)", "8 souls", "1 Peter 3:20", "eight souls were saved"),
  f("jonah", "how (?:long|many days)|(?:days|nights).{0,40}(?:fish|whale|belly)", "3 days and 3 nights", "Jonah 1:17", "three days and three nights"),
  f("nineveh", "how many people|population|people .{0,30}in", "More than 120,000", "Jonah 4:11", "sixscore thousand persons"),
  f("daniel", "how many times.{0,40}pray|pray\\w*.{0,40}how many times", "3 times a day", "Daniel 6:10", "three times a day"),
  f("daniel", "how (?:long|many days).{0,60}(?:fast|vegetable|pulse|water|angel|delay)|(?:ten|twenty one|21|10) days", "10 days on vegetables (Daniel 1); 21 days before the angel came", "Daniel 10:13", "one and twenty days"),
  f("naaman", "how many times", "7 times", "2 Kings 5:14", "seven times"),
  f("elijah", "how many times.{0,60}(?:rain|servant|cloud|sea|pray)|(?:cloud|sea|servant).{0,60}how many times", "7 times", "1 Kings 18:43", "Go again seven times"),
  f("elijah", "how long.{0,60}rain|rain.{0,60}(?:how long|how many years|three and a half|three years)", "3 years and 6 months", "James 5:17", "three years and six months"),
  f("elijah", "how many prophets|prophets of baal .{0,20}how many|(?:four hundred).{0,20}prophets", "450 prophets of Baal", "1 Kings 18:22", "four hundred and fifty men"),
  f("lazarus", "how (?:long|many days)|(?:three|four) days", "4 days", "John 11:39", "four days"),
  f("jesus|christ", "how (?:long|many days).{0,40}(?:fast|wilderness)|fast\\w*.{0,40}(?:how long|how many days)", "40 days and 40 nights", "Matthew 4:2", "forty days and forty nights"),
  f("jesus|christ|resurrection", "how (?:long|many days).{0,60}(?:after|resurrect|rose|ascen)|(?:resurrect\\w*|rose).{0,60}how (?:long|many days)", "40 days", "Acts 1:3", "forty days"),
  f("judas", "how much|pieces|silver|coins", "30 pieces of silver", "Matthew 26:15", "thirty pieces of silver"),
  f("lepers?", "how many", "10 were healed, 1 came back", "Luke 17:17", "Were there not ten cleansed? but where are the nine?"),
  f("issue of blood|bleeding", "how (?:long|many years)|(?:ten|twelve|eighteen) years", "12 years", "Mark 5:25", "twelve years"),
  f("bethesda|bethsaida|pool", "how (?:long|many years)|(?:thirty|38).{0,8} years", "38 years", "John 5:5", "thirty and eight years"),
  f("bent over|spirit of infirmity|bowed", "how (?:long|many years)|(?:twelve|eighteen) years", "18 years", "Luke 13:11", "eighteen years"),
  f("fed|feeding|loaves|fishes", "how many (?:loaves|fish)", "5 loaves and 2 fishes", "Matthew 14:17", "five loaves, and two fishes"),
  f("fed|feeding|loaves|fishes", "how many baskets|baskets .{0,20}how many", "12 baskets", "Matthew 14:20", "twelve baskets full"),
  f("fed|feeding|loaves|fishes", "how many (?:people|men|were)", "About 5,000 men, besides women and children", "Matthew 14:21", "five thousand men"),
  f("forgive\\w*", "how many times|how often|seventy", "Seventy times seven", "Matthew 18:22", "seventy times seven"),
  f("upper room", "how many", "About 120", "Acts 1:15", "an hundred and twenty"),
  f("pentecost", "how many (?:people|souls|were)", "About 3,000 souls", "Acts 2:41", "three thousand souls"),
  f("paul", "how many (?:times|stripes|lashes).{0,60}(?:beat|stripes|lash|whip|jew)?|(?:thirty nine|39|forty) (?:stripes|lashes)", "Five times 39 stripes, three times beaten with rods", "2 Corinthians 11:24", "five times received I forty stripes save one"),
  f("one day|a day", "how many years.{0,40}(?:god|lord|day)|(?:god|lord).{0,40}how many years|thousand years", "1,000 years", "2 Peter 3:8", "a thousand years"),
  f("man|we", "how many years.{0,30}(?:bible|god|man).{0,20}(?:live|promis)|seventy years|threescore", "70, or 80 by strength", "Psalm 90:10", "threescore years and ten"),

  // Who it was.
  f("joseph|pharaoh", "(?:who|which one) .{0,30}(?:forgot|remember)|(?:butler|baker|cupbearer).{0,30}\\bor\\b.{0,30}(?:butler|baker|cupbearer)", "The butler (cupbearer) forgot Joseph; the baker was hanged", "Genesis 40:23", "chief butler"),
  f("silver (?:and|or) gold", "who|which|what's the (?:guy|name|man)|name", "Peter, to the lame man at the temple gate", "Acts 3:6", "Peter"),
  f("david", "(?:who|which prophet|prophet) .{0,40}(?:confront|rebuk|thou art the man|you are the man|bathsheba)|(?:you are|thou art) the man", "Nathan the prophet", "2 Samuel 12:7", "Nathan said to David"),
  f("saul", "(?:who|which prophet) .{0,40}anoint", "Samuel", "1 Samuel 10:1", "Samuel took a vial of oil"),
  f("bathsheba", "husband|(?:who|what).{0,40}married|name of the man", "Uriah the Hittite", "2 Samuel 11:3", "Uriah the Hittite"),
  f("david", "(?:who|name).{0,40}(?:his father|father of david)|david's father", "Jesse", "1 Samuel 17:12", "Jesse"),
  f("samuel", "(?:who|name).{0,30}mother|mother.{0,30}(?:who|name)", "Hannah", "1 Samuel 1:20", "Hannah"),
  f("john the baptist", "(?:who|name).{0,40}(?:mother|father|parents)|(?:mother|father|parents).{0,30}(?:who|name)", "Zacharias and Elisabeth", "Luke 1:13", "Elisabeth"),
  f("timothy", "(?:who|name).{0,40}(?:mother|grandmother)|(?:mother|grandmother).{0,30}(?:who|name)", "Grandmother Lois, mother Eunice", "2 Timothy 1:5", "Lois, and thy mother Eunice"),
  f("naaman", "servant.{0,40}(?:name|who|lepr)|(?:who|name).{0,40}(?:servant|got the leprosy)", "Gehazi, Elisha's servant", "2 Kings 5:27", "leper"),
  f("elisha", "servant.{0,40}(?:name|who)|(?:who|name).{0,40}servant", "Gehazi", "2 Kings 4:12", "Gehazi"),
  f("judas", "(?:who|name).{0,40}(?:replac|took his place|chosen)|replac\\w*.{0,40}(?:who|name)", "Matthias", "Acts 1:26", "Matthias"),
  f("cross", "(?:who|name|man).{0,40}(?:carr|help|bear)\\w*.{0,30}cross|carr\\w+ (?:his|the) cross.{0,20}(?:who|name)", "Simon of Cyrene", "Luke 23:26", "Simon, a Cyrenian"),
  f("body of jesus|tomb|bury|buried jesus", "who .{0,60}(?:body|bur|tomb)|(?:name|man).{0,40}(?:tomb|bur)", "Joseph of Arimathaea", "Matthew 27:57", "named Joseph"),
  f("ear", "(?:who|which disciple|name).{0,40}\\bear\\b|\\bear\\b.{0,30}(?:whose|who|name)", "Peter cut it off; the servant was Malchus", "John 18:10", "Malchus"),
  f("moses", "(?:who|name).{0,40}(?:wife|marr)|(?:wife|marr\\w+).{0,30}(?:who|name)", "Zipporah", "Exodus 2:21", "Zipporah"),
  f("moses", "(?:who|name).{0,40}father[- ]in[- ]law|father[- ]in[- ]law.{0,30}(?:who|name)", "Jethro", "Exodus 3:1", "Jethro his father in law"),
  f("moses", "(?:who|which).{0,40}(?:held|hold|lifted)\\w*.{0,20}hands?|hands?.{0,40}(?:who|held)", "Aaron and Hur", "Exodus 17:12", "Aaron and Hur"),
  f("samson", "(?:how much|pieces|silver).{0,40}|sold .{0,20}for", "1,100 pieces of silver from each lord", "Judges 16:5", "eleven hundred pieces of silver"),
  f("naomi", "(?:who|name).{0,40}(?:sons|daughters?[- ]in[- ]law)|(?:sons|daughters?[- ]in[- ]law).{0,30}(?:who|name)", "Sons Mahlon and Chilion; daughters-in-law Orpah and Ruth", "Ruth 1:4", "Orpah"),
  f("furnace|nebuchadnezzar|shadrach", "(?:three|who|name).{0,40}(?:hebrew|boys|furnace)", "Shadrach, Meshach and Abed-nego", "Daniel 3:23", "Shadrach, Meshach, and Abed-nego"),
  f("ahab", "(?:whose|who|name).{0,40}vineyard|vineyard.{0,30}(?:whose|who|name)", "Naboth the Jezreelite", "1 Kings 21:1", "Naboth the Jezreelite"),
  f("emmanuel|immanuel", "mean", "God with us", "Matthew 1:23", "God with us"),
  f("ebenezer|eben-ezer", "mean", "Stone of help: “Hitherto hath the LORD helped us”", "1 Samuel 7:12", "Hitherto hath the LORD helped us"),
  f("ichabod", "mean", "The glory is departed", "1 Samuel 4:21", "The glory is departed"),
  f("jabez", "mean|why.{0,30}name", "His mother bore him with sorrow", "1 Chronicles 4:9", "bare him with sorrow"),
  f("golgotha|calvary", "mean", "Place of a skull", "Matthew 27:33", "a place of a skull"),
];

/** Said of someone just talked about: "how long did he reign?" */
const PRONOUN = /\b(?:he|him|his|she|her|they|them|their|it|that|this|these|those)\b/i;
/** Asked of the people, or about the preacher, not of the one just named. */
const YOU = /\b(?:you|your|yours|my|our|(?:did|do|have|had|was|were|am|are|can|should) (?:i|we))\b/i;
const OF_YOU = /\bhow (?:many|much) of (?:you|us|them)\b/i;
/** Looked for who it's about this far back. */
const BACK_CHARS = 350;

const refs = new Map<string, VerseRef>();

/** The fact `asked` is after, given what was said before it. */
export function factFor(asked: string, before = ""): { answer: string; ref: VerseRef; mark: string } | null {
  const q = asked.replace(/’/g, "'");
  const back = before.replace(/’/g, "'").slice(-BACK_CHARS);
  if (OF_YOU.test(q)) return null;
  const all = `${back} ${q}`;
  let best: { fact: Fact; at: number } | null = null;
  for (const fact of FACTS) {
    if (!fact.what.test(q)) continue;
    // The one named last, in the question itself when it names anyone.
    const at = [...all.matchAll(fact.who)].at(-1)?.index;
    if (at === undefined || (at < back.length && (!PRONOUN.test(q) || YOU.test(q)))) continue;
    if (!best || at > best.at) best = { fact, at };
  }
  if (!best) return null;
  const { fact } = best;
  const ref = refs.get(fact.ref) ?? parseSearch(fact.ref, KJV_SHAPE);
  if (!ref) return null;
  refs.set(fact.ref, ref);
  return { answer: fact.answer, ref, mark: fact.has };
}
