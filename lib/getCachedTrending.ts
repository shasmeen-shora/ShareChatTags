/**
 * Shared cache for the trending pipeline.
 *
 * Both the API routes (`/api/trending`, `/api/trending/[slug]`) AND the
 * server-rendered pages (`/`, `/tag/[slug]`) MUST go through this function so
 * they all see the same trend list (and therefore the same slugs) within the
 * cache TTL.
 *
 * Implementation note: we use a `globalThis`-keyed cache rather than:
 *  - Next.js `unstable_cache`, which has been inconsistent at sharing state
 *    between server components and route handlers in dev mode of Next 16
 *  - module-scope `let`, which is per-module-instance in Next 16's Turbopack
 *    (route handlers and server components compile to separate modules even
 *    when importing the same file)
 *
 * `globalThis` is shared by every module instance in the same Node process,
 * so this gives us reliable cross-route caching in dev AND within a single
 * Vercel serverless instance. The cache degrades gracefully on cold start.
 */

import { getTrendingTopN } from "@/lib/orchestrator";
import type { TrendingResponse } from "@/lib/types";

export const TRENDING_TTL_SECONDS =
  parseInt(process.env.TRENDING_CACHE_TTL_SECONDS ?? "600", 10) || 600;

const TTL_MS = TRENDING_TTL_SECONDS * 1000;

interface CacheSlot {
  data: TrendingResponse | null;
  expiresAt: number;
  inflight: Promise<TrendingResponse> | null;
}

const SLOT_KEY = "__sharechat_trending_cache_v1__";

function slot(): CacheSlot {
  const g = globalThis as Record<string, unknown>;
  if (!g[SLOT_KEY]) {
    g[SLOT_KEY] = { data: null, expiresAt: 0, inflight: null } satisfies CacheSlot;
  }
  return g[SLOT_KEY] as CacheSlot;
}

/**
 * Return a cached trend list if still fresh, else fetch + cache.
 * Concurrent callers within a single uncached window are coalesced onto the
 * same inflight promise so we don't fan out duplicate source fetches.
 */
export async function getCachedTrending(): Promise<TrendingResponse> {
  const s = slot();
  const now = Date.now();
  if (s.data && now < s.expiresAt) {
    return s.data;
  }
  if (s.inflight) return s.inflight;
  s.inflight = getTrendingTopN({ ttlSeconds: TRENDING_TTL_SECONDS })
    .then((result) => {
      s.data = result;
      s.expiresAt = Date.now() + TTL_MS;
      return result;
    })
    .finally(() => {
      s.inflight = null;
    });
  return s.inflight;
}

/**
 * Force-bypass for `?refresh=1`. Re-fetches and updates the shared cache so
 * subsequent normal callers see the fresh data.
 */
export async function getFreshTrending(): Promise<TrendingResponse> {
  const s = slot();
  const result = await getTrendingTopN({ ttlSeconds: TRENDING_TTL_SECONDS });
  s.data = result;
  s.expiresAt = Date.now() + TTL_MS;
  return result;
}
