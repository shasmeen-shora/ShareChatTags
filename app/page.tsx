import { Suspense } from "react";
import { BottomNav } from "@/components/BottomNav";
import { FeedClient } from "@/components/FeedClient";
import { Skeleton } from "@/components/ui/skeleton";
import { getCachedTrending } from "@/lib/getCachedTrending";

export const revalidate = 600;
export const dynamic = "force-dynamic";

async function TrendingList() {
  const data = await getCachedTrending();
  if (data.trends.length === 0) {
    return (
      <>
        <div className="shrink-0 bg-card border-b border-border safe-pt px-4 py-3 flex items-center justify-between">
          <span className="text-base font-semibold" lang="hi">ट्रेंडिंग</span>
        </div>
        <main className="flex-1 overflow-y-auto overscroll-contain">
          <div className="px-4 py-16 text-center" role="status">
            <div className="text-4xl mb-3" aria-hidden>📡</div>
            <p className="text-base font-medium" lang="hi">अभी कोई ट्रेंड नहीं मिला</p>
            <p className="text-sm text-muted-foreground mt-1" lang="hi">कुछ देर में पुनः प्रयास करें।</p>
          </div>
        </main>
      </>
    );
  }
  return (
    <FeedClient
      trends={data.trends}
      cachedAt={data.cached_at}
      degradedCount={data.degraded_sources.length}
    />
  );
}

function FeedSkeleton() {
  return (
    <>
      <div className="shrink-0 bg-card border-b border-border px-3 py-2 safe-pt flex items-center gap-2">
        <Skeleton className="h-8 flex-1 rounded-full" />
        <Skeleton className="h-6 w-14 rounded-full" />
      </div>
      <main className="flex-1 overflow-y-auto overscroll-contain">
        <div className="px-3 pt-3 pb-6 flex flex-col gap-2">
          {Array.from({ length: 9 }).map((_, i) => (
            <Skeleton key={i} className={i === 0 ? "h-36 rounded-2xl" : "h-16 rounded-2xl"} />
          ))}
        </div>
      </main>
    </>
  );
}

export default function Home() {
  return (
    <>
      <Suspense fallback={<FeedSkeleton />}>
        <TrendingList />
      </Suspense>
      <BottomNav />
    </>
  );
}
