/**
 * India-relevance filter.
 *
 * All four sources are already India-scoped at source level (Google Trends IN,
 * YouTube IN trending, Indian news RSS bundle, Reddit r/india). So our default
 * stance is "trust the source" — we only drop trends when there's positive
 * evidence they are India-irrelevant.
 *
 * Positive evidence:
 *  - Gemini's cultural_importance signal is strongly negative (< -0.6) AND
 *    the trend only appears in a single source AND that source is the more
 *    permissive one (Reddit / YouTube via Piped, which sometimes bleed in
 *    global content).
 *
 * Otherwise we keep the trend. Ranking will naturally push less culturally
 * important ones lower in the list.
 */

import type { GeminiOutput, SourceName } from "@/lib/types";

interface InputForFilter {
  sources: SourceName[];
  geminiOutput?: GeminiOutput;
}

export interface RelevanceOutcome {
  keep: boolean;
  reason: string;
}

const FOREIGN_SAFE_SOURCES: SourceName[] = ["google_trends", "news_rss"];

export function isIndiaRelevant(input: InputForFilter): RelevanceOutcome {
  const culturalImportance = input.geminiOutput?.cultural_importance ?? 0;

  // If trend appears in a source we trust to be India-curated, keep it.
  const hasTrustedSource = input.sources.some((s) => FOREIGN_SAFE_SOURCES.includes(s));
  if (hasTrustedSource) return { keep: true, reason: "trusted India-scoped source present" };

  // Only-permissive-source case: trust Gemini's verdict if available.
  if (input.geminiOutput && culturalImportance < -0.6) {
    return {
      keep: false,
      reason: `Gemini cultural_importance=${culturalImportance.toFixed(2)} below threshold`,
    };
  }

  // No Gemini, only-permissive sources: keep but the ranking will demote.
  return { keep: true, reason: "no positive evidence to drop" };
}
