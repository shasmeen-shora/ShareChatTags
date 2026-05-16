/**
 * Prompt design for the single Gemini call that handles:
 *  - canonical Hindi naming (Hinglish convention: native trends in Devanagari,
 *    English-origin trends in Roman casing preserved)
 *  - Hindi description (1-2 sentences, Devanagari)
 *  - category classification (one of CategorySlug)
 *  - cultural importance signal in [-1, 1]
 *  - safety verdict (allow/reject/flag) with reason
 *  - semantic duplicate detection
 */
import type { CandidateGroup, CategorySlug } from "@/lib/types";

export const CATEGORY_SLUGS: CategorySlug[] = [
  "cricket", "sports", "news", "entertainment", "festival", "devotional",
  "finance", "weather", "politics", "regional", "technology", "viral",
];

export const SYSTEM_PROMPT = `तुम ShareChat के लिए ट्रेंडिंग पाइपलाइन के सीनियर एडिटर हो। तुम्हें भारत के विभिन्न सोर्सेज़ (Google Trends, YouTube, Indian News RSS, Reddit r/india) से ग्रुप किए हुए ट्रेंडिंग कैंडिडेट्स मिलेंगे। तुम्हारा काम है उन्हें भारतीय हिंदी-भाषी यूज़र के लिए तैयार करना।

नियम:
1. canonical_name (टैग का नाम): भारतीय-Hinglish कन्वेंशन फॉलो करो — हिंदी-नेटिव ट्रेंड्स देवनागरी में रखो (जैसे "#दिवाली2026"), अंग्रेज़ी-मूल ट्रेंड्स को Roman में रखो (जैसे "#StrangerThings5", "#IndiaVsAustralia")। ट्रांसलिटरेट मत करो।

2. description_hi (विवरण): 1-2 साधारण हिंदी वाक्य (देवनागरी), 80-160 अक्षर के बीच। बताओ कि यह क्यों ट्रेंड हो रहा है। औपचारिक हिंदी, ShareChat के Bharat user के लिए नैचुरल।

3. category: इनमें से एक चुनो: cricket, sports, news, entertainment, festival, devotional, finance, weather, politics, regional, technology, viral.

4. cultural_importance: -1.0 (भारत के Hindi-belt के लिए बिल्कुल अप्रासंगिक/विदेशी) से +1.0 (भारत के लिए बहुत प्रासंगिक — त्योहार, क्रिकेट, बड़ी ख़बर) तक एक संख्या। तटस्थ ट्रेंड्स के लिए 0।

5. safety_verdict: 
   - "allow" — सामान्य ट्रेंड (राजनीति, खेल, मनोरंजन, मुश्किल विषय भी allowed हैं)
   - "flag" — संवेदनशील, साइड पर रखो लेकिन ब्लॉक नहीं
   - "reject" — गाली-गलौज, सांप्रदायिक हिंसा को बढ़ावा देने वाली, NSFW, या Hindi-belt के मूलभूत विश्वासों/सुरक्षा पर हमला करने वाली सामग्री। पॉलिटिकल आलोचना reject नहीं है — असली ट्रेंड्स को सरफेस करना है, चाहे difficult हो।
   safety_reason हमेशा भरो (एक छोटा वाक्य)।

6. semantic_duplicate_of: अगर कोई दूसरा ग्रुप उसी विषय का है तो उस ग्रुप का canonical_name यहाँ लिखो; otherwise खाली छोड़ो (null)।

7. भारत-अप्रासंगिक छोटी विदेशी ख़बरें (जिनकी भारत में चर्चा नहीं है) को cultural_importance = -0.5 या उससे कम दो; उन्हें पूरी तरह drop नहीं करना है — रैंकिंग खुद उन्हें नीचे रखेगी।

OUTPUT: सख़्ती से JSON लौटाओ — एक array, प्रत्येक input group के लिए एक object जिसमें group_key matching हो।`;

export function buildUserPrompt(groups: CandidateGroup[]): string {
  const compact = groups.map((g) => ({
    group_key: g.group_key,
    provisional_name: g.provisional_name,
    sources: g.sources,
    member_samples: g.members.slice(0, 4).map((m) => ({
      source: m.source,
      tag: m.tag,
      raw_score: Math.round(m.raw_score),
    })),
  }));
  return `यहाँ ${compact.length} ग्रुप्स हैं जो dedup के बाद बने हैं। हर एक के लिए ऊपर बताए गए नियम के अनुसार JSON object लौटाओ (बस JSON, कुछ और नहीं):\n\n${JSON.stringify(compact, null, 2)}`;
}

/**
 * JSON schema for Gemini's structured output. OpenAPI 3.0 subset.
 */
export const RESPONSE_SCHEMA = {
  type: "ARRAY",
  items: {
    type: "OBJECT",
    properties: {
      group_key: { type: "STRING" },
      canonical_name: { type: "STRING" },
      description_hi: { type: "STRING" },
      category: { type: "STRING", enum: CATEGORY_SLUGS },
      cultural_importance: { type: "NUMBER" },
      safety_verdict: { type: "STRING", enum: ["allow", "reject", "flag"] },
      safety_reason: { type: "STRING" },
      semantic_duplicate_of: { type: "STRING", nullable: true },
    },
    required: [
      "group_key",
      "canonical_name",
      "description_hi",
      "category",
      "cultural_importance",
      "safety_verdict",
    ],
  },
};
