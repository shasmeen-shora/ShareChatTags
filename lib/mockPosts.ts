/**
 * Synthesize 2 ShareChat-style mock posts for a given trend.
 * Posts are clearly labeled is_demo:true and the UI renders a "डेमो" pill.
 *
 * Strategy:
 *  - Caption text is template-based (Hindi), grounded in the trend's category.
 *  - Avatar seed is a stable hash of username so DiceBear (or any
 *    deterministic avatar generator) gives a consistent face per user.
 *  - Likes / shares / comments are scaled by the trend's heat so the numbers
 *    look believable next to the heat score.
 */

import type { CategorySlug, MockPost, TrendItem } from "@/lib/types";

interface UserSeed {
  username: string;
}

const USERS: UserSeed[] = [
  { username: "cricketfan_in" },
  { username: "desi_sports" },
  { username: "bharat_news_24" },
  { username: "ipl_lover" },
  { username: "bollywood_buff_99" },
  { username: "mumbai_local" },
  { username: "delhi_diary" },
  { username: "kolkata_calling" },
  { username: "tech_with_arjun" },
  { username: "shubh_din" },
  { username: "rasoi_aur_zindagi" },
  { username: "money_baat" },
  { username: "weather_watcher" },
  { username: "shanti_sandesh" },
  { username: "viral_only_in" },
  { username: "khabri_bhaiya" },
  { username: "punjabi_pind" },
  { username: "gully_journo" },
  { username: "south_se_seedha" },
  { username: "office_canteen" },
  { username: "metro_se_baat" },
  { username: "filmi_chai" },
  { username: "yaari_dosti" },
  { username: "morning_chai_walla" },
  { username: "patna_se_pyaar" },
];

