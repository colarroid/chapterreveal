// A real question the preacher wants the answer to: asked outright ("Who said that to David?", "How
// many of the lepers came back?"), or stopped over ("I think he ruled for either sixteen or twelve
// years, let me fact check that", "is it the butler or the baker?", "what's the guy that says silver
// and gold have I none?"). The answer is a card for the operator: at once from the facts here
// (lib/scripture/facts.ts), else from the AI (api/sermons/question). Never the screen by itself, and
// never a line stopped for the church to finish ("a son is what?"): the verse is up already.
//
// Most questions in a sermon aren't that: 3,617 in 93 services (2026-12-21), nearly all to the
// people ("How many of you are here?") or to make a point ("Who is like our God?"). This picks out,
// in the browser and for free, the one or two a service worth asking the AI about.

const NAMES =
  "jesus|christ|moses|abraham|abram|isaac|jacob|joseph|david|solomon|saul|paul|peter|john|james|mary|martha|elijah|elisha|daniel|noah|adam|eve|samuel|judah|israel|israelites|egypt|egyptians|jerusalem|jews|disciples?|apostles?|prophets?|pharaoh|goliath|gideon|samson|delilah|esther|mordecai|haman|ruth|naomi|boaz|job|jonah|judas|pilate|herod|angels?|tribes?|pharisees?|lepers?|virgins?|temple|tabernacle|jordan|babylon|hannah|eli|sarah|rebecca|rebekah|rachel|leah|lazarus|nicodemus|zacch\\w+|stephen|silas|timothy|barnabas|cain|abel|lot|esau|aaron|miriam|joshua|caleb|rahab|jericho|ahab|jezebel|nebuchadnezzar|shepherds?|wise men|bethlehem|nazareth|galilee|serpent|naaman|gehazi|hezekiah|isaiah|jeremiah|ezekiel|philistines?|samaritan|centurion|thomas|andrew|philip|matthew|mark|luke|cornelius|ananias|sapphira|rehoboam|abijah|asa|jehoshaphat|athaliah|joash|uzziah|azariah|jotham|ahaz|eaz|manasseh|josiah|jehoiakim|jehoiachin|zedekiah|jeroboam|omri|jehu|hoshea|goshen|methuselah|enoch|noah's ark|ark of the covenant|the ark|bible|scriptures?";
