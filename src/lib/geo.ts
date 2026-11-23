// Countries and their states or regions, for the church address.
//
// Country names are fixed here, not read from Intl at runtime: Node and
// browsers name a few countries differently, which would break hydration.
// States are listed for the countries churches are most likely to sign up
// from; anywhere else the state is typed in.

const NAMES: Record<string, string> = {
  AF: "Afghanistan", AX: "Åland Islands", AL: "Albania", DZ: "Algeria", AS: "American Samoa", AD: "Andorra",
  AO: "Angola", AI: "Anguilla", AQ: "Antarctica", AG: "Antigua & Barbuda", AR: "Argentina", AM: "Armenia",
  AW: "Aruba", AU: "Australia", AT: "Austria", AZ: "Azerbaijan", BS: "Bahamas", BH: "Bahrain", BD: "Bangladesh",
  BB: "Barbados", BY: "Belarus", BE: "Belgium", BZ: "Belize", BJ: "Benin", BM: "Bermuda", BT: "Bhutan",
  BO: "Bolivia", BA: "Bosnia & Herzegovina", BW: "Botswana", BV: "Bouvet Island", BR: "Brazil",
  IO: "British Indian Ocean Territory", VG: "British Virgin Islands", BN: "Brunei", BG: "Bulgaria",
  BF: "Burkina Faso", BI: "Burundi", KH: "Cambodia", CM: "Cameroon", CA: "Canada", CV: "Cape Verde",
  BQ: "Caribbean Netherlands", KY: "Cayman Islands", CF: "Central African Republic", TD: "Chad", CL: "Chile",
  CN: "China", CX: "Christmas Island", CC: "Cocos (Keeling) Islands", CO: "Colombia", KM: "Comoros",
  CG: "Congo - Brazzaville", CD: "Congo - Kinshasa", CK: "Cook Islands", CR: "Costa Rica", CI: "Côte d’Ivoire",
  HR: "Croatia", CU: "Cuba", CW: "Curaçao", CY: "Cyprus", CZ: "Czechia", DK: "Denmark", DJ: "Djibouti",
  DM: "Dominica", DO: "Dominican Republic", EC: "Ecuador", EG: "Egypt", SV: "El Salvador", GQ: "Equatorial Guinea",
  ER: "Eritrea", EE: "Estonia", SZ: "Eswatini", ET: "Ethiopia", FK: "Falkland Islands", FO: "Faroe Islands",
  FJ: "Fiji", FI: "Finland", FR: "France", GF: "French Guiana", PF: "French Polynesia",
  TF: "French Southern Territories", GA: "Gabon", GM: "Gambia", GE: "Georgia", DE: "Germany", GH: "Ghana",
  GI: "Gibraltar", GR: "Greece", GL: "Greenland", GD: "Grenada", GP: "Guadeloupe", GU: "Guam", GT: "Guatemala",
  GG: "Guernsey", GN: "Guinea", GW: "Guinea-Bissau", GY: "Guyana", HT: "Haiti", HM: "Heard & McDonald Islands",
  HN: "Honduras", HK: "Hong Kong SAR China", HU: "Hungary", IS: "Iceland", IN: "India", ID: "Indonesia", IR: "Iran",
  IQ: "Iraq", IE: "Ireland", IM: "Isle of Man", IL: "Israel", IT: "Italy", JM: "Jamaica", JP: "Japan", JE: "Jersey",
  JO: "Jordan", KZ: "Kazakhstan", KE: "Kenya", KI: "Kiribati", KW: "Kuwait", KG: "Kyrgyzstan", LA: "Laos",
  LV: "Latvia", LB: "Lebanon", LS: "Lesotho", LR: "Liberia", LY: "Libya", LI: "Liechtenstein", LT: "Lithuania",
  LU: "Luxembourg", MO: "Macao SAR China", MG: "Madagascar", MW: "Malawi", MY: "Malaysia", MV: "Maldives",
  ML: "Mali", MT: "Malta", MH: "Marshall Islands", MQ: "Martinique", MR: "Mauritania", MU: "Mauritius",
  YT: "Mayotte", MX: "Mexico", FM: "Micronesia", MD: "Moldova", MC: "Monaco", MN: "Mongolia", ME: "Montenegro",
  MS: "Montserrat", MA: "Morocco", MZ: "Mozambique", MM: "Myanmar (Burma)", NA: "Namibia", NR: "Nauru", NP: "Nepal",
  NL: "Netherlands", NC: "New Caledonia", NZ: "New Zealand", NI: "Nicaragua", NE: "Niger", NG: "Nigeria", NU: "Niue",
  NF: "Norfolk Island", KP: "North Korea", MK: "North Macedonia", MP: "Northern Mariana Islands", NO: "Norway",
  OM: "Oman", PK: "Pakistan", PW: "Palau", PS: "Palestinian Territories", PA: "Panama", PG: "Papua New Guinea",
  PY: "Paraguay", PE: "Peru", PH: "Philippines", PN: "Pitcairn Islands", PL: "Poland", PT: "Portugal",
  PR: "Puerto Rico", QA: "Qatar", RE: "Réunion", RO: "Romania", RU: "Russia", RW: "Rwanda", WS: "Samoa",
  SM: "San Marino", ST: "São Tomé & Príncipe", SA: "Saudi Arabia", SN: "Senegal", RS: "Serbia", SC: "Seychelles",
  SL: "Sierra Leone", SG: "Singapore", SX: "Sint Maarten", SK: "Slovakia", SI: "Slovenia", SB: "Solomon Islands",
  SO: "Somalia", ZA: "South Africa", GS: "South Georgia & South Sandwich Islands", KR: "South Korea",
  SS: "South Sudan", ES: "Spain", LK: "Sri Lanka", BL: "St. Barthélemy", SH: "St. Helena", KN: "St. Kitts & Nevis",
  LC: "St. Lucia", MF: "St. Martin", PM: "St. Pierre & Miquelon", VC: "St. Vincent & Grenadines", SD: "Sudan",
  SR: "Suriname", SJ: "Svalbard & Jan Mayen", SE: "Sweden", CH: "Switzerland", SY: "Syria", TW: "Taiwan",
  TJ: "Tajikistan", TZ: "Tanzania", TH: "Thailand", TL: "Timor-Leste", TG: "Togo", TK: "Tokelau", TO: "Tonga",
  TT: "Trinidad & Tobago", TN: "Tunisia", TR: "Türkiye", TM: "Turkmenistan", TC: "Turks & Caicos Islands",
  TV: "Tuvalu", UM: "U.S. Outlying Islands", VI: "U.S. Virgin Islands", UG: "Uganda", UA: "Ukraine",
  AE: "United Arab Emirates", GB: "United Kingdom", US: "United States", UY: "Uruguay", UZ: "Uzbekistan",
  VU: "Vanuatu", VA: "Vatican City", VE: "Venezuela", VN: "Vietnam", WF: "Wallis & Futuna", EH: "Western Sahara",
  YE: "Yemen", ZM: "Zambia", ZW: "Zimbabwe",
};

