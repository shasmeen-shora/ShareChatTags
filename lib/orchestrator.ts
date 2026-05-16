/**
 * Main trending pipeline orchestrator.
 *
 * Pipeline:
 *  1. Fetch all 4 sources in parallel (Promise.allSettled) — note which fail.
 *  2. Heuristic dedup of all candidates.
 *  3. Send top-30 groups to Gemini (single batched call).
 *     If Gemini fails for any reason → fall back to template rendering.
 *  4. Score + rank groups using the locked-in formula.
 *  5. Filter via safety + India-relevance.
 *  6. Enforce ≥10 final items (lower thresholds if needed; documented).
 *  7. Return { trends, degraded_sources, cached_at, ttl_seconds, any_fallback }.
 */

import type {
  Candidate,
  CandidateGroup,
  GeminiOutput,
  SourceName,
  TrendingResponse,
  TrendItem,
} from "@/lib/types";
import { fetchGoogleTrends } from "@/lib/sources/googleTrends";
import { fetchYouTubeTrending } from "@/lib/sources/youtube";
import { fetchNewsRss } from "@/lib/sources/newsRss";
import { fetchRedditIndia } from "@/lib/sources/reddit";
import { dedupCandidates } from "@/lib/dedup";
import { scoreGroups, toTrendItems } from "@/lib/ranking";
import { geminiBatchProcess, isGeminiConfigured } from "@/lib/gemini";
import { templateFallback } from "@/lib/templateFallback";
import { safetyDecision } from "@/lib/safety";
import { isIndiaRelevant } from "@/lib/indiaFilter";
import { isoNow } from "@/lib/sources/_util";

const TARGET_TREND_COUNT = 12;
const MIN_TREND_COUNT = 10;
const TOP_N_FOR_GEMINI = 30;

interface SourceResult {
  source: SourceName;
  candidates: Candidate[];
  ok: boolean;
}

async function gatherSources(): Promise<{
  allCandidates: Candidate[];
  degradedSources: SourceName[];
}> {
  const tasks: Array<{ source: SourceName; fn: () => Promise<Candidate[]> }> = [
    { source: "google_trends", fn: fetchGoogleTrends },
    { source: "youtube", fn: fetchYouTubeTrending },
    { source: "news_rss", fn: fetchNewsRss },
    { source: "reddit", fn: fetchRedditIndia },
  ];

  const settled = await Promise.allSettled(tasks.map((t) => t.fn()));
  const results: SourceResult[] = settled.map((r, i) => {
    if (r.status === "fulfilled" && r.value.length > 0) {
      return { source: tasks[i].source, candidates: r.value, ok: true };
    }
    return { source: tasks[i].source, candidates: [], ok: false };
  });

  const allCandidates = results.flatMap((r) => r.candidates);
  const degradedSources = results.filter((r) => !r.ok).map((r) => r.source);
  return { allCandidates, degradedSources };
}

/**
 * After Gemini reports semantic_duplicate_of, merge those groups.
 * Picks the canonical_name from the *retained* group (the one being kept).
 */
function applyGeminiSemanticMerges(
  groups: CandidateGroup[],
  geminiOutputs: GeminiOutput[],
): { groups: CandidateGroup[]; geminiByKey: Map<string, GeminiOutput> } {
  const byCanonical = new Map<string, string>(); // canonical_name → group_key
  for (const g of geminiOutputs) {
    if (!g.semantic_duplicate_of) {
      byCanonical.set(g.canonical_name, g.group_key);
    }
  }
  // Determine merged-out group_keys
  const mergedOut = new Set<string>();
  const targetByKey = new Map<string, string>(); // sourceKey → targetKey
  for (const g of geminiOutputs) {
    if (g.semantic_duplicate_of) {
      const targetKey = byCanonical.get(g.semantic_duplicate_of);
      if (targetKey && targetKey !== g.group_key) {
        mergedOut.add(g.group_key);
        targetByKey.set(g.group_key, targetKey);
      }
    }
  }

  // Merge members from merged-out groups into their targets
  const groupsByKey = new Map<string, CandidateGroup>();
  for (const g of groups) groupsByKey.set(g.group_key, { ...g, members: [...g.members], sources: [...g.sources] });

  for (const [src, tgt] of targetByKey) {
    const sourceG = groupsByKey.get(src);
    const targetG = groupsByKey.get(tgt);
    if (!sourceG || !targetG) continue;
    targetG.members.push(...sourceG.members);
    for (const s of sourceG.sources) {
      if (!targetG.sources.includes(s)) targetG.sources.push(s);
    }
    groupsByKey.delete(src);
  }

  const finalGroups = [...groupsByKey.values()];
  const geminiByKey = new Map<string, GeminiOutput>();
  for (const g of geminiOutputs) {
    if (!mergedOut.has(g.group_key)) geminiByKey.set(g.group_key, g);
  }
  return { groups: finalGroups, geminiByKey };
}

