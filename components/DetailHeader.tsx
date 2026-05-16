"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { TrendItem } from "@/lib/types";
import { HeatBadge } from "@/components/HeatBadge";
import { timeAgoHi } from "@/lib/format";
import { cn } from "@/lib/utils";

interface Props {
  trend: TrendItem;
}

export function DetailHeader({ trend }: Props) {
  const hasDev = /[\u0900-\u097f]/.test(trend.tag_text);
  return (
    <header className="shrink-0 bg-card border-b border-border safe-pt z-10">
      <div className="px-2 py-2 flex items-center gap-1">
        <Link
          href="/"
          aria-label="वापस"
          className="inline-flex items-center gap-1 px-2 py-1.5 text-sm text-foreground/85 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden />
          <span lang="hi">वापस</span>
        </Link>
      </div>
      <div className="px-4 pb-4">
        <div className="flex items-start gap-3">
          <h1
            className={cn(
              "flex-1 text-2xl font-bold leading-snug tracking-tight break-words",
              hasDev && "font-devanagari",
            )}
            lang={hasDev ? "hi" : "en"}
          >
            {trend.tag_text.startsWith("#") ? trend.tag_text : `#${trend.tag_text}`}
          </h1>
          <HeatBadge heat={trend.heat} variant="full" />
        </div>
        <p className="mt-2 text-[12px] text-muted-foreground flex items-center gap-1.5 flex-wrap" lang="hi">
          <span className="text-foreground/80">{trend.category_hi}</span>
          <span>·</span>
          <span>{trend.sources.length} स्रोत</span>
          <span>·</span>
          <span>{timeAgoHi(trend.last_refreshed_at)} अपडेट</span>
          {trend.rendered_with_fallback && (
            <>
              <span>·</span>
              <span className="text-muted-foreground">टेम्प्लेट मोड</span>
            </>
          )}
        </p>
      </div>
    </header>
  );
}
