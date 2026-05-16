/**
 * Template-based fallback for Hindi description and category, used when
 * Gemini is unavailable (no key, rate limit, or HTTP error).
 *
 * Strategy:
 *  - Keyword-based category routing on the provisional name + first 2 member tags.
 *    Both English and Hindi keywords are considered.
 *  - Per-category Hindi description template. Filled in with the canonical name.
 *  - cultural_importance = 0, safety_verdict = "allow" (the static blocklist
 *    check happens in lib/safety.ts).
 */

import type { CandidateGroup, CategorySlug, GeminiOutput } from "@/lib/types";
import { normalizeTagWords, stripNoisyPrefix } from "@/lib/normalize";
import { pickCanonicalChoice } from "@/lib/canonicalName";

interface CategoryRule {
  category: CategorySlug;
  keywords: string[]; // matched case-insensitively after normalization
  templates: string[]; // {name} placeholder replaced with canonical name
}

const RULES: CategoryRule[] = [
  {
    category: "cricket",
    keywords: [
      "cricket", "ipl", "t20", "odi", "test", "kohli", "rohit", "dhoni", "bumrah",
      "world cup", "wicket", "century", "ind v aus", "vs aus", "vs pak", "vs eng",
      "rcb", "csk", "kkr", "srh", "lsg", "pbks",
      "क्रिकेट", "विराट", "रोहित", "धोनी", "बुमराह", "विश्व कप", "आईपीएल", "विकेट",
    ],
    templates: [
      "{name} पर क्रिकेट प्रेमियों की पूरी नज़र है — मैच की हर अपडेट से सोशल मीडिया गरम है।",
      "{name} को लेकर क्रिकेट जगत में चर्चा तेज़ है; फ़ैन्स लाइव अपडेट्स पर लगे हैं।",
    ],
  },
  {
    category: "sports",
    keywords: [
      "football", "fifa", "hockey", "kabaddi", "badminton", "tennis", "olympic",
      "olympics", "asian games", "wrestler", "wrestling", "athlete", "medal",
      "खेल", "फ़ुटबॉल", "हॉकी", "कबड्डी", "बैडमिंटन", "टेनिस", "ओलंपिक",
    ],
    templates: [
      "{name} खेल प्रेमियों के बीच चर्चा का विषय बना हुआ है।",
      "{name} को लेकर sporting world में हलचल है।",
    ],
  },
  {
    category: "festival",
    keywords: [
      "diwali", "holi", "dussehra", "navratri", "raksha bandhan", "ganesh",
      "chhath", "eid", "christmas", "pongal", "onam", "baisakhi", "lohri",
      "दिवाली", "होली", "दशहरा", "नवरात्रि", "रक्षाबंधन", "गणेश", "छठ", "ईद",
      "क्रिसमस", "त्योहार",
    ],
    templates: [
      "{name} के त्योहार की धूम भारतभर में है — ख़रीदारी, सजावट और शुभकामनाओं की लहर।",
      "त्योहार की रौनक के बीच {name} ट्रेंड कर रहा है।",
    ],
  },
  {
    category: "devotional",
    keywords: [
      "ram", "ramayan", "krishna", "shiva", "mahadev", "ganesh", "hanuman",
      "durga", "kali", "ayodhya", "kashi", "vrindavan", "mata", "mandir", "puja",
      "श्री", "राम", "कृष्ण", "शिव", "महादेव", "गणेश", "हनुमान", "दुर्गा", "मंदिर",
      "पूजा", "भजन", "आरती",
    ],
    templates: [
      "{name} से जुड़ी भक्ति-भावना सोशल मीडिया पर छाई हुई है।",
      "{name} पर भक्तों की आस्था और चर्चा दोनों ट्रेंड में हैं।",
    ],
  },
  {
    category: "finance",
    keywords: [
      "rbi", "sensex", "nifty", "stock", "shares", "ipo", "rupee", "inflation",
      "gst", "budget", "repo rate", "tax", "gold", "silver", "petrol", "diesel",
      "बजट", "रुपया", "महंगाई", "सोना", "चांदी", "शेयर", "बाज़ार", "पेट्रोल",
    ],
    templates: [
      "{name} को लेकर बाज़ार और आम लोग दोनों की निगाहें टिकी हैं।",
      "वित्तीय हलकों में {name} की चर्चा गरम है।",
    ],
  },
  {
    category: "weather",
    keywords: [
      "rains", "rain", "monsoon", "flood", "cyclone", "storm", "heatwave",
      "cold wave", "fog", "snowfall", "weather",
      "बारिश", "मानसून", "बाढ़", "चक्रवात", "तूफ़ान", "लू", "ठंड", "बर्फ़", "मौसम", "कोहरा",
    ],
    templates: [
      "{name} ने स्थानीय जनजीवन को प्रभावित किया है — लोग सावधान रहें।",
      "मौसम की मार और {name} को लेकर अपडेट्स लगातार आ रहे हैं।",
    ],
  },
  {
    category: "politics",
    keywords: [
      "modi", "rahul", "kejriwal", "bjp", "congress", "aap", "election",
      "lok sabha", "rajya sabha", "parliament", "minister", "cabinet", "policy",
      "मोदी", "राहुल", "केजरीवाल", "भाजपा", "कांग्रेस", "चुनाव", "लोकसभा", "मंत्री",
    ],
    templates: [
      "{name} को लेकर राजनीतिक गलियारों में चर्चा तेज़ है।",
      "राजनीति में {name} पर बयानबाज़ी और प्रतिक्रियाएँ जारी हैं।",
    ],
  },
  {
    category: "entertainment",
    keywords: [
      "bollywood", "tollywood", "kollywood", "movie", "film", "trailer", "song",
      "ott", "netflix", "prime video", "hotstar", "actor", "actress", "celeb",
      "shahrukh", "salman", "aamir", "ranveer", "alia", "deepika", "kareena",
      "बॉलीवुड", "फ़िल्म", "गाना", "ट्रेलर", "ओटीटी", "अभिनेता", "अभिनेत्री",
      "stranger things", "squid game", "house of",
    ],
    templates: [
      "{name} को लेकर मनोरंजन जगत में हलचल मची हुई है।",
      "ओटीटी और सिनेमा प्रेमियों के बीच {name} छाया हुआ है।",
    ],
  },
  {
    category: "technology",
    keywords: [
      "ai", "openai", "chatgpt", "gemini", "google", "apple", "iphone",
      "android", "samsung", "tesla", "elon musk", "tech", "launch", "update",
      "टेक्नोलॉजी", "तकनीक", "लॉन्च", "अपडेट", "ऐप",
    ],
    templates: [
      "{name} को लेकर तकनीक की दुनिया में नई हलचल है।",
      "टेक यूज़र्स के बीच {name} ट्रेंड कर रहा है।",
    ],
  },
  {
    category: "regional",
    keywords: [
      "mumbai", "delhi", "bangalore", "bengaluru", "kolkata", "chennai",
      "hyderabad", "pune", "jaipur", "lucknow", "ahmedabad", "kerala",
      "tamil nadu", "andhra", "telangana", "punjab", "rajasthan", "haryana",
      "मुंबई", "दिल्ली", "बेंगलुरु", "कोलकाता", "चेन्नई", "हैदराबाद", "पुणे",
    ],
    templates: [
      "{name} की क्षेत्रीय ख़बर सोशल मीडिया पर चर्चित है।",
      "{name} को लेकर स्थानीय लोगों के बीच चर्चा तेज़ है।",
    ],
  },
  {
    category: "news",
    keywords: [
      "police", "court", "supreme court", "high court", "fir", "arrest",
      "verdict", "judgment", "minister", "scheme", "yojana", "government",
      "पुलिस", "अदालत", "सुप्रीम कोर्ट", "हाई कोर्ट", "गिरफ़्तार", "फ़ैसला",
      "योजना", "सरकार", "आदेश",
    ],
    templates: [
      "{name} एक प्रमुख समाचार बना हुआ है।",
      "{name} पर देशभर से प्रतिक्रियाएँ आ रही हैं।",
    ],
  },
];

