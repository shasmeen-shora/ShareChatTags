/**
 * Core types for the ShareChat trending pipeline.
 * Shared by source connectors, ranking, Hindi rendering, and API routes.
 */

export type SourceName =
  | "google_trends"
  | "youtube"
  | "news_rss"
  | "reddit"
  | "gemini";

export type CategorySlug =
  | "cricket"
  | "sports"
  | "news"
  | "entertainment"
  | "festival"
  | "devotional"
  | "finance"
  | "weather"
  | "politics"
  | "regional"
  | "technology"
  | "viral";

export const CATEGORY_HI: Record<CategorySlug, string> = {
  cricket: "क्रिकेट",
  sports: "खेल",
  news: "ख़बरें",
  entertainment: "मनोरंजन",
  festival: "त्योहार",
  devotional: "भक्ति",
  finance: "वित्त",
  weather: "मौसम",
  politics: "राजनीति",
  regional: "क्षेत्रीय",
  technology: "तकनीक",
  viral: "वायरल",
};

export const SOURCE_HI: Record<SourceName, string> = {
  google_trends: "गूगल ट्रेंड्स",
  youtube: "यूट्यूब",
  news_rss: "न्यूज़",
  reddit: "रेडिट",
  gemini: "जेमिनी",
};

/**
 * A single raw item pulled from a source before dedup / ranking.
 * Multiple Candidates from different sources may resolve to the same trend.
 */
export interface Candidate {
  /** Raw tag/title from the source. Casing preserved. */
  tag: string;
  /** Source-native raw score (search interest, view velocity, upvotes, etc.) */
  raw_score: number;
  source: SourceName;
  /** Source-specific metadata for traceability (URL, channel, traffic bucket, etc.) */
  raw_metadata: Record<string, unknown>;
  /** When this candidate was fetched */
  ts: string;
}

/**
 * A grouped trend after heuristic dedup — collects Candidates from possibly
 * multiple sources that refer to the same underlying topic.
 */
export interface CandidateGroup {
  /** Stable group key derived from the strongest member */
  group_key: string;
  /** All raw candidates that merged into this group */
  members: Candidate[];
  /** Distinct sources that contributed to this group */
  sources: SourceName[];
  /** Pre-LLM canonical name (longest non-trivial member tag) */
  provisional_name: string;
}

/**
 * Output of one Gemini call per group (or template fallback).
 */
export interface GeminiOutput {
  group_key: string;
  /** Final canonical tag text. Preserves Hinglish convention (Devanagari for
   *  native Hindi trends, Roman for English-origin trends). */
  canonical_name: string;
  /** Hindi description (Devanagari), 1-2 sentences. */
  description_hi: string;
  category: CategorySlug;
  /** [-1, +1] — Gemini's cultural-importance signal for Hindi-speaking India. */
  cultural_importance: number;
  /** allow | reject | flag */
  safety_verdict: "allow" | "reject" | "flag";
  /** Reason string for logging / debugging. */
  safety_reason?: string;
  /** If this is a semantic duplicate of another group, the canonical_name of
   *  the other group. The orchestrator will merge them. */
  semantic_duplicate_of?: string;
}

/**
 * Per-source contribution to a trend's heat score. The UI uses this to render
 * source chips on the detail page.
 */
export interface SourceContribution {
  source: SourceName;
  /** Z-score normalized contribution to the linear sum (signed). */
  z_score: number;
  /** Weighted contribution = weight * z_score. */
  weighted: number;
}

/**
 * A fully-ranked trend, ready to be returned by /api/trending.
 */
export interface TrendItem {
  /** URL-safe slug for routing to /tag/[slug]. */
  slug: string;
  /** Canonical tag text (preserved casing per Hinglish convention). */
  tag_text: string;
  /** Hindi description. */
  description_hi: string;
  category: CategorySlug;
  category_hi: string;
  /** 0–100, sigmoid-normalized. */
  heat: number;
  /** Distinct sources contributing to this trend. */
  sources: SourceName[];
  source_breakdown: SourceContribution[];
  /** Gemini's cultural-importance signal, or 0 if Gemini was unavailable. */
  cultural_importance: number;
  /** ISO timestamp of when this snapshot was taken. */
  last_refreshed_at: string;
  /** True when this trend was rendered via the template fallback (no Gemini). */
  rendered_with_fallback: boolean;
}

/**
 * A mock ShareChat-style post for the detail view. ALWAYS labeled as demo.
 */
export interface MockPost {
  username: string;
  /** Seed for DiceBear/local avatar */
  avatar_seed: string;
  caption_hi: string;
  likes: number;
  shares: number;
  comments: number;
  /** Always true. The MockPost component renders a "डेमो" badge. */
  is_demo: true;
}

/**
 * Extended trend with detail-view payload.
 */
export interface TrendDetail extends TrendItem {
  /** 2–3 sentence Hindi context summary. */
  summary_hi: string;
  /** True when the summary came from the template fallback. */
  summary_with_fallback: boolean;
  posts: MockPost[];
}

/**
 * Top-level response from /api/trending.
 */
export interface TrendingResponse {
  trends: TrendItem[];
  /** Sources that were unavailable on this fetch. */
  degraded_sources: SourceName[];
  /** ISO timestamp; same as TrendItem.last_refreshed_at. */
  cached_at: string;
  /** Configured TTL in seconds (informational). */
  ttl_seconds: number;
  /** True when ANY trend used template fallback. */
  any_fallback: boolean;
}
