/**
 * Heuristic dedup of Candidates across sources.
 *
 * Strategy:
 *  1. Process candidates in raw_score descending order (highest signal first
 *     gets to seed groups).
 *  2. For each candidate, compute similarity against the best-scoring member
 *     of every existing group.
 *  3. similarity = max(word_containment, jaro_winkler - 0.1)
 *     - word_containment: |normWords(a) ∩ normWords(b)| / min(|a|, |b|)
 *       Handles "Virat Kohli" ⊂ "Virat Kohli reveals why RCB...".
 *     - jaro_winkler: char-level similarity for typos and short tags.
 *  4. If best similarity ≥ MERGE_THRESHOLD, merge; otherwise start a new group.
 *
 * Output groups carry distinct source diversity and a provisional canonical name
 * (the shortest non-trivial member tag, which best reflects "the topic").
 */

import type { Candidate, CandidateGroup, SourceName } from "@/lib/types";
import { normalizeTag, normalizeTagWords, stripNoisyPrefix } from "@/lib/normalize";
import { pickCanonicalChoice } from "@/lib/canonicalName";

const MERGE_THRESHOLD = 0.66;

/**
 * Jaro-Winkler similarity (0..1) on lowercased strings.
 * Standard implementation: Jaro distance + Winkler's common-prefix bonus.
 */
export function jaroWinkler(a: string, b: string): number {
  if (!a && !b) return 1;
  if (!a || !b) return 0;
  const s1 = a;
  const s2 = b;
  if (s1 === s2) return 1;

  const matchDistance = Math.max(0, Math.floor(Math.max(s1.length, s2.length) / 2) - 1);
  const s1Matches = new Array<boolean>(s1.length).fill(false);
  const s2Matches = new Array<boolean>(s2.length).fill(false);
  let matches = 0;
  for (let i = 0; i < s1.length; i++) {
    const lo = Math.max(0, i - matchDistance);
    const hi = Math.min(i + matchDistance + 1, s2.length);
    for (let j = lo; j < hi; j++) {
      if (s2Matches[j]) continue;
      if (s1[i] !== s2[j]) continue;
      s1Matches[i] = true;
      s2Matches[j] = true;
      matches++;
      break;
    }
  }
  if (matches === 0) return 0;
  let transpositions = 0;
  let k = 0;
  for (let i = 0; i < s1.length; i++) {
    if (!s1Matches[i]) continue;
    while (!s2Matches[k]) k++;
    if (s1[i] !== s2[k]) transpositions++;
    k++;
  }
  const t = transpositions / 2;
  const m = matches;
  const jaro = (m / s1.length + m / s2.length + (m - t) / m) / 3;
  // Winkler: bonus for matching prefix (up to 4 chars)
  let prefix = 0;
  const maxPrefix = Math.min(4, s1.length, s2.length);
  for (let i = 0; i < maxPrefix; i++) {
    if (s1[i] === s2[i]) prefix++;
    else break;
  }
  return jaro + prefix * 0.1 * (1 - jaro);
}

export function wordContainment(aWords: string[], bWords: string[]): number {
  if (aWords.length === 0 || bWords.length === 0) return 0;
  const setA = new Set(aWords);
  const setB = new Set(bWords);
  let intersect = 0;
  for (const w of setA) if (setB.has(w)) intersect++;
  const smaller = Math.min(setA.size, setB.size);
  return intersect / smaller;
}

export function similarity(a: string, b: string): number {
  const aClean = stripNoisyPrefix(a);
  const bClean = stripNoisyPrefix(b);
  const aWords = normalizeTagWords(aClean);
  const bWords = normalizeTagWords(bClean);
  const wc = wordContainment(aWords, bWords);
  // If both tags are very short (1 word after stopwords), word containment
  // alone is too coarse; fall back to char similarity.
  if (aWords.length <= 1 || bWords.length <= 1) {
    const jw = jaroWinkler(normalizeTag(aClean), normalizeTag(bClean));
    return Math.max(wc, jw - 0.05);
  }
  // If word containment is decisive (>= 0.66 with at least 2 shared words),
  // accept that; otherwise also consider char-level similarity.
  const sharedWordCount = aWords.filter((w) => bWords.includes(w)).length;
  if (wc >= 0.66 && sharedWordCount >= 2) return wc;
  const jw = jaroWinkler(normalizeTag(aClean), normalizeTag(bClean));
  return Math.max(wc, jw - 0.1);
}

/**
 * Group similar candidates. Returns sorted (heaviest group first).
 */
export function dedupCandidates(candidates: Candidate[]): CandidateGroup[] {
  const sorted = [...candidates].sort((a, b) => b.raw_score - a.raw_score);
  const groups: Candidate[][] = [];

  for (const cand of sorted) {
    let bestIdx = -1;
    let bestSim = 0;
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      let s = 0;
      // Compare against the strongest (first-added) member as the group anchor
      const anchor = g[0];
      s = similarity(cand.tag, anchor.tag);
      if (s > bestSim) {
        bestSim = s;
        bestIdx = i;
      }
    }
    if (bestSim >= MERGE_THRESHOLD && bestIdx >= 0) {
      groups[bestIdx].push(cand);
    } else {
      groups.push([cand]);
    }
  }

  return groups.map((members, i): CandidateGroup => {
    const sources = Array.from(new Set(members.map((m) => m.source))) as SourceName[];
    const provisionalName = pickProvisionalName(members);
    return {
      group_key: `g${i.toString().padStart(3, "0")}-${normalizeTag(provisionalName).slice(0, 32).replace(/\s+/g, "-")}`,
      members,
      sources,
      provisional_name: provisionalName,
    };
  });
}

/**
 * Pick the best canonical name for a group. Uses pickCanonicalChoice from
 * lib/canonicalName.ts which is entity-aware (Hindi entity map for politicians,
 * cricketers, cities, festivals, etc.) so English headlines often become a
 * short Devanagari tag without any LLM call.
 */
function pickProvisionalName(members: Candidate[]): string {
  const top = [...members]
    .sort((a, b) => b.raw_score - a.raw_score)
    .slice(0, 6)
    .map((m) => m.tag);
  const choice = pickCanonicalChoice(top);
  return choice.name;
}