const CAPTION_TEMPLATES: Record<CategorySlug, string[]> = {
  cricket: [
    "{tag} पर सबकी निगाहें — आज का मैच इतिहास बनाने वाला है! क्या आप भी मेरे साथ देख रहे हैं?",
    "क्या मुक़ाबला है! {tag} में हर ओवर रोमांच भर रहा है। 🏏",
    "{tag} के लिए मेरी प्रेडिक्शन — कमेंट में बताइए आपकी क्या राय है।",
    "{tag} का यह कैच तो याद रखा जाएगा। 👀",
    "अरे यार, {tag} में क्या ज़बरदस्त खेल हो रहा है! फ़ैन्स पागल हैं।",
    "{tag} का स्कोरकार्ड देखकर मेरा दिल बैठा जा रहा है 😅",
    "{tag} में कप्तानी की मिसाल — सलाम है इन खिलाड़ियों को।",
  ],
  sports: [
    "{tag} ने हम सबको गर्व करने का मौक़ा दिया है! 🇮🇳",
    "मेहनत का असली रंग दिखता है {tag} में। शाबाश!",
    "{tag} पर मेरी आँखें भर आईं — क्या परफ़ॉर्मेंस!",
    "{tag} में हर एथलीट जीत का हक़दार है।",
    "ये है असली खेल भावना — {tag} में दिख रही है।",
  ],
  news: [
    "{tag} — एक ज़रूरी ख़बर जो हर भारतीय को जाननी चाहिए। शेयर करें।",
    "{tag} पर मेरी राय: ये बदलाव ज़रूरी था। आप क्या सोचते हैं?",
    "{tag} पढ़कर मन भारी हो गया। प्रार्थना है सब ठीक हो।",
    "{tag} ने सोचने पर मजबूर कर दिया है। हम सब को जागरूक रहना होगा।",
    "{tag} पर मीडिया चुप क्यों है? कोई और बात कर रहा है?",
    "{tag} एक आँख खोलने वाली घटना है। अब क्या कदम उठेंगे?",
    "{tag} को लेकर मेरे मन में बहुत सवाल हैं। और जानकारी ढूंढ रहा हूं।",
  ],
  entertainment: [
    "{tag} देख कर मन प्रसन्न हो गया! बाक़ी सब भी देखें, ज़रूर पसंद आएगा।",
    "{tag} का सीन तो कमाल है! रीप्ले के लायक।",
    "{tag} के बारे में आज ही सुना — कोई और देख रहा है?",
    "{tag} का यह डायलॉग सीधा दिल में उतर गया। ❤️",
    "{tag} वाला म्यूज़िक तो दिनभर बजता रहेगा अब।",
    "स्पॉइलर अलर्ट! {tag} का अंत मत बताना किसी को 🙊",
    "{tag} ने मेरे वीकेंड को बेहतरीन बना दिया।",
  ],
  festival: [
    "{tag} की हार्दिक शुभकामनाएँ! पूरे परिवार के साथ ख़ुशियाँ बाँटिए। 🪔",
    "{tag} पर घर की सजावट देखिए — मम्मी ने कमाल किया है! ❤️",
    "{tag} पर मिठाई के बिना बात नहीं बनती। क्या बना रहे हैं आप?",
    "{tag} की रौनक से बाज़ार चमक उठा है। सब ख़ुश हैं।",
    "{tag} की पूजा का प्रसाद सबसे प्यारा होता है। 🙏",
  ],
  devotional: [
    "जय श्री राम 🙏 {tag} पर हम सब का आशीर्वाद बना रहे।",
    "{tag} — आस्था की शक्ति सबसे बड़ी है। 🕉️",
    "{tag} पर मन में अपार शांति है। प्रभु का आशीर्वाद।",
    "{tag} के दर्शन कर के दिन धन्य हो गया।",
    "{tag} की महिमा अद्भुत है। 🪷",
  ],
  finance: [
    "{tag} का असर हम सब पर पड़ेगा। समझदारी से ख़र्च करें।",
    "{tag} पर मेरी राय: निवेश करने से पहले अच्छे से सोचें।",
    "{tag} देख कर मेरा बजट हिल गया है। 😩",
    "{tag} वाले फ़ैसले से छोटे व्यापारियों को नुक़सान होगा।",
    "{tag} — अच्छे दिन के दावे और हक़ीक़त में फ़र्क़ है।",
  ],
  weather: [
    "{tag} की वजह से आज दिन ख़राब है — सुरक्षित रहें, घर पर रहें।",
    "{tag} में सब अपना ख़याल रखें। पानी पीते रहिए। 🌧️",
    "{tag} ने हमारे शहर को ठहरा दिया है। ट्रैफ़िक जाम चारों तरफ़।",
    "{tag} में बच्चों का स्कूल बंद कर देना चाहिए।",
    "{tag} ने मौसम का मज़ा ही ले लिया। चाय-पकौड़ा टाइम! ☕",
  ],
  politics: [
    "{tag} पर मेरी राय — ये मुद्दा देश के लिए अहम है। आप क्या सोचते हैं?",
    "{tag} को लेकर हर तरफ़ चर्चा है। जागरूक रहें।",
    "{tag} के बाद विपक्ष की चुप्पी कुछ कहती है।",
    "{tag} पर सबको खुलकर बोलना चाहिए। ये देश की बात है।",
    "{tag} इतिहास में दर्ज होगा। समय बताएगा कि सही था या ग़लत।",
    "{tag} पर सोशल मीडिया गरम है, लेकिन ज़मीनी हक़ीक़त अलग है।",
  ],
  regional: [
    "{tag} — हमारे यहाँ की ख़बर! स्थानीय मामलों पर ध्यान देना ज़रूरी है।",
    "{tag} ने हम सबको हिला दिया है। एक-दूसरे का साथ दें।",
    "{tag} में पीड़ितों के लिए मेरी प्रार्थनाएँ।",
    "{tag} स्थानीय प्रशासन की लापरवाही दिखाता है।",
    "{tag} पर हमारे विधायक चुप क्यों हैं?",
  ],
  technology: [
    "{tag} — टेक की दुनिया में बड़ा बदलाव! क्या आप भी आज़माएँगे?",
    "{tag} के बारे में सुना? बहुत क्रांतिकारी लग रहा है!",
    "{tag} ने मेरे काम करने का तरीक़ा बदल दिया है।",
    "{tag} — गेम-चेंजर है या हाइप? आप क्या कहेंगे?",
    "{tag} वाला फ़ीचर अगले अपडेट में आना चाहिए था।",
  ],
  viral: [
    "{tag} — सब लोग देख रहे हैं! आप भी देख लीजिए। 🔥",
    "{tag} ने तो सोशल मीडिया हिला दिया है! कमाल है।",
    "{tag} वाली रील देखी क्या? मस्त है यार 😂",
    "{tag} पर हर ग्रुप में मेसेज आ रहा है।",
    "{tag} — आज की सबसे बड़ी चर्चा। मिस मत करिए।",
    "{tag} पर मेरे दोस्त 100 बार भेज चुके हैं 😅",
  ],
};