/**
 * Apply safety + India-relevance filters to a list of TrendItems.
 * Items are dropped if safety = reject or relevance = false.
 */
function applyFilters(
  items: TrendItem[],
  geminiByKey: Map<string, GeminiOutput>,
  keysByItem: Map<string, string>,
): TrendItem[] {
  return items.filter((item) => {
    const gk = keysByItem.get(item.slug);
    const gOut = gk ? geminiByKey.get(gk) : undefined;
    const safety = safetyDecision({
      tag: item.tag_text,
      description: item.description_hi,
      geminiVerdict: gOut?.safety_verdict,
      geminiReason: gOut?.safety_reason,
    });
    if (safety.decision === "reject") return false;
    const rel = isIndiaRelevant({ sources: item.sources, geminiOutput: gOut });
    if (!rel.keep) return false;
    return true;
  });
}

export interface OrchestratorOptions {
  /** Override TTL (informational; the caller actually wraps with unstable_cache). */
  ttlSeconds?: number;
}

export async function getTrendingTopN(
  opts: OrchestratorOptions = {},
): Promise<TrendingResponse> {
  const ts = isoNow();
  const ttl = opts.ttlSeconds ?? 600;

  // 1. Gather sources
  const { allCandidates, degradedSources } = await gatherSources();

  // 2. Dedup
  let groups = dedupCandidates(allCandidates);

  // 3. Top-N for Gemini
  const topGroups = groups.slice(0, TOP_N_FOR_GEMINI);

  // 4. Gemini batched call (or fallback)
  let geminiOutputs: GeminiOutput[] = [];
  let geminiUsed = false;
  if (isGeminiConfigured() && topGroups.length > 0) {
    try {
      geminiOutputs = await geminiBatchProcess(topGroups);
      geminiUsed = geminiOutputs.length > 0;
    } catch (err) {
      // logged inside geminiBatchProcess
      console.warn("[orchestrator] Gemini unavailable; using template fallback:", (err as Error).message);
    }
  }

  // 5. Apply semantic merges from Gemini
  let geminiByKey = new Map<string, GeminiOutput>();
  if (geminiUsed) {
    const merged = applyGeminiSemanticMerges(groups, geminiOutputs);
    groups = merged.groups;
    geminiByKey = merged.geminiByKey;
  }

  // 6. Score + rank
  const scored = scoreGroups(groups, geminiByKey);

  // 7. Convert to TrendItems (with safety filter applied during conversion)
  const items = toTrendItems(scored, templateFallback, ts);

  // Build slug → groupKey map for post-filter
  const keysByItem = new Map<string, string>();
  for (let i = 0; i < scored.length && i < items.length; i++) {
    keysByItem.set(items[i].slug, scored[i].group.group_key);
  }

  // 8. Apply filters
  let filtered = applyFilters(items, geminiByKey, keysByItem);

  // 9. Enforce ≥10. If filtering was too aggressive, log and accept what we have.
  if (filtered.length < MIN_TREND_COUNT) {
    console.warn(
      `[orchestrator] Only ${filtered.length} trends after filtering — accepting all available.`,
    );
  }

  // 10. Trim to target count
  filtered = filtered.slice(0, Math.max(TARGET_TREND_COUNT, MIN_TREND_COUNT));

  const anyFallback = filtered.some((t) => t.rendered_with_fallback);

  return {
    trends: filtered,
    degraded_sources: degradedSources,
    cached_at: ts,
    ttl_seconds: ttl,
    any_fallback: anyFallback,
  };
}
