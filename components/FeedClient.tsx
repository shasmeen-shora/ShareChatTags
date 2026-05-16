"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { AppBar } from "@/components/AppBar";
import { TrendCard } from "@/components/TrendCard";
import type { TrendItem } from "@/lib/types";

interface Props {
  trends: TrendItem[];
  cachedAt: string;
  degradedCount: number;
}

/**
 * Client-side feed wrapper. Owns the search-bar state and does live filtering
 * on the trend list (tag text, Hindi description, category — case-insensitive
 * substring match). Server fetches the full ranked list; user filters it down
 * client-side, no network round-trips.
 */
export function FeedClient({ trends, cachedAt, degradedCount }: Props) {
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query);

  const filtered = useMemo(() => {
    const q = deferred.trim().toLowerCase();
    if (!q) return trends;
    return trends.filter((t) =>
      t.tag_text.toLowerCase().includes(q) ||
      t.description_hi.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q) ||
      t.category_hi.includes(q),
    );
  }, [trends, deferred]);

  const isSearching = query.trim().length > 0;

  return (
    <>
      <AppBar
        cachedAt={cachedAt}
        degradedCount={degradedCount}
        query={query}
        onQueryChange={setQuery}
      />
      <main className="flex-1 overflow-y-auto overscroll-contain">
        <div className="px-3 pt-3 pb-6 flex flex-col gap-2">
          {filtered.length === 0 ? (
            <div className="px-4 py-12 text-center">
              <div className="text-3xl mb-2" aria-hidden>🔎</div>
              <p className="text-sm font-medium" lang="hi">
                &quot;{query}&quot; के लिए कोई ट्रेंड नहीं मिला
              </p>
              <p className="text-[12px] text-muted-foreground mt-1" lang="hi">
                कोई और शब्द आज़माएँ या सर्च ख़ाली करें।
              </p>
            </div>
          ) : (
            <>
              {filtered.map((t, i) => {
                const absoluteRank = trends.indexOf(t) + 1;
                // Hero only for rank #1 when not searching
                const variant = !isSearching && i === 0 ? "hero" : "compact";
                return (
                  <TrendCard
                    key={t.slug}
                    trend={t}
                    rank={absoluteRank}
                    variant={variant}
                  />
                );
              })}
              <p className="mt-2 text-[10.5px] text-muted-foreground/80 text-center" lang="hi">
                {isSearching
                  ? `${filtered.length} परिणाम मिले`
                  : `हर 10 मिनट में अपडेट · ${trends.length} ट्रेंड्स`}
              </p>
            </>
          )}
        </div>
      </main>
    </>
  );
}