export const DEFAULT_COUNTRY = "NG";

/**
 * Where churches can sign up from, for now: Nigeria, the United States and
 * Canada (create_church refuses the rest, migration 0093). Members, and
 * team members joining a church with its invite, can be anywhere.
 */
export const SIGNUP_COUNTRIES = ["NG", "US", "CA"] as const;
/** Whether a church can sign up from here. */
export const canSignUpFrom = (code: string | null | undefined) => (SIGNUP_COUNTRIES as readonly string[]).includes((code ?? "").trim().toUpperCase());

export interface Country {
  code: string;
  name: string;
}

/** Every country in alphabetical order, with the default first. */
export const COUNTRIES: Country[] = (() => {
  // NAMES is already in alphabetical order; sorting again at runtime could
  // order differently on the server and in the browser.
  const list = Object.entries(NAMES).map(([code, name]) => ({ code, name }));
  const i = list.findIndex((c) => c.code === DEFAULT_COUNTRY);
  if (i > 0) list.unshift(...list.splice(i, 1));
  return list;
})();

export function countryName(code: string): string {
  return NAMES[code] ?? code;
}

export function regionLabel(code: string): string {
  return { GH: "Region", CM: "Region", KE: "County", ZA: "Province", CA: "Province", GB: "Country" }[code] ?? "State";
}

