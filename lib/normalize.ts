/**
 * Tag normalization helpers.
 *
 * - normalizeTag(s): comparison-friendly canonical string
 *   * lowercased
 *   * # and @ prefixes stripped
 *   * punctuation removed
 *   * whitespace collapsed
 *   * Latin diacritics folded
 *   * Devanagari preserved (NFC normalized)
 *
 * - tagSlug(s): URL-safe slug for /tag/[slug] routing
 *
 * - normalizeTagWords(s): array of meaningful words (stopwords removed)
 */

const STOPWORDS_EN = new Set([
  "the", "a", "an", "in", "on", "at", "of", "to", "and", "is", "was", "are",
  "with", "for", "by", "from", "as", "after", "before", "this", "that",
  "today", "yesterday", "live", "news", "latest", "video", "videos", "shorts",
  "watch", "share", "shares", "trend", "trending", "viral", "india", "indian",
  "vs", "v", "new", "says", "reveals", "amid", "over", "about", "into",
  "be", "or", "it", "its", "their", "his", "her", "we", "us", "you",
  "out", "up", "down", "more", "less", "many", "few", "off", "via",
]);

const STOPWORDS_HI = new Set([
  "का", "की", "के", "में", "से", "है", "हैं", "और", "एक", "ने", "को", "पर",
  "तो", "भी", "ही", "हो", "था", "थी", "थे", "भारत", "इंडिया", "लाइव",
  "ख़बर", "खबर", "वीडियो", "देखें",
]);

function isStopword(word: string): boolean {
  return STOPWORDS_EN.has(word) || STOPWORDS_HI.has(word);
}

function stripDiacriticsLatin(s: string): string {
  // Decompose into base + combining marks, then drop combining marks
  // U+0300–U+036F is the Combining Diacritical Marks block. We carefully
  // preserve Devanagari combining marks (U+0900–U+097F) by only stripping
  // the Latin combining range.
  return s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
}

export function normalizeTag(s: string): string {
  if (!s) return "";
  let out = s
    .replace(/^[#@]/g, "") // leading hashtag or mention
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&[a-z]+;/gi, " ")
    .trim();
  out = stripDiacriticsLatin(out);
  // For Devanagari segments, preserve. Just NFC them so combining marks
  // are reattached consistently.
  out = out.normalize("NFC");
  out = out.toLowerCase();
  // Remove all punctuation and symbols. Keep Latin letters, digits, and
  // characters in the Devanagari block (U+0900–U+097F) + spaces.
  out = out.replace(/[^\p{Letter}\p{Number}\s\u0900-\u097f]+/gu, " ");
  out = out.replace(/\s+/g, " ").trim();
  return out;
}

export function normalizeTagWords(s: string): string[] {
  const norm = normalizeTag(s);
  if (!norm) return [];
  return norm
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !isStopword(w));
}

export function tagSlug(s: string): string {
  if (!s) return "trend";
  // Slug = NFC + lowercased + spaces/punct → hyphens; preserve Devanagari
  let out = stripDiacriticsLatin(s).normalize("NFC").toLowerCase();
  // Remove characters that are NOT letter (any), number, or whitespace/hyphen
  out = out.replace(/[^\p{Letter}\p{Number}\s\u0900-\u097f-]+/gu, "");
  out = out.replace(/[\s_]+/g, "-").replace(/-+/g, "-");
  out = out.replace(/^-|-$/g, "");
  // URL slugs should be reasonably short
  if (out.length > 80) out = out.slice(0, 80).replace(/-[^-]*$/, "");
  return out || "trend";
}

/**
 * Strip the noisy livestream/notification prefixes commonly added by YouTube
 * to make titles more comparable. Also decodes common HTML entities that
 * sometimes leak through RSS feeds.
 */
export function stripNoisyPrefix(s: string): string {
  let out = s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;|&rsquo;|&lsquo;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(parseInt(n, 10)));
  out = out
    .replace(/^[🔴🟢⚡️\u{1F4E1}\u{1F50A}]+\s*/u, "")
    .replace(/^(LIVE|BREAKING|EXCLUSIVE|VIDEO|WATCH|UPDATE):\s*/i, "")
    .replace(/^\[[^\]]+\]\s*/, "")
    .trim();
  return out;
}
