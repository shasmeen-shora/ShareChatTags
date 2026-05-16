/**
 * Safety filter — layered defense.
 *
 *  1. Static blocklist of profanity/slurs (English + Hindi Devanagari +
 *     transliterated). Hits are an immediate "reject".
 *  2. Gemini's per-group safety_verdict (allow/flag/reject). "reject" wins.
 *  3. flag is a soft signal — items still surface but with a flag in the
 *     response metadata (UI may choose to deprioritize but not hide).
 *
 * Philosophy (per user decision): surface real trends including difficult
 * topics; filter only profanity, sectarian-hate-incitement, NSFW, and content
 * that challenges core safety/beliefs of the Hindi-speaking demographic.
 * Political criticism is NOT filtered.
 */

import { normalizeTag } from "@/lib/normalize";

const BLOCKLIST_RAW: string[] = [
  // Hindi profanity (Devanagari)
  "मादरचोद", "बहनचोद", "भेनचोद", "बहनचो", "भोसड़ी", "भोसडी", "चूतिया", "चुतिया",
  "रंडी", "लंड", "लौड़ा", "लोड़ा", "गांड", "गाँड", "हरामी", "हरामज़ादा", "साला",
  // Transliterated profanity (Roman) - common ShareChat/social spellings
  "madarchod", "behenchod", "bhenchod", "bhosdi", "bhosdike", "chutiya", "chutya",
  "randi", "lund", "lauda", "gaand", "haraami", "harami", "haramzaada",
  "mc", "bc",
  // English slurs / hate / NSFW signals (representative POC list)
  "porn", "xxx", "nude", "naked sex",
  // Communal incitement and slurs commonly weaponized in Indian context
  "katua", "jihadi", "love jihad", "bhakt",
];

const BLOCKLIST = new Set(BLOCKLIST_RAW.map((t) => t.toLowerCase()));

/**
 * Check whether the candidate tag (and optional description) contains any
 * profanity / slur token from the blocklist. Returns the first matching token,
 * or null if clean.
 */
export function profanityHit(text: string): string | null {
  if (!text) return null;
  const norm = normalizeTag(text);
  // exact-word match (token boundary)
  const tokens = new Set(norm.split(/\s+/).filter(Boolean));
  for (const tok of tokens) {
    if (BLOCKLIST.has(tok)) return tok;
  }
  // substring match for compound-word profanity (transliteration variance)
  for (const term of BLOCKLIST) {
    if (term.length >= 5 && norm.includes(term)) return term;
  }
  return null;
}

export type SafetyDecision = "allow" | "flag" | "reject";

interface SafetyInput {
  tag: string;
  description?: string;
  geminiVerdict?: SafetyDecision;
  geminiReason?: string;
}

export interface SafetyOutcome {
  decision: SafetyDecision;
  reason: string;
}

/**
 * Combine static blocklist with Gemini's verdict. The strictest of the two wins.
 * blocklist hit → reject (highest precedence)
 * gemini "reject" → reject
 * gemini "flag" → flag
 * else → allow
 */
export function safetyDecision(input: SafetyInput): SafetyOutcome {
  const blockTag = profanityHit(input.tag);
  const blockDesc = input.description ? profanityHit(input.description) : null;
  if (blockTag || blockDesc) {
    return {
      decision: "reject",
      reason: `blocklist hit: "${blockTag ?? blockDesc}"`,
    };
  }
  if (input.geminiVerdict === "reject") {
    return { decision: "reject", reason: input.geminiReason ?? "Gemini flagged for rejection" };
  }
  if (input.geminiVerdict === "flag") {
    return { decision: "flag", reason: input.geminiReason ?? "Gemini flagged as sensitive" };
  }
  return { decision: "allow", reason: "" };
}