export const REGIONS: Record<string, string[]> = {
  NG: [
    "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River", "Delta",
    "Ebonyi", "Edo", "Ekiti", "Enugu", "Federal Capital Territory", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano",
    "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau",
    "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara",
  ],
  GH: [
    "Ahafo", "Ashanti", "Bono", "Bono East", "Central", "Eastern", "Greater Accra", "North East", "Northern", "Oti",
    "Savannah", "Upper East", "Upper West", "Volta", "Western", "Western North",
  ],
  CM: ["Adamawa", "Centre", "East", "Far North", "Littoral", "North", "North-West", "South", "South-West", "West"],
  KE: [
    "Baringo", "Bomet", "Bungoma", "Busia", "Elgeyo-Marakwet", "Embu", "Garissa", "Homa Bay", "Isiolo", "Kajiado",
    "Kakamega", "Kericho", "Kiambu", "Kilifi", "Kirinyaga", "Kisii", "Kisumu", "Kitui", "Kwale", "Laikipia", "Lamu",
    "Machakos", "Makueni", "Mandera", "Marsabit", "Meru", "Migori", "Mombasa", "Murang'a", "Nairobi", "Nakuru",
    "Nandi", "Narok", "Nyamira", "Nyandarua", "Nyeri", "Samburu", "Siaya", "Taita-Taveta", "Tana River",
    "Tharaka-Nithi", "Trans-Nzoia", "Turkana", "Uasin Gishu", "Vihiga", "Wajir", "West Pokot",
  ],
  ZA: ["Eastern Cape", "Free State", "Gauteng", "KwaZulu-Natal", "Limpopo", "Mpumalanga", "North West", "Northern Cape", "Western Cape"],
  GB: ["England", "Northern Ireland", "Scotland", "Wales"],
  CA: [
    "Alberta", "British Columbia", "Manitoba", "New Brunswick", "Newfoundland and Labrador", "Northwest Territories",
    "Nova Scotia", "Nunavut", "Ontario", "Prince Edward Island", "Quebec", "Saskatchewan", "Yukon",
  ],
  US: [
    "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware", "District of Columbia",
    "Florida", "Georgia", "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine",
    "Maryland", "Massachusetts", "Michigan", "Minnesota", "Mississippi", "Missouri", "Montana", "Nebraska", "Nevada",
    "New Hampshire", "New Jersey", "New Mexico", "New York", "North Carolina", "North Dakota", "Ohio", "Oklahoma",
    "Oregon", "Pennsylvania", "Rhode Island", "South Carolina", "South Dakota", "Tennessee", "Texas", "Utah", "Vermont",
    "Virginia", "Washington", "West Virginia", "Wisconsin", "Wyoming",
  ],
};

// ---- Phone numbers -----------------------------------------------------------

