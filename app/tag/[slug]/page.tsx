import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getCachedTrending } from "@/lib/getCachedTrending";
import { buildMockPosts, buildTemplateSummary } from "@/lib/mockPosts";
import { BottomNav } from "@/components/BottomNav";
import { DetailHeader } from "@/components/DetailHeader";
import { SummaryCard } from "@/components/SummaryCard";
import { SourceChips } from "@/components/SourceChips";
import { TrendRail } from "@/components/TrendRail";
import { MockPostsList } from "@/components/MockPostsList";
import { Skeleton } from "@/components/ui/skeleton";

export const revalidate = 600;
export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

async function DetailContent({ slug }: { slug: string }) {
  // Next.js 16 + Turbopack does not URL-decode dynamic params for non-Latin
  // slugs. Decode defensively (no-op for already-decoded input).
  let decoded = slug;
  try {
    decoded = decodeURIComponent(slug);
  } catch {
    /* malformed; leave as-is */
  }
  const data = await getCachedTrending();
  const trend = data.trends.find((t) => t.slug === decoded);
  if (!trend) {
    notFound();
  }
  const summary_hi = buildTemplateSummary(trend);
  const posts = buildMockPosts(trend, 10);

  return (
    <>
      <DetailHeader trend={trend} />
      <main className="flex-1 overflow-y-auto overscroll-contain">
        <div className="px-4 pt-3 pb-6 flex flex-col gap-4">
          <SummaryCard summaryHi={summary_hi} withFallback={trend.rendered_with_fallback} />
          <SourceChips breakdown={trend.source_breakdown} />
          <TrendRail trends={data.trends} currentSlug={decoded} />
          <section aria-labelledby="posts-heading">
            <div className="flex items-baseline justify-between mb-2">
              <h3
                id="posts-heading"
                className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                lang="hi"
              >
                संबंधित पोस्ट्स
              </h3>
              <span className="text-[10px] text-saffron/85" lang="hi">डेमो डेटा</span>
            </div>
            <MockPostsList posts={posts} initialShown={5} batchSize={5} />
          </section>
        </div>
      </main>
    </>
  );
}

function DetailSkeleton() {
  return (
    <>
      <div className="shrink-0 bg-card border-b border-border safe-pt">
        <div className="px-2 py-2"><Skeleton className="h-8 w-20 rounded-lg" /></div>
        <div className="px-4 pb-4">
          <div className="flex items-start gap-3">
            <Skeleton className="h-8 flex-1 rounded-md" />
            <Skeleton className="h-6 w-12 rounded-full" />
          </div>
          <Skeleton className="mt-2 h-3 w-40" />
        </div>
      </div>
      <main className="flex-1 overflow-y-auto overscroll-contain">
        <div className="px-4 pt-3 pb-6 flex flex-col gap-4">
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-12 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-32 rounded-2xl" />
        </div>
      </main>
    </>
  );
}

export default async function TagDetailPage({ params }: PageProps) {
  const { slug } = await params;
  return (
    <>
      <Suspense fallback={<DetailSkeleton />}>
        <DetailContent slug={slug} />
      </Suspense>
      <BottomNav />
    </>
  );
}
