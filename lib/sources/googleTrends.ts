import type { Candidate } from "@/lib/types";
import { isoNow, warn, withTimeout } from "@/lib/sources/_util";
import Parser from "rss-parser";

/**
 * Google Trends provides a public RSS feed at:
 *   https://trends.google.com/trending/rss?geo=IN
 * This is the canonical, public, no-auth endpoint replacing the deprecated
 * dailytrends JSON API. Each item carries:
 *   - title         the trending search query
 *   - ht:approx_traffic (e.g. "500K+") indicating search volume
 *   - ht:news_item entries with related news article context
 */

interface GtCustom {
  "ht:approx_traffic"?: string;
  "ht:picture"?: string;
  "ht:news_item"?: Array<{ "ht:news_item_title"?: string; "ht:news_item_url"?: string }>;
}

type GtItem = {
  title?: string;
  pubDate?: string;
  isoDate?: string;
  link?: string;
} & GtCustom;

const parser = new Parser<unknown, GtCustom>({
  timeout: 5000,
  headers: {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
    Accept: "application/rss+xml, application/xml, text/xml",
  },
  customFields: {
    item: [
      ["ht:approx_traffic", "ht:approx_traffic"],
      ["ht:picture", "ht:picture"],
      ["ht:news_item", "ht:news_item", { keepArray: true }],
    ],
  },
});

function parseTraffic(s: string | undefined | null): number {
  if (!s) return 0;
  const cleaned = String(s).replace(/[+,\s]/g, "").toUpperCase();
  const m = cleaned.match(/^([\d.]+)([KM])?$/);
  if (!m) return 0;
  const num = parseFloat(m[1]);
  if (Number.isNaN(num)) return 0;
  if (m[2] === "M") return num * 1_000_000;
  if (m[2] === "K") return num * 1_000;
  return num;
}

export async function fetchGoogleTrends(): Promise<Candidate[]> {
  const urls = [
    "https://trends.google.com/trending/rss?geo=IN",
    "https://trends.google.co.in/trending/rss?geo=IN",
  ];
  for (let attempt = 0; attempt < 2; attempt++) {
    for (const url of urls) {
      try {
        const feed = await withTimeout(parser.parseURL(url), 8000, "google_trends");
        const ts = isoNow();
        const candidates: Candidate[] = [];
        for (const raw of feed.items.slice(0, 25)) {
          const it = raw as GtItem;
          const tag = (it.title ?? "").trim();
          if (!tag) continue;
          const traffic = parseTraffic(it["ht:approx_traffic"]);
          const newsItems = it["ht:news_item"] ?? [];
          candidates.push({
            tag,
            raw_score: traffic > 0 ? traffic : 100,
            source: "google_trends",
            raw_metadata: {
              approx_traffic: it["ht:approx_traffic"] ?? null,
              news_item_count: newsItems.length,
              top_news_title: newsItems[0]?.["ht:news_item_title"] ?? null,
              pub_date: it.isoDate ?? it.pubDate ?? null,
            },
            ts,
          });
        }
        if (candidates.length > 0) return candidates;
      } catch (err) {
        warn("google_trends", `attempt ${attempt + 1} on ${url.slice(0, 50)}...`, {
          error: (err as Error).message,
        });
      }
    }
    if (attempt === 0) await new Promise((r) => setTimeout(r, 1200));
  }
  return [];
}