// Each country's calling code, for the phone number on sign up. Places with
// none of their own are left out: there the number is typed with its code.
const DIAL: Record<string, string> = {
  AF: "93", AX: "358", AL: "355", DZ: "213", AS: "1", AD: "376", AO: "244", AI: "1", AG: "1", AR: "54", AM: "374",
  AW: "297", AU: "61", AT: "43", AZ: "994", BS: "1", BH: "973", BD: "880", BB: "1", BY: "375", BE: "32", BZ: "501",
  BJ: "229", BM: "1", BT: "975", BO: "591", BA: "387", BW: "267", BR: "55", IO: "246", VG: "1", BN: "673", BG: "359",
  BF: "226", BI: "257", KH: "855", CM: "237", CA: "1", CV: "238", BQ: "599", KY: "1", CF: "236", TD: "235", CL: "56",
  CN: "86", CX: "61", CC: "61", CO: "57", KM: "269", CG: "242", CD: "243", CK: "682", CR: "506", CI: "225", HR: "385",
  CU: "53", CW: "599", CY: "357", CZ: "420", DK: "45", DJ: "253", DM: "1", DO: "1", EC: "593", EG: "20", SV: "503",
  GQ: "240", ER: "291", EE: "372", SZ: "268", ET: "251", FK: "500", FO: "298", FJ: "679", FI: "358", FR: "33",
  GF: "594", PF: "689", GA: "241", GM: "220", GE: "995", DE: "49", GH: "233", GI: "350", GR: "30", GL: "299",
  GD: "1", GP: "590", GU: "1", GT: "502", GG: "44", GN: "224", GW: "245", GY: "592", HT: "509", HN: "504", HK: "852",
  HU: "36", IS: "354", IN: "91", ID: "62", IR: "98", IQ: "964", IE: "353", IM: "44", IL: "972", IT: "39", JM: "1",
  JP: "81", JE: "44", JO: "962", KZ: "7", KE: "254", KI: "686", KW: "965", KG: "996", LA: "856", LV: "371", LB: "961",
  LS: "266", LR: "231", LY: "218", LI: "423", LT: "370", LU: "352", MO: "853", MG: "261", MW: "265", MY: "60",
  MV: "960", ML: "223", MT: "356", MH: "692", MQ: "596", MR: "222", MU: "230", YT: "262", MX: "52", FM: "691",
  MD: "373", MC: "377", MN: "976", ME: "382", MS: "1", MA: "212", MZ: "258", MM: "95", NA: "264", NR: "674", NP: "977",
  NL: "31", NC: "687", NZ: "64", NI: "505", NE: "227", NG: "234", NU: "683", NF: "672", KP: "850", MK: "389", MP: "1",
  NO: "47", OM: "968", PK: "92", PW: "680", PS: "970", PA: "507", PG: "675", PY: "595", PE: "51", PH: "63", PL: "48",
  PT: "351", PR: "1", QA: "974", RE: "262", RO: "40", RU: "7", RW: "250", WS: "685", SM: "378", ST: "239", SA: "966",
  SN: "221", RS: "381", SC: "248", SL: "232", SG: "65", SX: "1", SK: "421", SI: "386", SB: "677", SO: "252", ZA: "27",
  KR: "82", SS: "211", ES: "34", LK: "94", BL: "590", SH: "290", KN: "1", LC: "1", MF: "590", PM: "508", VC: "1",
  SD: "249", SR: "597", SJ: "47", SE: "46", CH: "41", SY: "963", TW: "886", TJ: "992", TZ: "255", TH: "66", TL: "670",
  TG: "228", TK: "690", TO: "676", TT: "1", TN: "216", TR: "90", TM: "993", TC: "1", TV: "688", VI: "1", UG: "256",
  UA: "380", AE: "971", GB: "44", US: "1", UY: "598", UZ: "998", VU: "678", VA: "39", VE: "58", VN: "84", WF: "681",
  EH: "212", YE: "967", ZM: "260", ZW: "263",
};

/** "+1" for Canada; empty where a country has no calling code of its own. */
export function dialCode(country: string): string {
  return DIAL[country] ? `+${DIAL[country]}` : "";
}

/** A country this list knows, from a code such as a visitor's (Vercel's x-vercel-ip-country), or the default. */
export function knownCountry(code: string | null | undefined): string {
  const c = (code ?? "").trim().toUpperCase();
  return NAMES[c] ? c : DEFAULT_COUNTRY;
}

/**
 * A phone number as typed, with the country's code in front unless it
 * already has one: "0803 000 0000" in Nigeria is "+234 803 000 0000", and
 * "825 558 5616" in Canada is "+1 825 558 5616".
 */
export function withDialCode(phone: string, country: string): string {
  const typed = phone.trim();
  const code = dialCode(country);
  if (!typed || typed.startsWith("+") || !code) return typed;
  if (typed.startsWith("00")) return `+${typed.slice(2)}`;
  // A leading 0 is dialled at home but dropped after the country code.
  return `${code} ${typed.replace(/^0+/, "")}`;
}
