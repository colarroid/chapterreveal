// Passages asked for by their story, not their reference: "the story of the prodigal son", "the
// parable of the ten virgins", "the scripture where the disciples asked how many times to forgive".
// The well-known ones are listed here with where they are, so the operator gets a card at once, with
// no internet and nothing to pay. Every reference is checked against the Bible's own words in
// stories.test.ts.
//
// A card only: a story is often only mentioned in passing, so it never goes up by itself.

import { KJV_SHAPE } from "./kjv-shape";
import { parseSearch, type VerseRef } from "./parser";

export interface Story {
  /** As the card names it. */
  name: string;
  /** How it's said. */
  said: RegExp;
  ref: string;
  /** Named so clearly it needs no "the story of" before it. */
  clear?: true;
  /** Words the passage has in the KJV (checked in the test). */
  has: string;
}

const s = (name: string, said: RegExp, ref: string, has: string, clear?: true): Story => ({ name, said, ref, has, ...(clear && { clear }) });

export const STORIES: Story[] = [
  // Genesis to Joshua
  s("The creation", /\b(?:the )?creation(?: of (?:the )?(?:world|heavens?|earth))?\b/, "Genesis 1:1", "created"),
  s("The fall of man", /\b(?:the )?fall of (?:man|adam)\b|\b(?:adam and eve|eve) (?:and|with) the serpent\b|\bthe serpent (?:deceived|tempted) eve\b/, "Genesis 3:1", "serpent"),
  s("Cain and Abel", /\bcain (?:and|killed) (?:his brother )?abel\b/, "Genesis 4:1", "Cain"),
  s("Noah's ark", /\bnoah(?:'s ark| and the (?:ark|flood))\b/, "Genesis 6:13-14", "ark"),
  s("The tower of Babel", /\btower of babel\b/, "Genesis 11:1-9", "Babel", true),
  s("The call of Abraham", /\bcall(?:ing)? of (?:abraham|abram)\b/, "Genesis 12:1-3", "Abram"),
  s("Abraham and Melchizedek", /\bmelchi[sz]ede[ck]+\b/, "Genesis 14:18-20", "Melchizedek"),
  s("Abraham's three visitors", /\babraham.{0,40}\bthree (?:beings|men|visitors|angels|strangers)\b/, "Genesis 18:1-2", "three men", true),
  s("Sodom and Gomorrah", /\bsodom(?: and gomorrah?)?\b/, "Genesis 19:24", "Sodom"),
  s("Lot's wife", /\blot'?s wife\b|\bpillar of salt\b/, "Genesis 19:26", "pillar of salt", true),
  s("Abraham offers Isaac", /\babraham (?:and|offer(?:s|ed|ing)?|(?:was )?sacrific(?:e|es|ed|ing)|wanted to sacrifice) (?:up )?(?:his son )?isaac\b|\bsacrifice of isaac\b/, "Genesis 22:1-2", "Isaac"),
  s("Esau sells his birthright", /\besau (?:who )?(?:sold|sells|selling|and) (?:his |the )?birth ?right\b|\bpot(?:tage)? of (?:porridge|pottage)\b/, "Genesis 25:29-34", "birthright"),
  s("Jacob's ladder", /\bjacob'?s (?:ladder|dream)\b/, "Genesis 28:12", "ladder", true),
  s("Jacob wrestles with the angel", /\bjacob (?:who )?(?:wrestl(?:ed|ing|es)|fought|and the angel)\b/, "Genesis 32:24-28", "wrestled"),
  s("Joseph's coat and dreams", /\bjoseph(?:'s)? (?:and his |the )?(?:dreams?|coat of many colou?rs|dreamer)\b|\bcoat of many colou?rs\b/, "Genesis 37:3-5", "coat"),
  s("Joseph and Potiphar's wife", /\bpotiphar(?:'?s)?(?: wife| house)?\b/, "Genesis 39:7-12", "wife"),
  s("Joseph before Pharaoh", /\bjoseph.{0,40}\b(?:prison to (?:the )?palace|before pharaoh|pharaoh'?s dream)\b/, "Genesis 41:14", "Pharaoh"),
  s("Baby Moses in the river", /\b(?:baby moses|moses in the (?:basket|river))\b/, "Exodus 2:1-10", "child"),
  s("The burning bush", /\bburning bush\b/, "Exodus 3:2-5", "bush", true),
  s("The Passover", /\b(?:the )?(?:first )?passover\b/, "Exodus 12:11-13", "passover"),
  s("Crossing the Red Sea", /\b(?:crossing|parting|dividing|crossed|parted|divided)(?: of)? (?:the )?red sea\b|\bthe red sea\b/, "Exodus 14:21-22", "sea"),
  s("Manna from heaven", /\bmanna\b/, "Exodus 16:14-15", "manna"),
  s("Water from the rock", /\bwater (?:from|out of) (?:the )?rock\b|\b(?:struck|strike|striking) the rock\b/, "Exodus 17:5-6", "rock"),
  s("Aaron and Hur hold up Moses' hands", /\baaron and hur\b/, "Exodus 17:11-13", "Hur", true),
  s("The Ten Commandments", /\bten commandments\b/, "Exodus 20:1-17", "commandments"),
  s("The golden calf", /\bgolden calf\b/, "Exodus 32:1-4", "calf", true),
  s("The twelve spies", /\b(?:twelve|ten|12|10) spies\b|\bjoshua and caleb\b/, "Numbers 13:30-33", "Caleb"),
  s("The bronze serpent", /\b(?:bronze|brazen|brass) serpent\b/, "Numbers 21:8-9", "serpent", true),
  s("Balaam's donkey", /\bbalaam(?:'?s)?(?: and (?:his |the )?)? ?(?:donkey|ass)\b/, "Numbers 22:28-31", "Balaam", true),
  s("Rahab and the spies", /\brahab\b/, "Joshua 2:1", "Rahab"),
  s("The walls of Jericho", /\bwalls? of jericho\b/, "Joshua 6:20", "wall", true),
  s("The sin of Achan", /\bachan\b/, "Joshua 7:20-21", "Achan"),
  s("The sun stood still", /\bsun (?:to )?(?:stood|stand) still\b/, "Joshua 10:12-13", "sun stood still", true),
  // Judges to Job
  s("Gideon called by the angel", /\bgideon(?! ?'?s? ?(?:fleece|and the fleece|three hundred|300))\b/, "Judges 6:11-12", "Gideon"),
  s("Gideon's fleece", /\bgideon'?s? (?:and the )?fleece\b/, "Judges 6:36-40", "fleece", true),
  s("Gideon's three hundred men", /\bgideon'?s? (?:three hundred|300)\b/, "Judges 7:7", "three hundred", true),
  s("Jephthah's vow", /\bjephthah\b/, "Judges 11:30-31", "vow"),
  s("Samson and Delilah", /\bsamson and delilah\b|\bdelilah\b/, "Judges 16:4-20", "Delilah"),
  s("Ruth stays with Naomi", /\bruth(?: and naomi)?\b/, "Ruth 1:16-17", "Intreat me not"),
  s("Hannah prays for a child", /\bhannah\b/, "1 Samuel 1:9-11", "Hannah"),
  s("God calls Samuel", /\b(?:god called samuel|(?:the )?(?:call(?:ing)?|boy|child) (?:of )?samuel|samuel and eli)\b/, "1 Samuel 3:3-10", "Samuel"),
  s("Saul chosen as king", /\bsaul,? the son of kish\b/, "1 Samuel 9:1-2", "Kish"),
  s("Saul disobeys", /\b(?:king )?saul.{0,30}\b(?:amalek\w*|agag|disobe\w+)\b/, "1 Samuel 15:22-23", "obey"),
  s("Samuel anoints David", /\b(?:samuel (?:anoint(?:s|ed|ing)|went to anoint)|anointing of) david\b/, "1 Samuel 16:11-13", "anointed"),
  s("David and Goliath", /\bdavid (?:and|killed|kills|defeated|fought|faced|against) goliath\b/, "1 Samuel 17:45-50", "Philistine", true),
  s("David and Jonathan", /\bdavid and jonathan\b/, "1 Samuel 18:1-4", "Jonathan"),
  s("Nabal and Abigail", /\b(?:nabal|abigail)\b/, "1 Samuel 25:2-3", "Abigail"),
  s("David at Ziklag", /\bziklag\b/, "1 Samuel 30:1-8", "Ziklag", true),
  s("Uzzah touches the ark", /\buzzah?\b/, "2 Samuel 6:6-7", "Uzzah", true),
  s("Mephibosheth at the king's table", /\bmephibosheth\b/, "2 Samuel 9:6-7", "Mephibosheth", true),
  s("David and Bathsheba", /\b(?:david and )?bathsheba\b/, "2 Samuel 11:2-4", "Bath-sheba"),
  s("Solomon asks for wisdom", /\bsolomon (?:asked|asks|asking|prayed) (?:god )?for wisdom\b/, "1 Kings 3:5-9", "understanding heart", true),
  s("Solomon and the two women", /\bsolomon and the two (?:women|mothers|prostitutes|harlots)\b/, "1 Kings 3:16-28", "sword", true),
  s("The Queen of Sheba", /\bqueen of sheba\b/, "1 Kings 10:1", "Sheba", true),
  s("The widow of Zarephath", /\bwidow (?:of|at|from|in) (?:zar\w+)\b/, "1 Kings 17:9-16", "widow", true),
  s("Elijah on Mount Carmel", /\b(?:mount|mt) carmel\b|\bprophets of baal\b/, "1 Kings 18:21", "Baal"),
  s("Elijah and the still small voice", /\bstill small voice\b/, "1 Kings 19:11-12", "still small voice", true),
  s("Naboth's vineyard", /\bnaboth(?:'?s)?\b/, "1 Kings 21:1-4", "Naboth"),
  s("Elijah taken up to heaven", /\bchariots? of fire\b|\belijah (?:was )?(?:taken|caught) up\b/, "2 Kings 2:11", "chariot of fire"),
  s("The widow's oil", /\bwidow'?s oil\b|\b(?:elisha and the widow|widow (?:and|with) the (?:jar|pot|jars) of oil)\b/, "2 Kings 4:1-7", "oil", true),
  s("The Shunammite woman", /\bshunam+ite\b/, "2 Kings 4:8-10", "Shunem", true),
  s("Naaman the leper", /\bnaaman\b/, "2 Kings 5:1", "Naaman"),
  s("Gehazi's greed", /\bgehazi\b/, "2 Kings 5:20-27", "Gehazi"),
  s("The floating axe head", /\baxe? ?head\b/, "2 Kings 6:5-6", "iron did swim", true),
  s("The four lepers at the gate", /\bfour lepers\b|\b4 lepers\b/, "2 Kings 7:3-5", "four leprous men", true),
  s("Hezekiah's prayer", /\bhezekiah\b/, "2 Kings 20:1-6", "Hezekiah"),
  s("The prayer of Jabez", /\bjabez\b/, "1 Chronicles 4:9-10", "Jabez", true),
  s("Jehoshaphat's victory", /\bjehoshaphat\b/, "2 Chronicles 20:20-22", "Jehoshaphat"),
  s("Nehemiah rebuilds the wall", /\bnehemiah\b/, "Nehemiah 2:17-18", "wall"),
  s("Esther goes to the king", /\besther\b/, "Esther 4:14-16", "Esther"),
  s("Job loses everything", /\bjob\b(?! (?:interview|at|in the|offer))/, "Job 1:20-22", "Job"),
  // Prophets
  s("Isaiah sees the Lord", /\bisaiah'?s? (?:vision|saw the lord|call)\b|\byear (?:that )?king uzziah died\b/, "Isaiah 6:1-8", "Uzziah", true),
  s("The potter's house", /\bpotter(?:'?s)?(?: house)?\b/, "Jeremiah 18:1-6", "potter"),
  s("The valley of dry bones", /\b(?:valley of )?dry bones\b/, "Ezekiel 37:1-10", "dry bones", true),
  s("Daniel refuses the king's food", /\bdaniel (?:in babylon|(?:who )?(?:purposed|proposed)|(?:and|refus\w+) the king'?s (?:food|meat))\b/, "Daniel 1:8", "Daniel purposed"),
  s("The fiery furnace", /\bfiery furnace\b|\bshadrach\b|\b(?:three )?hebrew (?:boys|children)\b/, "Daniel 3:16-25", "Shadrach", true),
  s("The writing on the wall", /\b(?:hand)?writing on the wall\b/, "Daniel 5:5", "wrote"),
  s("Daniel in the lions' den", /\bdaniel (?:and|in) the (?:den|lions?)\b|\blions?'?s? den\b|\bden of lions\b/, "Daniel 6:16-22", "lions", true),
  s("Jonah and the fish", /\bjonah\b/, "Jonah 1:1-3", "Jonah"),
  // The life of Jesus
  s("The angel comes to Mary", /\bangel gabriel\b|\bangel (?:came to|visited|appeared to|and) mary\b|\bannunciation\b/, "Luke 1:26-38", "Mary"),
  s("Mary visits Elizabeth", /\bmary (?:and|visited|visits|went to) eli[sz]abeth\b/, "Luke 1:39-45", "Elisabeth"),
  s("Zechariah in the temple", /\bzacharia[hs]|zechariah and eli[sz]abeth\b/, "Luke 1:5-13", "Zacharias"),
  s("The birth of Jesus", /\bbirth of (?:jesus|christ)\b|\b(?:the )?(?:nativity|christmas story)\b/, "Luke 2:1-7", "swaddling"),
  s("The shepherds and the angels", /\bshepherds?\b.{0,25}\b(?:angels?|by night|field)\b/, "Luke 2:8-14", "shepherds"),
  s("The wise men", /\b(?:three )?wise men\b/, "Matthew 2:1-11", "wise men"),
  s("Simeon and Anna", /\bsimeon\b/, "Luke 2:25-32", "Simeon"),
  s("Jesus in the temple at twelve", /\bjesus\b.{0,30}\b(?:twelve years old|age of twelve)\b/, "Luke 2:41-49", "twelve years old", true),
  s("The baptism of Jesus", /\bbaptism of (?:jesus|christ)\b|\bjesus (?:was|being) baptized\b/, "Matthew 3:13-17", "baptized"),
  s("The temptation of Jesus", /\btemptation of (?:jesus|christ)\b|\bjesus (?:was )?tempted\b/, "Matthew 4:1-11", "tempted"),
  s("The wedding at Cana", /\b(?:wedding|marriage) (?:at|in|of) cana\b|\bwater (?:in)?to wine\b/, "John 2:1-11", "Cana", true),
  s("Nicodemus comes to Jesus", /\bnicodemus\b/, "John 3:1-7", "Nicodemus"),
  s("The woman at the well", /\b(?:samaritan )?woman (?:at|by) the well\b|\bsamaritan woman\b/, "John 4:5-14", "well", true),
  s("Launch into the deep", /\b(?:peter|disciples|they)\b.{0,40}\b(?:toiled|fished|caught nothing) all night\b|\bmiraculous catch\b/, "Luke 5:4-7", "Launch out into the deep", true),
  s("The paralysed man let down through the roof", /\b(?:through|broke|opened) the roof\b/, "Mark 2:3-12", "uncovered the roof"),
  s("The man at the pool of Bethesda", /\b(?:pool of )?bethesda\b/, "John 5:2-9", "Bethesda", true),
  s("The centurion's servant", /\bcenturion(?:'?s)?(?: servant)?\b/, "Matthew 8:5-13", "centurion"),
  s("Jesus calms the storm", /\b(?:calm(?:s|ed|ing)|rebuk(?:es|ed|ing)|still(?:s|ed|ing)) the storm\b/, "Mark 4:37-41", "Peace, be still", true),
  s("Legion, the man among the tombs", /\blegion\b|\bmad ?man (?:of|in|at) gad\w+\b/, "Mark 5:1-15", "Legion"),
  s("The woman with the issue of blood", /\bissue of blood\b/, "Mark 5:25-34", "issue of blood", true),
  s("Jairus' daughter", /\bjairus(?:'s?)?\b/, "Mark 5:22-42", "Jairus", true),
  s("Jesus feeds the five thousand", /\b(?:feeding (?:of )?|fed )(?:the )?(?:five thousand|5,?000)\b|\bfive loaves\b/, "John 6:5-13", "five barley loaves", true),
  s("Peter walks on water", /\b(?:peter|jesus)?\s?walk(?:s|ed|ing) on (?:the )?water\b/, "Matthew 14:25-31", "walked on the water", true),
  s("The Canaanite woman", /\b(?:canaanite|syroph\w+) woman\b/, "Matthew 15:22-28", "woman of Canaan", true),
  s("The Transfiguration", /\b(?:mount of )?transfiguration\b/, "Matthew 17:1-5", "transfigured", true),
  s("How many times to forgive", /\b(?:how many times|how often)\b.{0,40}\bforgive\b|\bseventy times seven\b/, "Matthew 18:21-22", "seventy times seven", true),
  s("The rich young ruler", /\brich young (?:ruler|man)\b/, "Mark 10:17-22", "great possessions", true),
  s("Blind Bartimaeus", /\bbartim\w+\b/, "Mark 10:46-52", "Bartimæus", true),
  s("Zacchaeus", /\bzacch\w+\b/, "Luke 19:1-10", "Zacchæus"),
  s("Mary and Martha", /\bmary and martha\b|\bmartha and mary\b/, "Luke 10:38-42", "Martha", true),
  s("The ten lepers", /\bten lepers\b|\b10 lepers\b/, "Luke 17:12-19", "ten men that were lepers", true),
  s("The woman caught in adultery", /\bcaught in (?:the act of )?adultery\b/, "John 8:3-11", "adultery", true),
  s("The man born blind", /\b(?:man )?born blind\b/, "John 9:1-7", "blind", true),
  s("Lazarus raised from the dead", /\blazarus\b(?!.{0,30}\brich\b)/, "John 11:38-44", "Lazarus, come forth"),
  s("The widow's mite", /\bwidow'?s (?:mites?|offering)\b/, "Mark 12:41-44", "two mites", true),
  s("The alabaster box", /\balabaster\b/, "Matthew 26:6-13", "alabaster box", true),
  s("The triumphal entry", /\btriumph\w+ entry\b|\bpalm sunday\b/, "Matthew 21:6-9", "Hosanna", true),
  s("The cursed fig tree", /\bfig tree\b/, "Mark 11:12-14", "fig tree"),
  s("The Last Supper", /\blast supper\b/, "Matthew 26:26-28", "this is my body", true),
  s("Jesus washes the disciples' feet", /\bwash(?:es|ed|ing)? (?:of )?(?:the |his )?(?:disciples'?|peter'?s) feet\b/, "John 13:4-15", "feet", true),
  s("Gethsemane", /\bgarden of gethsemane\b/, "Matthew 26:36-39", "Gethsemane", true),
  s("Peter denies Jesus", /\bpeter (?:who )?(?:denied|denies|denying)\b|\bpeter'?s denial\b/, "Luke 22:54-62", "cock crew", true),
  s("Judas betrays Jesus", /\bjudas (?:who )?(?:betray(?:ed|s|ing)|sold)\b/, "Matthew 26:14-16", "thirty pieces of silver", true),
  s("The crucifixion", /\bcrucifixion\b/, "Luke 23:33-46", "crucified"),
  s("The thief on the cross", /\bthie(?:f|ves) (?:on|at|by) the cross\b/, "Luke 23:39-43", "paradise", true),
  s("The resurrection", /\bresurrection of (?:jesus|christ)\b|\bempty tomb\b/, "Matthew 28:1-6", "he is risen"),
  s("The road to Emmaus", /\bemmaus\b/, "Luke 24:13-32", "Emmaus", true),
  s("Doubting Thomas", /\bdoubting thomas\b|\bthomas (?:who )?doubted\b/, "John 20:24-29", "Thomas", true),
  s("The Great Commission", /\bgreat commission\b/, "Matthew 28:18-20", "teach all nations", true),
  // Parables
  s("The sower", /\b(?:the )?sower\b/, "Matthew 13:3-9", "sower"),
  s("The wheat and the tares", /\bwheat and (?:the )?(?:tares|weeds)\b/, "Matthew 13:24-30", "tares", true),
  s("The mustard seed", /\bmustard seed\b/, "Matthew 13:31-32", "mustard seed"),
  s("The unforgiving servant", /\bunforgiving (?:servant|steward)\b/, "Matthew 18:23-35", "servant", true),
  s("The good Samaritan", /\bgood samaritan\b/, "Luke 10:30-37", "Samaritan", true),
  s("The friend at midnight", /\bfriend at midnight\b/, "Luke 11:5-8", "midnight", true),
  s("The rich fool", /\brich ?fool\b/, "Luke 12:16-21", "Thou fool", true),
  s("The great banquet", /\bgreat (?:banquet|supper|feast)\b/, "Luke 14:16-24", "great supper"),
  s("The lost sheep", /\blost sheep\b|\bninety[- ]nine sheep\b/, "Luke 15:3-7", "sheep"),
  s("The lost coin", /\blost coin\b/, "Luke 15:8-10", "ten pieces of silver", true),
  s("The prodigal son", /\bprodigal\b/, "Luke 15:11-32", "riotous living", true),
  s("The rich man and Lazarus", /\brich man and (?:the )?(?:poor )?lazarus\b|\blazarus and the rich man\b/, "Luke 16:19-31", "rich man", true),
  s("The persistent widow", /\b(?:persistent|importunate) widow\b|\bunjust judge\b/, "Luke 18:1-8", "widow", true),
  s("The Pharisee and the tax collector", /\bpharisee and (?:the )?(?:tax collector|publican)\b/, "Luke 18:9-14", "publican", true),
  s("The labourers in the vineyard", /\b(?:labou?rers|workers) (?:in|of) the vineyard\b/, "Matthew 20:1-16", "vineyard"),
  s("The wise and foolish builders", /\b(?:wise|foolish) builders?\b|\bhouse on (?:the )?(?:rock|sand)\b/, "Matthew 7:24-27", "rock", true),
  s("The ten virgins", /\b(?:ten|10) virgins\b|\bfoolish virgins\b/, "Matthew 25:1-13", "ten virgins", true),
  s("The talents", /\b(?:ten |the )?talents\b/, "Matthew 25:14-30", "talents"),
  s("The sheep and the goats", /\bsheep and (?:the )?goats?\b/, "Matthew 25:31-46", "goats", true),
  // Acts
  s("The day of Pentecost", /\bday of pentecost\b/, "Acts 2:1-4", "Pentecost", true),
  s("The lame man at the Beautiful gate", /\b(?:gate (?:called )?beautiful|beautiful gate)\b/, "Acts 3:1-8", "Beautiful", true),
  s("Ananias and Sapphira", /\bananias and (?:his wife |her husband )?\w*(?:phir|phan|phon|saph)\w+\b/, "Acts 5:1-11", "Sapphira", true),
  s("The stoning of Stephen", /\b(?:stoning of stephen|stephen (?:was|being) stoned)\b/, "Acts 7:54-60", "stoned", true),
  s("Philip and the Ethiopian eunuch", /\bethiopian (?:eunuch)?\b|\beunuch\b/, "Acts 8:26-39", "eunuch", true),
  s("Saul on the road to Damascus", /\b(?:road|way) to damascus\b|\bdamascus (?:road|experience)\b|\bconversion of (?:saul|paul)\b/, "Acts 9:3-6", "Damascus", true),
  s("Cornelius", /\bcornelius\b/, "Acts 10:1-6", "Cornelius"),
  s("Peter freed from prison", /\bpeter\b.{0,20}\b(?:out of|from|in) (?:the )?prison\b/, "Acts 12:5-11", "prison"),
  s("Paul and Silas in prison", /\bpaul and silas\b/, "Acts 16:25-31", "Silas", true),
  s("The sons of Sceva", /\bsons of sceva\b/, "Acts 19:13-16", "Sceva", true),
  s("Eutychus falls from the window", /\beutychus\b/, "Acts 20:9-12", "Eutychus", true),
  // Named passages
  s("The Beatitudes", /\bbeatitudes?\b/, "Matthew 5:3-12", "Blessed", true),
  s("The Lord's Prayer", /\b(?:the )?lord'?s prayer\b/, "Matthew 6:9-13", "Our Father", true),
  s("The armour of God", /\b(?:whole )?armou?r of god\b/, "Ephesians 6:10-17", "armour", true),
  s("The fruit of the Spirit", /\bfruits? of the (?:holy )?spirit\b/, "Galatians 5:22-23", "fruit of the Spirit", true),
  s("The gifts of the Spirit", /\bgifts of the (?:holy )?spirit\b/, "1 Corinthians 12:7-11", "gift", true),
];

/** "The story of…", "the scripture where…", "remember when…" just before the name. */
const FRAME = /\b(?:stor(?:y|ies)|parables?|account|narrative|encounter|miracle|case|scripture|passage|chapter|place|part|bible|read(?: about)?|remember|like) (?:in the (?:bible|scriptures?) )?(?:of|about|where|when|that (?:talks|speaks|says)(?: about| of)?|with)\b[^.?!]{0,40}$/;

export interface StoryHit {
  name: string;
  ref: VerseRef;
}

const refOf = new Map<string, VerseRef | null>();

/** The passage of the story named in `text`, or null. The last one, when it names more than one. */
export function storyIn(text: string): StoryHit | null {
  const t = text.toLowerCase().replace(/’/g, "'").replace(/\s+/g, " ");
  let best: { at: number; story: Story } | null = null;
  for (const story of STORIES) {
    const m = story.said.exec(t);
    if (!m || (!story.clear && !FRAME.test(t.slice(0, m.index)))) continue;
    if (!best || m.index > best.at) best = { at: m.index, story };
  }
  if (!best) return null;
  const { name, ref } = best.story;
  if (!refOf.has(ref)) refOf.set(ref, parseSearch(ref, KJV_SHAPE));
  const at = refOf.get(ref);
  return at ? { name, ref: at } : null;
}
