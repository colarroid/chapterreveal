// Which part of the service it is now, from how the last few lines sound:
// the sermon, or a testimony, the offering, the altar call, the
// announcements. Numbered items said outside the sermon aren't its points
// ("Number one, my door was locked…" was a testimony; "Number one, the end
// of year sacrifice is a representation of our love for God" the offering;
// "The second group of people are those who…" the altar call: Apostle Joshua
// Selman, 2026-12-13), and a title "titled…" there isn't the sermon's.
//
// Read from the words alone, like prayer (prayer.ts). A part starts only
// with words it alone uses ("the altar call is for…", "this testimony is
// from…", "the end of year sacrifice", "the announcements"): a sermon says
// "thank God", "give", "seed" and "next week" too. It lasts while the lines
// still sound like it, and ends when they stop or the sermon takes over.

export type ServicePart = "sermon" | "testimony" | "offering" | "altar_call" | "notices";

interface Signs {
  /** Words only this part uses: one line starts it. */
  sure: RegExp;
  /** Words it uses all the time, as a sermon sometimes does: they keep it going, never start it. */
  goingOn: RegExp;
  /** Once nothing has sounded like it for this long, it's over. */
  holdMs: number;
}

// Read over 147 sermons (2026-12-15): words a sermon uses too never start a part. "Give", "seed" and
// "sow" are said all through sermons on giving and on the word ("That we can sow as seed",
// "give thanks to God"); "my testimony will be bigger than your own" and "you give your life to
// Christ" were sermons; "be born again" the sermon's last point; "this is my account number" a story told in one.
const SIGNS: Record<Exclude<ServicePart, "sermon">, Signs> = {
  testimony: {
    // "I'm going to read through a few testimonies… the first one is from Ivonne" (Celebration Church), "My testimony is
    // about my family", "I came to testify" (Apostle Joshua Selman, 2026-12-13).
    sure: /\b(?:testimon(?:y|ies) (?:is |are )?(?:from|titled)|my testimony is (?:about|that|on)|(?:i|we) (?:came|come|am here|'m here) to (?:testify|share (?:my|a|this) testimony)|read (?:through )?(?:a few|some|the) testimonies|(?:come|came) (?:out |up )?(?:and|to) (?:share|give) (?:your|their|his|her|a) testimon(?:y|ies))\b/,
    goingOn: /\b(?:testimon(?:y|ies)|testify|i (?:want to |would like to |also )?thank (?:god|the lord|jesus|apostle|pastor|daddy|mummy|mama|papa|everyone|all)|i give (?:god|him|jesus) (?:all )?the glory|thank you (?:pastor|apostle|sir|ma|mama|papa|daddy|mummy)|(?:the lord|god) (?:did it|helped me|healed me|blessed me|gave me|provided)|i (?:was|got) (?:diagnosed|admitted|healed|delivered|promoted|married|pregnant|a job|a visa|a car)|my (?:husband|wife|daughter|son|baby|mother|father|family) and i|hospital|doctors?)\b/,
    holdMs: 240_000,
  },
  offering: {
    // "There are three motives… Number one, the end of year sacrifice…" (Apostle Joshua Selman, 2026-12-13).
    sure: /\b(?:(?:end of (?:the )?year|thanksgiving|special|kingdom|building) (?:sacrifice|offering|seed|project offering)|(?:offering|tithe)s? (?:time|basket|baskets|box|boxes)|(?:our|the|church(?:'s)?) account (?:name|number|details)|sort code|ushers? (?:will|should|please|can) (?:come|bring|go|pass)|bring (?:your|our) (?:offering|tithe|seed)s?|(?:give|giving|sow|sowing|bring) (?:your|our) (?:offering|tithe|seed|sacrifice)s? (?:now|today|this (?:morning|evening)|right now))\b/,
    goingOn: /\b(?:offerings?|tithes?|seeds?|sacrifice|giving|give|sow|sowing|partner(?:s|ship)?|pledge|bank|transfer|account|ushers?|donat\w+|fund)\b/,
    holdMs: 120_000,
  },
  altar_call: {
    // "An altar call is a call to make it right with Jesus… The altar call is for two groups of people" (same service).
    sure: /\b(?:(?:the|an|this|our) altar call|(?:if you|who) (?:want|would like|are ready) to (?:give|surrender) (?:your|their) (?:life|lives|heart|hearts) to (?:jesus|christ)|(?:never|not yet) (?:consciously |willingly )?(?:surrendered|given) (?:your|their) (?:life|lives|heart|hearts) to)\b/,
    goingOn: /\b(?:come forward|step forward|every head bowed|eyes closed|raise your hands?|born again|surrender(?:ed)?|repent|backslid\w*|rededicat\w+|lord and saviou?r|say this prayer|pray this prayer|repeat after me|say after me)\b/,
    holdMs: 180_000,
  },
  notices: {
    // "Announcements… The general Shilo rally for 2026 shall take place this coming Saturday, 5th December" (Faith Tabernacle).
    sure: /\b(?:(?:our|the|some|few|a few) announcements?|announcement time|(?:for|with) the announcements?|(?:let me|we want to|i want to) (?:give|make|read) (?:you |the |some )?(?:announcements?|notices?))\b/,
    goingOn: /\b(?:announcements?|next (?:sunday|week|month)|this coming (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|week)|join us|register|registration|programme|program|watch ?night|venue|\d{1,2}(?::\d\d)?\s*[ap]\.?\s?m\b|\d{1,2}(?:st|nd|rd|th) (?:of )?(?:january|february|march|april|may|june|july|august|september|october|november|december)|www\.|\.com\b|\.org\b|link)\b/,
    holdMs: 120_000,
  },
};

/**
 * The sermon taking over: a title or a point signposted, a passage
 * announced. (Only once no sure sign of the part has come for a short
 * while: "the first one is from Ivonne" is a testimony's.)
 */
const SERMON = /\b(?:(?:i|we)(?:'ve| have)? titled|my (?:topic|subject|message|sermon)|the title of (?:my|this|today's)|let'?s (?:read|turn to|open)|turn (?:with me )?to (?:the book of |\w+ chapter)|open (?:your|our) bibles?|our text|(?:the|my) (?:first|second|third|next) point)\b/;
const SERMON_AFTER_SURE_MS = 30_000;

/** Follows the service's finished lines and says which part it's in now. */
export class ServicePartWatch {
  private now: Exclude<ServicePart, "sermon"> | null = null;
  private lastSign = 0;
  private lastSure = -Infinity;

  hear(text: string, at: number) {
    const t = text.toLowerCase().replace(/[’`]/g, "'");
    if (this.now && at - this.lastSign > SIGNS[this.now].holdMs) this.now = null;
    if (this.now && at - this.lastSure > SERMON_AFTER_SURE_MS && SERMON.test(t)) this.now = null;
    for (const part of Object.keys(SIGNS) as Exclude<ServicePart, "sermon">[]) {
      if (SIGNS[part].sure.test(t)) {
        this.now = part;
        this.lastSign = at;
        this.lastSure = at;
        return;
      }
    }
    if (this.now && SIGNS[this.now].goingOn.test(t)) this.lastSign = at;
  }

  /** The part of the service now: "sermon" when none of the others. */
  part(now: number): ServicePart {
    if (this.now && now - this.lastSign > SIGNS[this.now].holdMs) this.now = null;
    return this.now ?? "sermon";
  }

  reset() {
    this.now = null;
    this.lastSign = 0;
    this.lastSure = -Infinity;
  }
}
