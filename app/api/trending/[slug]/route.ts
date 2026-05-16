import { NextRequest, NextResponse } from "next/server";
import { getCachedTrending, TRENDING_TTL_SECONDS } from "@/lib/getCachedTrending";
import { buildMockPosts, buildTemplateSummary } from "@/lib/mockPosts";
import type { TrendDetail } from "@/lib/types";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ slug: string }>;
}

export async function GET(_req: NextRequest, { params }: RouteParams) {
  const { slug: rawSlug } = await params;
  // Defensive URL decode — Next.js 16 + Turbopack passes encoded params for non-Latin slugs.
  let slug = rawSlug;
  try {
    slug = decodeURIComponent(rawSlug);
  } catch {
    /* malformed; fall through with raw value */
  }
  try {
    const all = await getCachedTrending();
    const trend = all.trends.find((t) => t.slug === slug);
    if (!trend) {
      return NextResponse.json(
        {
          error: "trend_not_found",
          message: "यह ट्रेंड अब उपलब्ध नहीं है। होम पर जाएँ।",
          slug,
        },
        { status: 404 },
      );
    }
    const summary_hi = buildTemplateSummary(trend);
    const posts = buildMockPosts(trend, 10);
    const detail: TrendDetail = {
      ...trend,
      summary_hi,
      summary_with_fallback: trend.rendered_with_fallback,
      posts,
    };
    return NextResponse.json(
      { trend: detail, cached_at: all.cached_at, ttl_seconds: TRENDING_TTL_SECONDS },
      {
        status: 200,
        headers: {
          "Cache-Control": `public, max-age=0, s-maxage=${TRENDING_TTL_SECONDS}, stale-while-revalidate=60`,
        },
      },
    );
  } catch (err) {
    console.error(`[/api/trending/${slug}] failed:`, err);
    return NextResponse.json(
      {
        error: "internal_error",
        message: "विवरण लोड नहीं हो पाया — कुछ देर में पुनः प्रयास करें।",
      },
      { status: 503 },
    );
  }
}