function pickFrom<T>(arr: T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length];
}

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) | 0;
  }
  return h;
}

/**
 * Scale a base-engagement value by the trend's heat score. Higher-heat trends
 * have more engagement.
 */
function scaleByHeat(base: number, heat: number): number {
  // heat=50 → 1×, heat=90 → ~5×, heat=20 → ~0.2×
  const m = Math.exp((heat - 50) / 25);
  return Math.round(base * m);
}

export function buildMockPosts(trend: TrendItem, count = 10): MockPost[] {
  const seed = hashString(trend.slug);
  const captions = CAPTION_TEMPLATES[trend.category] ?? CAPTION_TEMPLATES.viral;
  const out: MockPost[] = [];
  const usedUsers = new Set<string>();
  for (let i = 0; i < count; i++) {
    let user = pickFrom(USERS, seed + i * 17);
    let salt = 1;
    while (usedUsers.has(user.username) && salt < USERS.length) {
      user = pickFrom(USERS, seed + i * 17 + salt * 113);
      salt++;
    }
    usedUsers.add(user.username);
    const captionTmpl = pickFrom(captions, seed + i * 31);
    const caption = captionTmpl.replace(/\{tag\}/g, trend.tag_text);
    out.push({
      username: user.username,
      avatar_seed: user.username,
      caption_hi: caption,
      likes: scaleByHeat(800 + (Math.abs(seed + i * 41) % 4000), trend.heat),
      shares: scaleByHeat(120 + (Math.abs(seed + i * 53) % 600), trend.heat),
      comments: scaleByHeat(30 + (Math.abs(seed + i * 67) % 250), trend.heat),
      is_demo: true,
    });
  }
  return out;
}

/**
 * Generate a short Hindi summary for the detail view. Uses Gemini if
 * available; otherwise a richer template than the description.
 */
export function buildTemplateSummary(trend: TrendItem): string {
  const tail: Record<CategorySlug, string> = {
    cricket: "क्रिकेट प्रेमी हर अपडेट पर निगाह बनाए हुए हैं और सोशल मीडिया पर चर्चा गरम है।",
    sports: "खेल जगत में इसे लेकर उत्साह बना हुआ है।",
    news: "देशभर से इस पर प्रतिक्रियाएँ आ रही हैं।",
    entertainment: "मनोरंजन प्रेमी इसके बारे में लगातार बात कर रहे हैं।",
    festival: "त्योहार की रौनक ने सोशल मीडिया पर ख़ुशियाँ बिखेर दी हैं।",
    devotional: "श्रद्धालुओं के बीच इसकी चर्चा गहरी होती जा रही है।",
    finance: "बाज़ार और आम लोग दोनों इसका असर महसूस कर रहे हैं।",
    weather: "स्थानीय जीवन प्रभावित हुआ है — सतर्क रहना ज़रूरी है।",
    politics: "राजनीतिक हलकों में बयानबाज़ी जारी है।",
    regional: "स्थानीय स्तर पर इसका असर साफ़ दिख रहा है।",
    technology: "टेक यूज़र्स इस अपडेट को बारीक़ी से देख रहे हैं।",
    viral: "इंटरनेट पर यह तेज़ी से फैल रहा है।",
  };
  return `${trend.description_hi} ${tail[trend.category] ?? tail.viral}`;
}
