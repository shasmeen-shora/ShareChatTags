/**
 * Scoring + ranking for the trending pipeline.
 *
 * Formula (locked in APPROACH.md §5):
 *   score(t) = 0.30·z_gt(t)
 *            + 0.25·z_yt(t)
 *            + 0.25·z_news(t)
 *            + 0.15·z_reddit(t)
 *            + 0.05·multi_source_bonus(t)
 *            + 0.10·cultural_importance(t)   (from Gemini, 0 if absent)
 *   heat  = round(100 · sigmoid(score))      (0..100 user-facing)
 *
 *   - Per-source z-scores are computed within the source's contributing
 *     groups (groups that have at least one Candidate from that source).
 *   - Missing-source imputation: groups without a Candidate from a given
 *     source get z = -0.5 for that source (mild penalty for unverified hits).
 *   - Multi-source bonus: 0.5 standard deviations per additional source
 *     beyond the first (cap = +1.5σ at 4 sources).
 */

import type {
  CandidateGroup,
  GeminiOutput,
  SourceContribution,
  SourceName,
  TrendItem,
} from "@/lib/types";
import { CATEGORY_HI } from "@/lib/types";
import { tagSlug } from "@/lib/normalize";

export const WEIGHTS = {
  google_trends: 0.30,
  youtube: 0.25,
  news_rss: 0.25,
  reddit: 0.15,
  multi_source: 0.05,
  cultural_importance: 0.10,
} as const;

const SOURCE_LIST: SourceName[] = ["google_trends", "youtube", "news_rss", "reddit"];

export function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

/**
 * Z-score normalize an array of numbers. Returns array of same length where
 * each value is replaced by its z-score: (x - mean) / stddev.
 * If stddev is 0 (all values equal), returns array of zeros.
 */
export function zScoreNormalize(values: number[]): number[] {
  if (values.length === 0) return [];
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  const variance =
    values.reduce((s, v) => s + (v - mean) * (v - mean), 0) / values.length;
  const std = Math.sqrt(variance);
  if (std === 0 || !isFinite(std)) return values.map(() => 0);
  return values.map((v) => (v - mean) / std);
}

/**
 * For each group, derive a single per-source raw signal:
 *  - sum of raw_scores from that source's members in the group
 *  - 0 if no member from that source
 * Returns a Map<groupIndex, Map<SourceName, rawSignal>>.
 */
export function deriveGroupSignals(groups: CandidateGroup[]): Map<number, Map<SourceName, number>> {
  const out = new Map<number, Map<SourceName, number>>();
  for (let i = 0; i < groups.length; i++) {
    const m = new Map<SourceName, number>();
    for (const src of SOURCE_LIST) m.set(src, 0);
    for (const c of groups[i].members) {
      if (c.source === "gemini") continue;
      const cur = m.get(c.source) ?? 0;
      m.set(c.source, cur + c.raw_score);
    }
    out.set(i, m);
  }
  return out;
}

/**
 * Compute z-scores for each source across only the groups that have a
 * non-zero signal for that source. Groups without that source get -0.5
 * imputation.
 */
export function computeZScoresPerSource(
  groups: CandidateGroup[],
  signals: Map<number, Map<SourceName, number>>,
): Map<number, Map<SourceName, number>> {
  const z = new Map<number, Map<SourceName, number>>();
  for (let i = 0; i < groups.length; i++) {
    z.set(i, new Map<SourceName, number>());
  }
  for (const src of SOURCE_LIST) {
    const indices: number[] = [];
    const values: number[] = [];
    for (let i = 0; i < groups.length; i++) {
      const v = signals.get(i)?.get(src) ?? 0;
      if (v > 0) {
        indices.push(i);
        values.push(v);
      }
    }
    const zs = zScoreNormalize(values);
    for (let i = 0; i < groups.length; i++) {
      const idxInContrib = indices.indexOf(i);
      if (idxInContrib >= 0) {
        z.get(i)!.set(src, zs[idxInContrib]);
      } else {
        // imputation for non-contributing groups
        z.get(i)!.set(src, -0.5);
      }
    }
  }
  return z;
}

