import type { Candidate } from "@/lib/types";
import { isoNow, safeFetch, warn } from "@/lib/sources/_util";

/**
 * Fetch trending YouTube videos in India.
 *
 * Strategy:
 *   1. If YOUTUBE_API_KEY is set, use the official YouTube Data API v3
 *      (10k units/day free, deterministic).
 *   2. Otherwise, fall back to a public Piped instance (open-source YouTube
 *      proxy with /trending JSON API). Piped instances are volunteer-run and
 *      can be flaky, so we try several in order.
 *   3. If all fall through, return [] and let the source be marked degraded.
 *
 * Note: scraping the YouTube trending HTML page directly no longer works as
 * of late 2024 - YouTube only serves the trending grid to logged-in sessions.
 */
const PIPED_INSTANCES = [
  "https://pipedapi.kavin.rocks",
  "https://pipedapi.r4fo.com",
  "https://pipedapi.adminforge.de",
  "https://pipedapi.smnz.de",
  "https://api.piped.private.coffee",
];

export async function fetchYouTubeTrending(): Promise<Candidate[]> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (apiKey && apiKey.trim().length > 0) {
    const c = await fetchViaApi(apiKey);
    if (c.length > 0) return c;
  }
  return await fetchViaPiped();
}

interface YtApiVideo {
  id?: string;
  snippet?: { title?: string; channelTitle?: string; categoryId?: string };
  statistics?: { viewCount?: string; likeCount?: string };
}

async function fetchViaApi(apiKey: string): Promise<Candidate[]> {
  try {
    const url =
      "https://www.googleapis.com/youtube/v3/videos" +
      "?part=snippet,statistics&chart=mostPopular&regionCode=IN&maxResults=25" +
      `&key=${encodeURIComponent(apiKey)}`;
    const res = await safeFetch(url, { timeoutMs: 8000 }, "youtube_api");
    const data = (await res.json()) as { items?: YtApiVideo[] };
    const ts = isoNow();
    const candidates: Candidate[] = [];
    for (const v of data.items ?? []) {
      const tag = v.snippet?.title?.trim();
      if (!tag) continue;
      const views = parseInt(v.statistics?.viewCount ?? "0", 10) || 0;
      candidates.push({
        tag,
        raw_score: views,
        source: "youtube",
        raw_metadata: {
          video_id: v.id ?? null,
          channel: v.snippet?.channelTitle ?? null,
          category_id: v.snippet?.categoryId ?? null,
          likes: parseInt(v.statistics?.likeCount ?? "0", 10) || 0,
          via: "api",
        },
        ts,
      });
    }
    return candidates;
  } catch (err) {
    warn("youtube_api", "fetch failed", { error: (err as Error).message });
    return [];
  }
}

interface PipedVideo {
  url?: string;
  title?: string;
  uploaderName?: string;
  uploaderUrl?: string;
  views?: number;
  duration?: number;
  uploadedDate?: string;
  shortDescription?: string | null;
  type?: string;
}

async function fetchViaPiped(): Promise<Candidate[]> {
  for (const base of PIPED_INSTANCES) {
    try {
      const url = `${base}/trending?region=IN`;
      const res = await safeFetch(url, { timeoutMs: 6000 }, `piped:${base}`);
      const data = (await res.json()) as PipedVideo[];
      if (!Array.isArray(data) || data.length === 0) {
        warn("youtube_piped", `${base} returned empty`);
        continue;
      }
      const ts = isoNow();
      const candidates: Candidate[] = [];
      const total = data.length;
      for (let i = 0; i < Math.min(25, data.length); i++) {
        const v = data[i];
        const tag = (v.title ?? "").trim();
        if (!tag) continue;
        const views = typeof v.views === "number" && v.views > 0 ? v.views : (total - i) * 10_000;
        candidates.push({
          tag,
          raw_score: views,
          source: "youtube",
          raw_metadata: {
            video_url: v.url ?? null,
            channel: v.uploaderName ?? null,
            views: v.views ?? null,
            duration_s: v.duration ?? null,
            uploaded: v.uploadedDate ?? null,
            via: "piped",
            piped_instance: base,
            rank: i + 1,
          },
          ts,
        });
      }
      if (candidates.length > 0) return candidates;
    } catch (err) {
      warn("youtube_piped", `instance ${base} failed`, { error: (err as Error).message });
      // try next instance
    }
  }
  return [];
}
