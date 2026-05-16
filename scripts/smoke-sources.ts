/**
 * One-off smoke test for source connectors AND the full orchestrator.
 * Usage: npx tsx scripts/smoke-sources.ts
 */
import { fetchGoogleTrends } from "@/lib/sources/googleTrends";
import { fetchYouTubeTrending } from "@/lib/sources/youtube";
import { fetchNewsRss } from "@/lib/sources/newsRss";
import { fetchRedditIndia } from "@/lib/sources/reddit";
import { getTrendingTopN } from "@/lib/orchestrator";

async function run() {
  const sources = [
    { name: "Google Trends", fn: fetchGoogleTrends },
    { name: "YouTube", fn: fetchYouTubeTrending },
    { name: "News RSS", fn: fetchNewsRss },
    { name: "Reddit r/india", fn: fetchRedditIndia },
  ];
  for (const s of sources) {
    const start = Date.now();
    try {
      const cs = await s.fn();
      const elapsed = Date.now() - start;
      console.log(`\n=== ${s.name} (${elapsed}ms, ${cs.length} candidates) ===`);
      for (const c of cs.slice(0, 3)) {
        console.log(`  - [${c.raw_score.toFixed(0)}] ${c.tag.slice(0, 80)}`);
      }
      if (cs.length === 0) console.log("  (empty - source may be degraded)");
    } catch (e) {
      console.log(`\n=== ${s.name} FAILED ===`);
      console.log(`  ${(e as Error).message}`);
    }
  }

  console.log("\n\n========== ORCHESTRATOR END-TO-END ==========");
  const start = Date.now();
  const result = await getTrendingTopN();
  const elapsed = Date.now() - start;
  console.log(`elapsed: ${elapsed}ms`);
  console.log(`degraded_sources: ${JSON.stringify(result.degraded_sources)}`);
  console.log(`any_fallback: ${result.any_fallback}`);
  console.log(`trend count: ${result.trends.length}`);
  for (const t of result.trends) {
    console.log(`  #${result.trends.indexOf(t) + 1}  heat=${t.heat}  [${t.category}/${t.category_hi}]  ${t.tag_text}`);
    console.log(`      ${t.description_hi}`);
    console.log(`      sources: ${t.sources.join(", ")}  slug: ${t.slug}`);
  }
}

run()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