const VIRAL_TEMPLATES = [
  "{name} सोशल मीडिया पर तेज़ी से वायरल हो रहा है।",
  "{name} को लेकर इंटरनेट पर ज़बरदस्त चर्चा है।",
];

function pickCategory(text: string): CategorySlug {
  const lower = text.toLowerCase();
  // Token set for exact-word matching of short keywords (avoids "test" matching "protest")
  const tokens = new Set(lower.split(/[\s\p{P}\p{S}]+/u).filter(Boolean));
  for (const rule of RULES) {
    for (const kw of rule.keywords) {
      const k = kw.toLowerCase();
      if (k.includes(" ")) {
        // Multi-word phrase — use substring match
        if (lower.includes(k)) return rule.category;
      } else if (k.length < 5) {
        // Short single-word keyword — require exact token match
        if (tokens.has(k)) return rule.category;
      } else {
        // Longer single-word keyword — substring match OK (unlikely to false-positive)
        if (lower.includes(k)) return rule.category;
      }
    }
  }
  return "viral";
}

function pickTemplate(cat: CategorySlug, seed: number): string {
  const rule = RULES.find((r) => r.category === cat);
  const pool = rule ? rule.templates : VIRAL_TEMPLATES;
  return pool[seed % pool.length];
}

/**
 * Render fallback metadata for a single CandidateGroup.
 * Returns the shape needed by toTrendItems (GeminiOutput-compatible).
 */
export function templateFallback(group: CandidateGroup): GeminiOutput {
  const cleaned = stripNoisyPrefix(group.provisional_name);
  const probeText = [
    cleaned,
    ...group.members.slice(0, 3).map((m) => stripNoisyPrefix(m.tag)),
  ].join(" ");
  const category = pickCategory(probeText);
  const tmpl = pickTemplate(category, normalizeTagWords(cleaned).length);
  const canonical = pickCanonicalName(group);
  const description_hi = tmpl.replace(/\{name\}/g, canonical);

  return {
    group_key: group.group_key,
    canonical_name: canonical,
    description_hi,
    category,
    cultural_importance: 0,
    safety_verdict: "allow",
    safety_reason: "template fallback - no LLM safety check applied",
  };
}

/**
 * Build a canonical name that follows the Hinglish convention without an LLM.
 * Uses the Hindi entity map first; falls back to shortest member.
 */
function pickCanonicalName(group: CandidateGroup): string {
  const memberTags = group.members.map((m) => m.tag);
  const choice = pickCanonicalChoice(memberTags);
  return choice.name;
}