interface ScoredGroup {
  group: CandidateGroup;
  groupIndex: number;
  score: number;
  heat: number;
  source_breakdown: SourceContribution[];
  cultural_importance: number;
  gemini?: GeminiOutput;
}

/**
 * Score every group and return them sorted by score desc.
 */
export function scoreGroups(
  groups: CandidateGroup[],
  geminiByKey: Map<string, GeminiOutput> = new Map(),
): ScoredGroup[] {
  const signals = deriveGroupSignals(groups);
  const zs = computeZScoresPerSource(groups, signals);

  const scored: ScoredGroup[] = groups.map((g, i) => {
    const groupZ = zs.get(i)!;
    const z_gt = groupZ.get("google_trends") ?? 0;
    const z_yt = groupZ.get("youtube") ?? 0;
    const z_news = groupZ.get("news_rss") ?? 0;
    const z_reddit = groupZ.get("reddit") ?? 0;

    // multi-source bonus: 0.5σ per additional source beyond the first
    const nonZeroSources = g.sources.filter((s) =>
      SOURCE_LIST.includes(s) && (signals.get(i)?.get(s) ?? 0) > 0,
    );
    const multi = Math.max(0, nonZeroSources.length - 1) * 0.5;

    const gemini = geminiByKey.get(g.group_key);
    const cultural = gemini?.cultural_importance ?? 0;

    const score =
      WEIGHTS.google_trends * z_gt +
      WEIGHTS.youtube * z_yt +
      WEIGHTS.news_rss * z_news +
      WEIGHTS.reddit * z_reddit +
      WEIGHTS.multi_source * multi +
      WEIGHTS.cultural_importance * cultural;

    const heat = Math.round(100 * sigmoid(score));

    const source_breakdown: SourceContribution[] = SOURCE_LIST.map((src) => {
      const zv = groupZ.get(src) ?? 0;
      const weight =
        src === "google_trends" ? WEIGHTS.google_trends :
        src === "youtube" ? WEIGHTS.youtube :
        src === "news_rss" ? WEIGHTS.news_rss : WEIGHTS.reddit;
      return {
        source: src,
        z_score: Number(zv.toFixed(3)),
        weighted: Number((zv * weight).toFixed(3)),
      };
    }).filter((c) => nonZeroSources.includes(c.source));

    return { group: g, groupIndex: i, score, heat, source_breakdown, cultural_importance: cultural, gemini };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored;
}

/**
 * Convert scored groups to user-facing TrendItem objects, using either Gemini
 * output (preferred) or template fallback when Gemini wasn't applied to that
 * group.
 */
export function toTrendItems(
  scored: ScoredGroup[],
  fallback: (g: CandidateGroup) => Pick<GeminiOutput,
    "canonical_name" | "description_hi" | "category" | "safety_verdict" | "cultural_importance"
  >,
  lastRefreshedAt: string,
): TrendItem[] {
  const used = new Set<string>();
  const items: TrendItem[] = [];
  for (const s of scored) {
    const g = s.group;
    const gemini = s.gemini;
    const usingFallback = !gemini;
    const out = gemini ?? fallback(g);
    if (out.safety_verdict === "reject") continue;

    const tag_text = out.canonical_name || g.provisional_name;
    // dedup slug collisions
    let slug = tagSlug(tag_text);
    let n = 2;
    while (used.has(slug)) {
      slug = `${tagSlug(tag_text)}-${n++}`;
    }
    used.add(slug);

    const category = out.category;
    items.push({
      slug,
      tag_text,
      description_hi: out.description_hi,
      category,
      category_hi: CATEGORY_HI[category] ?? CATEGORY_HI.viral,
      heat: s.heat,
      sources: g.sources.filter((src) => src !== "gemini"),
      source_breakdown: s.source_breakdown,
      cultural_importance: usingFallback ? 0 : (out.cultural_importance ?? 0),
      last_refreshed_at: lastRefreshedAt,
      rendered_with_fallback: usingFallback,
    });
  }
  return items;
}
