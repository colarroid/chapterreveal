// A question put to the church that the Bible has the answer to: "Who said that to David?", "How
// many of the lepers came back?", "Where was Peter?". The answer is a card for the operator
// (api/sermons/question), never the screen by itself.
//
// Most questions in a sermon aren't that: 3,617 in 93 services (2026-12-21), nearly all to the
// people ("How many of you are here?") or to make a point ("Who is like our God?"). This picks out,
// in the browser and for free, the one or two a service worth asking the AI about.

const NAMES =
  "jesus|christ|moses|abraham|abram|isaac|jacob|joseph|david|solomon|saul|paul|peter|john|james|mary|martha|elijah|elisha|daniel|noah|adam|eve|samuel|judah|israel|israelites|egypt|egyptians|jerusalem|jews|disciples?|apostles?|prophets?|pharaoh|goliath|gideon|samson|delilah|esther|mordecai|haman|ruth|naomi|boaz|job|jonah|judas|pilate|herod|angels?|tribes?|pharisees?|lepers?|virgins?|temple|tabernacle|jordan|babylon|hannah|eli|sarah|rebecca|rebekah|rachel|leah|lazarus|nicodemus|zacch\\w+|stephen|silas|timothy|barnabas|cain|abel|lot|esau|aaron|miriam|joshua|caleb|rahab|jericho|ahab|jezebel|nebuchadnezzar|shepherds?|wise men|bethlehem|nazareth|galilee|serpent|naaman|gehazi|hezekiah|isaiah|jeremiah|ezekiel|philistines?|samaritan|centurion|thomas|andrew|philip|matthew|mark|luke|cornelius|ananias|sapphira|noah's ark|ark of the covenant|the ark|bible|scriptures?";
const NAME = new RegExp(`\\b(?:${NAMES})(?:'s)?\\b`, "i");
/** Said to the people, or about the preacher: not the Bible's to answer. */
const TO_THE_PEOPLE = /\b(?:you|your|yours|you're|i|i'm|i've|my|me|we|we're|us|our|neighbou?r|somebody|someone|anybody|everybody|today|this morning|tonight|church|pastor|media|minister|brother|sister)\b/i;
const OPENS = /^(?:who|whose|whom|what|where|which|when|how many|how much|how old|how long|how tall|how did)\b/i;
/** Asked to make a point, or about anything at all: no one answer. */
const NO_ANSWER =
  /^(?:what about|how much more|what if|where is (?:god|the lord|jesus)|who is (?:god|jesus|the lord|like|ready|here)|what is (?:god|jesus) (?:looking|doing|saying|to)|who (?:wants|can|will|would|else|is ready)|what (?:would|will|should|can|could) |what does (?:that|this|it|the (?:bible|scripture|word)) (?:say|mean|tell)|what (?:did|does|is|do) (?:the )?(?:bible|scripture|word|lord|god)\b.{0,25}$|what(?:'s| is) (?:that|the) scripture|(?:what|which) (?:is|was) the (?:second|first|third|next|other)|which (?:verse|chapter|scripture))\b/i;

/** The question in `text`, the last one, when the Bible likely answers it; else null. */
export function bibleQuestion(text: string): string | null {
  const sentences = text.replace(/’/g, "'").match(/[^.?!]+[.?!]*/g) ?? [];
  for (let i = sentences.length - 1; i >= 0; i--) {
    if (!sentences[i].includes("?")) continue;
    // "So tell me, who said that to David?": from the question word.
    const q = sentences[i].trim().replace(/^(?:(?:so|and|but|now|then|okay|ok|alright|please|tell me|remember|do you know|does anybody know|who knows|can (?:anybody|somebody|someone) tell (?:me|us))\s*,?\s+)+/i, "");
    // "…they brought him to who?" is a blank (lib/scripture/blank.ts).
    if (!OPENS.test(q) || /\b(?:what|who|whom|where)\s*\?+$/i.test(q)) continue;
    const words = q.split(/\s+/).length;
    if (words < 4 || words > 24 || !NAME.test(q) || TO_THE_PEOPLE.test(q) || NO_ANSWER.test(q)) continue;
    return q.replace(/\s+/g, " ");
  }
  return null;
}

/** Asked at most this often, and this many times in a service: what the answers may cost is bounded. */
export const QUESTION_EVERY_MS = 20_000;
export const QUESTIONS_MOST = 15;
