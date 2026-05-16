import type { Candidate } from "@/lib/types";
import { isoNow, warn, withTimeout } from "@/lib/sources/_util";
import Parser from "rss-parser";

const FEEDS: Array<{ name: string; url: string; lang: "hi" | "en" }> = [
  { name: "Times of India", url: "https://timesofindia.indiatimes.com/rssfeedstopstories.cms", lang: "en" },
  { name: "Hindustan Times", url: "https://www.hindustantimes.com/feeds/rss/india-news/rssfeed.xml", lang: "en" },
  { name: "NDTV", url: "https://feeds.feedburner.com/ndtvnews-top-stories", lang: "en" },
  { name: "BBC Hindi", url: "https://feeds.bbci.co.uk/hindi/rss.xml", lang: "hi" },
  { name: "Aaj Tak", url: "https://www.aajtak.in/rssfeeds/?id=home", lang: "hi" },
];

const parser = new Parser({
  timeout: 5000,
  headers: { "User-Agent": "sharechat-trending-poc/0.1" },
});

interface Headline {
  title: string;
  feedName: string;
  lang: "hi" | "en";
  pubDate: Date;
  link: string;
}

async function fetchOneFeed(feed: typeof FEEDS[number]): Promise<Headline[]> {
  try {
    const parsed = await withTimeout(parser.parseURL(feed.url), 6000, `news:${feed.name}`);
    const now = Date.now();
    const out: Headline[] = [];
    for (const item of parsed.items.slice(0, 25)) {
      const title = (item.title ?? "").trim();
      if (!title) continue;
      const pub = item.isoDate ? new Date(item.isoDate) : item.pubDate ? new Date(item.pubDate) : new Date();
      const ageHours = Math.max(0, (now - pub.getTime()) / 36e5);
      if (ageHours > 36) continue;
      out.push({
        title,
        feedName: feed.name,
        lang: feed.lang,
        pubDate: pub,
        link: item.link ?? "",
      });
    }
    return out;
  } catch (err) {
    warn("news_rss", `feed ${feed.name} failed`, { error: (err as Error).message });
    return [];
  }
}

function recencyWeight(pubDate: Date): number {
  const ageH = Math.max(0, (Date.now() - pubDate.getTime()) / 36e5);
  return Math.exp(-ageH / 18);
}

export async function fetchNewsRss(): Promise<Candidate[]> {
  const results = await Promise.allSettled(FEEDS.map(fetchOneFeed));
  const allHeadlines: Headline[] = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));

  const ts = isoNow();
  const candidates: Candidate[] = allHeadlines.map((h) => ({
    tag: h.title,
    raw_score: recencyWeight(h.pubDate) * 1000,
    source: "news_rss",
    raw_metadata: {
      feed: h.feedName,
      lang: h.lang,
      link: h.link,
      pub_date: h.pubDate.toISOString(),
    },
    ts,
  }));

  return candidates;
}
