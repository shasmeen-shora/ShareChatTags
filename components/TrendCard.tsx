"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import type { TrendItem } from "@/lib/types";
import { HeatBadge } from "@/components/HeatBadge";
import { cn } from "@/lib/utils";

interface Props {
  trend: TrendItem;
  rank: number;
  variant?: "hero" | "compact";
}

export function TrendCard({ trend, rank, variant = "compact" }: Props) {
  const isHero = variant === "hero";
  const hasDevanagari = /[\u0900-\u097f]/.test(trend.tag_text);
  const displayTag = trend.tag_text.startsWith("#") ? trend.tag_text : `#${trend.tag_text}`;

  return (
    <Link
      href={`/tag/${encodeURIComponent(trend.slug)}`}
      className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl"
      prefetch
    >
      <motion.article
        whileTap={{ scale: 0.985 }}
        transition={{ type: "spring", stiffness: 380, damping: 28 }}
        className={cn(
          "relative overflow-hidden rounded-2xl border border-border bg-card",
          isHero ? "px-4 py-4 shadow-md" : "px-3.5 py-2.5 shadow-sm",
        )}
      >
        {isHero ? (
          <>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[11px] text-muted-foreground tabular-nums">#{rank}</span>
              <span className="text-[10px] uppercase tracking-wider text-primary font-semibold" lang="hi">
                शीर्ष ट्रेंड
              </span>
              <span className="ml-auto">
                <HeatBadge heat={trend.heat} />
              </span>
            </div>
            <h2
              className={cn(
                "text-2xl font-bold leading-tight tracking-tight break-words",
                hasDevanagari && "font-devanagari",
              )}
              lang={hasDevanagari ? "hi" : "en"}
            >
              {displayTag}
            </h2>
            <p
              className="mt-1.5 text-[13px] text-muted-foreground line-clamp-2 leading-snug"
              lang="hi"
            >
              {trend.description_hi}
            </p>
            <div className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="font-medium text-foreground/75" lang="hi">{trend.category_hi}</span>
              <span>·</span>
              <span lang="hi">{trend.sources.length} स्रोत</span>
              {trend.rendered_with_fallback && (
                <>
                  <span>·</span>
                  <span className="text-muted-foreground/70" lang="hi">टेम्प्लेट</span>
                </>
              )}
              <span className="ml-auto text-primary font-semibold" lang="hi">पढ़ें →</span>
            </div>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-primary" aria-hidden />
          </>
        ) : (
          <>
            {/* Compact: rank + tag (prominent) + heat in one row */}
            <div className="flex items-baseline gap-2 mb-1 min-w-0">
              <span className="text-[10.5px] text-muted-foreground tabular-nums shrink-0">#{rank}</span>
              <h2
                className={cn(
                  "text-base font-bold leading-tight tracking-tight flex-1 truncate",
                  hasDevanagari && "font-devanagari",
                )}
                lang={hasDevanagari ? "hi" : "en"}
              >
                {displayTag}
              </h2>
              <span className="shrink-0">
                <HeatBadge heat={trend.heat} variant="compact" />
              </span>
            </div>
            {/* Description + meta combined */}
            <div className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
              <span className="line-clamp-1 flex-1 min-w-0" lang="hi">
                {trend.description_hi}
              </span>
              <span className="shrink-0" aria-hidden>·</span>
              <span className="shrink-0 font-medium text-foreground/70 whitespace-nowrap" lang="hi">
                {trend.category_hi}
              </span>
            </div>
          </>
        )}
      </motion.article>
    </Link>
  );
}
