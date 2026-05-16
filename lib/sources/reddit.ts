import type { Candidate } from "@/lib/types";
import { isoNow, safeFetch, warn } from "@/lib/sources/_util";

interface RedditPost {
  data?: {
    title?: string;
    permalink?: string;
    url?: string;
    ups?: number;
    num_comments?: number;
    created_utc?: number;
    over_18?: boolean;
    link_flair_text?: string | null;
    subreddit?: string;
  };
}

interface RedditResponse {
  data?: { children?: RedditPost[] };
}

export async function fetchRedditIndia(): Promise<Candidate[]> {
  try {
    const res = await safeFetch(
      "https://www.reddit.com/r/india/hot.json?limit=50",
      {
        timeoutMs: 6000,
        headers: {
          Accept: "application/json",
          "Accept-Language": "en-IN,en;q=0.9,hi;q=0.8",
        },
      },
      "reddit",
    );
    const data = (await res.json()) as RedditResponse;
    const now = Date.now() / 1000;
    const ts = isoNow();
    const candidates: Candidate[] = [];

    for (const post of data.data?.children ?? []) {
      const d = post.data;
      if (!d?.title) continue;
      if (d.over_18) continue;
      const createdUtc = d.created_utc ?? now;
      const ageHours = (now - createdUtc) / 3600;
      if (ageHours > 30) continue;

      const ups = d.ups ?? 0;
      const comments = d.num_comments ?? 0;
      const base = ups + comments * 0.5;
      const decay = Math.exp(-ageHours / 20);
      const score = base * decay;
      if (score < 5) continue;

      candidates.push({
        tag: d.title.trim(),
        raw_score: score,
        source: "reddit",
        raw_metadata: {
          ups,
          comments,
          age_hours: Number(ageHours.toFixed(2)),
          flair: d.link_flair_text ?? null,
          permalink: d.permalink ?? null,
        },
        ts,
      });
    }
    return candidates;
  } catch (err) {
    warn("reddit", "fetch failed", { error: (err as Error).message });
    return [];
  }
}