const NAME = new RegExp(`\\b(?:${NAMES})(?:'s)?\\b`, "i");
/** Said to the people, or about the preacher: not the Bible's to answer. */
const TO_THE_PEOPLE = /\b(?:you|your|yours|you're|i|i'm|i've|my|me|we|we're|us|our|neighbou?r|somebody|someone|anybody|everybody|today|this morning|tonight|church|pastor|media|minister|brother|sister)\b/i;
const OPENS = /^(?:who|whose|whom|what|where|which|when|how many|how much|how old|how long|how tall|how did)\b/i;
/** Asked to make a point, or about anything at all: no one answer. */
const NO_ANSWER =
  /^(?:what about|how much more|what if|where is (?:god|the lord|jesus)|who is (?:god|jesus|the lord|like|ready|here)|what is (?:god|jesus) (?:looking|doing|saying|to)|who (?:wants|can|will|would|else|is ready)|what (?:would|will|should|can|could) |what does (?:that|this|it|the (?:bible|scripture|word)) (?:say|mean|tell)|what (?:did|does|is|do) (?:the )?(?:bible|scripture|word|lord|god)\b.{0,25}$|what(?:'s| is) (?:that|the) scripture|(?:what|which) (?:is|was) the (?:second|first|third|next|other)|which (?:verse|chapter|scripture))\b/i;

/**
 * Clear enough on its own to have one answer: a number ("how many sons did Jacob have?"), a name ("who
 * was the mother of Samuel?"), a place. "What did Joseph do?" isn't, and neither is one that points
 * back at what was just said ("Who said that to David?"): the preacher knows, and it's not paid for.
 */
const CLEAR = /^(?:how (?:many|much|old|long|tall|big|far)\b|(?:who|whom|whose)\b|where (?:was|were|did)\b|(?:what|which) (?:was|is|were) the names?\b|(?:what|which) (?:king|prophet|river|mountain|city|town|country|tribe|year|book|disciple|apostle|judge|priest|animal|woman|man|prophetess|queen)\b)/i;
const POINTS_BACK = /\b(?:this|these|those|it|he|she|they|him|them|here|there|his|her|their)\b|\bthat(?= (?:to|for|in|on|at|from|with|about|the|was|is)\b|\s*[?,.]|$)/i;
/** Words with nothing of what's asked in them. */
const EMPTY = new Set("who whom whose what which where how many much old long the a an of to in on at for from by with and is are was were did does do has have had be been said say told tell god lord jesus christ bible scripture scriptures man men people person name names".split(" "));
const clear = (q: string) => CLEAR.test(q) && !POINTS_BACK.test(q) && new Set((q.toLowerCase().match(/[a-z]+/g) ?? []).filter((w) => !EMPTY.has(w))).size >= 2;

/** Numbers as they're said, for "sixteen or twelve". */
const NUM = "(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)(?:[ -](?:one|two|three|four|five|six|seven|eight|nine|hundred|thousand))*";
/** Asks for a check, whatever it's about. */
const CHECK = /\b(?:(?:let me|let's|please|help me|helped? me|can (?:someone|somebody|anybody)|(?:someone|somebody|anybody|media)(?: please)?(?: can| should| could)?)(?: (?:just|quickly|please|help me|helped me))* (?:fact[- ]?check|google|confirm (?:that|this|it|if|whether)|verify|find out (?!if you|whether you)|look (?:that|this|it) up)|(?:i'll|i will|we'll|need to|have to) fact[- ]?check)\b/i;
/** Not sure of a fact, when a name in the Bible is about. */
const UNSURE = new RegExp(
  [
    `\\b(?:either|is it|was it|were they|i think) (?:\\w+ ){0,3}?(?!one or two|two or three)${NUM}(?: years| days| times)? or ${NUM}\\b`,
    `\\b(?:is|was) it (?:the )?(?:butler|baker|cupbearer|${NAMES}) or (?:the )?(?:butler|baker|cupbearer|${NAMES})\\b`,
    "\\b(?:what's|what is|what was) (?:(?:the|that) name of (?:the|that) |the |that |his |her )(?:guy|man|woman|king|prophet|disciple|name)(?: again)?(?=\\s*[?.,]| that| who| of|$)",
    "\\b(?:trying to (?:find|remember|recall)|(?:can't|cannot|can not|don't|do not) (?:quite |even )?(?:remember|recall)|(?:i've|i have|i) (?:forgot|forgotten)) (?:the |his |her |their |that |what |who |which |how )(?:\\w+ ){0,3}?(?:name|names|king|prophet|man|guy|woman|years|old|many|long|number|theory|book)\\b",
    "\\b(?:what's|what is|where's|where is|what was|where was|which is) (?:that|the) (?:scripture|verse|passage)\\b.{0,12}\\b(?:says?|said|talks?|talked|where)\\b",
    "\\b(?:can't|cannot|can not|don't|do not) (?:quite |even )?(?:remember|recall) (?:the|that|which|what|where) (?:the )?(?:scripture|verse|passage|chapter)\\b",
    "\\b(?:correct me if i'm wrong|if i'm not mistaken|i stand to be corrected)\\b",
  ].join("|"),
  "i",
);
/** A theory or a saying whose author has slipped the preacher's mind: not in the Bible, still answerable. */
const WHOSE_IDEA = /\b(?:theor(?:y|ies)|economics|economist|science|scientist|philosopher|inventor|invented|discovered)\b/i;
const FORGOTTEN = /\b(?:i've forgotten|i have forgotten|i forgot|(?:can't|cannot|don't) remember|i don't know (?:whether|if) it's|i should know|who (?:said|wrote|invented|discovered)(?! (?:this|that|it)\b))\b/i;
/** Someone of today's church or the preacher's own life: nothing to look up. */
const OF_TODAY = /\b(?:pastor|reverend|deacon\w*|bro|mummy|daddy|my (?:wife|husband|boss|friend|son|daughter)|password|song|sang|sing|laptop|car|flyer|birthday|class|lesson)\b/i;

const YEAR = /\b(?:twenty|two thousand(?: and)?) (?:ten|eleven|twelve|\w+teen|twenty)\b/gi;
/** Worship leading: "what's his name?" is for the church to shout. */
const SUNG = /\b(?:hallelujah|he is worthy|you are worthy|jehovah|all around me|your banner|give him praise|jesus jesus)\b/i;

/** "…he will be called Emmanuel, which means what?": stopped for the church to finish, not a question. */
export const forChurchToFinish = (text: string) => /\b(?:what|who|whom|where)\s*\?+\s*$/i.test(text);

export interface Asked {
  /** What was asked, as the card shows it. */
  asked: string;
  /** Stopped over, rather than asked outright: what it's about may only come with the next words. */
  unsure: boolean;
}

/** What the preacher wants to know in `text`, said after `before`; null for nothing, or a question to the people. */
export function askedIn(text: string, before = ""): Asked | null {
  const line = text.replace(/’/g, "'").replace(/\s+/g, " ").trim();
  const back = before.replace(/’/g, "'");
  const near = `${back.slice(-300)} ${line}`;
  if (!OF_TODAY.test(line)) {
    // (A year is nobody's reign: "is it twenty seventeen or eighteen?".)
    const unsure = CHECK.test(line) || (UNSURE.test(line.replace(YEAR, "that year")) && NAME.test(near) && !SUNG.test(`${back.slice(-150)} ${line}`)) || (WHOSE_IDEA.test(near) && FORGOTTEN.test(line));
    if (unsure) return { asked: line.length > 160 ? `…${line.slice(-160)}` : line, unsure: true };
  }
  const q = bibleQuestion(line);
  return q ? { asked: q, unsure: false } : null;
}

const WHATS_THE_NAME = /\b(?:what's|what is|what was) (?:the|that|his|her) (?:guy|man|woman|king|prophet|disciple|name)\b/i;
const NAME_OF_WHOM = /\b(?:what's|what is|what was) (?:the|that|his|her) (?:guy|man|woman|king|prophet|disciple|name)(?:'s name)?(?: again\b|[\s?.,]+(?:that|who|whom|of|the one)\b)/i;

/** Said enough for the AI to answer: "what's the name?" with nobody described isn't paid for. */
export const saysEnough = (heard: string) => {
  const line = heard.replace(/’/g, "'");
  return CHECK.test(line) || !WHATS_THE_NAME.test(line) || NAME_OF_WHOM.test(line);
};

/** The question in `text`, the last one, when the Bible likely answers it; else null. */
export function bibleQuestion(text: string): string | null {
  const sentences = text.replace(/’/g, "'").match(/[^.?!]+[.?!]*/g) ?? [];
  for (let i = sentences.length - 1; i >= 0; i--) {
    if (!sentences[i].includes("?")) continue;
    // "So tell me, who said that to David?": from the question word.
    const q = sentences[i].trim().replace(/^(?:(?:so|and|but|now|then|okay|ok|alright|please|tell me|remember|do you know|does anybody know|who knows|can (?:anybody|somebody|someone) tell (?:me|us))\s*,?\s+)+/i, "");
    // "…they brought him to who?": a line for the church to finish.
    if (!OPENS.test(q) || /\b(?:what|who|whom|where)\s*\?+$/i.test(q)) continue;
    const words = q.split(/\s+/).length;
    if (words < 4 || words > 24 || !NAME.test(q) || TO_THE_PEOPLE.test(q) || NO_ANSWER.test(q) || !clear(q)) continue;
    // "What was the blessing of Abraham? The Spirit.": the preacher has said it. (Not "…? Somebody tell me.")
    const after = sentences.slice(i + 1).join(" ").replace(/\b(?:amen|hallelujah|praise (?:god|the lord)|glory(?: to god)?|yes|okay)\b/gi, "");
    if (/\w/.test(after) && !/\b(?:tell me|help me|anybody|somebody|someone|anyone|who knows)\b/i.test(after)) return null;
    return q.replace(/\s+/g, " ");
  }
  return null;
}

/** Asked at most this often, and this many times in a service: what the answers may cost is bounded. */
export const QUESTION_EVERY_MS = 8_000;
export const QUESTIONS_MOST = 15;
