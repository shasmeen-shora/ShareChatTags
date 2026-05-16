/**
 * Entity-aware canonical-name extraction. NO LLM dependency.
 *
 * Given the raw text from a source (an English news headline, a YouTube title, etc.),
 * try to produce a Hindi-leaning canonical tag name by:
 *   1. Greedy matching against HINDI_ENTITY_MAP (longest first, with word boundaries).
 *   2. If 1+ entities found, return the first one (the primary subject).
 *   3. Otherwise fall back to the original tag, aggressively truncated.
 *
 * The output is intended for `tag_text` in the API and the headline on cards.
 */

import { stripNoisyPrefix } from "@/lib/normalize";
import { ALL_TRANSLATIONS_BY_LENGTH, ENTITY_ENTRIES_BY_LENGTH } from "@/lib/hindiEntityMap";

const MAX_TAG_LEN = 40;

function isWordBoundary(ch: string | undefined): boolean {
  if (ch === undefined) return true;
  return !/[\p{Letter}\p{Number}]/u.test(ch);
}

/**
 * Find Hindi entities in text. Greedy: longest keys checked first; once a span
 * is consumed it cannot be matched again.
 */
export function findHindiEntities(text: string): string[] {
  if (!text) return [];
  const lower = text.toLowerCase();
  // Track consumed ranges so a short match inside a long match is skipped.
  const consumed: Array<[number, number]> = [];
  const found: Array<{ start: number; hindi: string }> = [];

  function overlapsConsumed(s: number, e: number): boolean {
    for (const [cs, ce] of consumed) {
      if (!(e <= cs || s >= ce)) return true;
    }
    return false;
  }

  for (const [eng, hindi] of ENTITY_ENTRIES_BY_LENGTH) {
    let idx = 0;
    while ((idx = lower.indexOf(eng, idx)) !== -1) {
      const end = idx + eng.length;
      const left = lower[idx - 1];
      const right = lower[end];
      const leftOk = isWordBoundary(left);
      const rightOk = isWordBoundary(right);
      if (leftOk && rightOk && !overlapsConsumed(idx, end)) {
        consumed.push([idx, end]);
        found.push({ start: idx, hindi });
      }
      idx = end;
    }
  }

  return found.sort((a, b) => a.start - b.start).map((f) => f.hindi);
}

/**
 * Truncate to ~MAX_TAG_LEN chars, cutting at word boundary if possible.
 */
function truncateNicely(s: string): string {
  if (s.length <= MAX_TAG_LEN) return s;
  const cut = s.slice(0, MAX_TAG_LEN);
  const lastSpace = cut.lastIndexOf(" ");
  if (lastSpace > 16) return cut.slice(0, lastSpace).trimEnd();
  return cut.trimEnd();
}

/**
 * Decide the final tag_text for a candidate-group given a list of member tag
 * strings. Priority order:
 *
 *  1. If any member is already mostly Devanagari and short, prefer it (no
 *     translation needed).
 *  2. Otherwise, scan all members for entity matches and pick a Hindi entity-
 *     based name (first entity by position, possibly combined with a second).
 *  3. Otherwise pick the shortest member tag, truncated.
 *
 * Returns { name, isFromEntityMap } so the caller knows whether to trust the
 * description template that references this name.
 */
export interface CanonicalChoice {
  name: string;
  /** True if name was produced via entity-map translation. */
  isFromEntityMap: boolean;
  /** True if name is in Devanagari script. */
  isDevanagari: boolean;
}

const HEAVY_DEVANAGARI_RATIO = 0.6;

function fractionDevanagari(s: string): number {
  if (!s) return 0;
  let dev = 0, total = 0;
  for (const ch of s) {
    if (/\s/.test(ch)) continue;
    total++;
    if (/[\u0900-\u097f]/.test(ch)) dev++;
  }
  return total === 0 ? 0 : dev / total;
}

export function pickCanonicalChoice(memberTags: string[]): CanonicalChoice {
  const cleaned = memberTags.map((t) => stripNoisyPrefix(t)).filter((t) => t.length > 0);
  if (cleaned.length === 0) {
    return { name: "Trend", isFromEntityMap: false, isDevanagari: false };
  }

  // 1. Prefer an existing Devanagari-heavy member if short enough
  const devShortlist = cleaned
    .filter((t) => fractionDevanagari(t) >= HEAVY_DEVANAGARI_RATIO && t.length <= 48)
    .sort((a, b) => a.length - b.length);
  if (devShortlist.length > 0) {
    return {
      name: truncateNicely(devShortlist[0]),
      isFromEntityMap: false,
      isDevanagari: true,
    };
  }

  // 2. Scan every member for entity matches, pick the longest entity-list
  //    that appears in any member, and use up to 2 entities joined.
  let bestEntities: string[] = [];
  for (const m of cleaned) {
    const entities = findHindiEntities(m);
    if (entities.length > bestEntities.length) {
      bestEntities = entities;
    }
  }
  if (bestEntities.length === 1) {
    return { name: bestEntities[0], isFromEntityMap: true, isDevanagari: true };
  }
  if (bestEntities.length >= 2) {
    return {
      name: truncateNicely(`${bestEntities[0]} · ${bestEntities[1]}`),
      isFromEntityMap: true,
      isDevanagari: true,
    };
  }

  // 3. No entity match — try in-place translation of the shortest member.
  //    The expanded glossary (verbs/objects/abstracts) often produces a
  //    mostly-Hindi version even when no proper noun is present.
  const sortedByLen = [...cleaned].sort((a, b) => a.length - b.length);
  for (const member of sortedByLen.slice(0, 3)) {
    const translated = translateInPlace(member);
    if (translated !== member && fractionDevanagari(translated) >= 0.4) {
      return {
        name: truncateNicely(translated),
        isFromEntityMap: true,
        isDevanagari: fractionDevanagari(translated) >= HEAVY_DEVANAGARI_RATIO,
      };
    }
  }

  // 4. Final fallback — shortest member as-is, truncated.
  const shortest = sortedByLen[0];
  return {
    name: truncateNicely(shortest),
    isFromEntityMap: false,
    isDevanagari: fractionDevanagari(shortest) >= HEAVY_DEVANAGARI_RATIO,
  };
}

/**
 * In-place translation: replace every recognized English term in the text
 * with its Hindi equivalent. Uses greedy longest-first matching with strict
 * word boundaries so "modify" never matches "modi".
 *
 * Result is typically Hinglish (mixed Hindi/Latin) but with significantly
 * more Devanagari than the input. Word order stays English-original — we
 * make no attempt at Hindi grammar.
 */
function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function translateInPlace(text: string): string {
  if (!text) return text;
  let result = text;
  for (const [eng, hindi] of ALL_TRANSLATIONS_BY_LENGTH) {
    const re = new RegExp(
      `(?<![\\p{L}\\p{N}])${escapeRegex(eng)}(?![\\p{L}\\p{N}])`,
      "giu",
    );
    result = result.replace(re, hindi);
  }
  // Collapse extra whitespace introduced by multi-word replacements
  return result.replace(/\s+/g, " ").trim();
}
