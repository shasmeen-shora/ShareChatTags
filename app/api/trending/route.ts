import { NextRequest, NextResponse } from "next/server";
import { getCachedTrending, getFreshTrending, TRENDING_TTL_SECONDS } from "@/lib/getCachedTrending";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const force = url.searchParams.get("refresh") === "1";

  try {
    const result = force ? await getFreshTrending() : await getCachedTrending();
    return NextResponse.json(result, {
      status: 200,
      headers: {
        "Cache-Control": `public, max-age=0, s-maxage=${TRENDING_TTL_SECONDS}, stale-while-revalidate=60`,
      },
    });
  } catch (err) {
    console.error("[/api/trending] failed:", err);
    return NextResponse.json(
      {
        trends: [],
        degraded_sources: [],
        cached_at: new Date().toISOString(),
        ttl_seconds: TRENDING_TTL_SECONDS,
        any_fallback: true,
        error: "ट्रेंड्स लोड करने में अस्थायी समस्या आई है। कुछ देर में पुनः प्रयास करें।",
      },
      { status: 503 },
    );
  }
}
