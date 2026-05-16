"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import type { TrendItem } from "@/lib/types";
import { HeatBadge } from "@/components/HeatBadge";
import { cn } from "@/lib/utils";

interface Props {
  trends: TrendItem[];
  currentSlug: string;
}

/**
 * Horizontal trend rail on the tag-detail page. Each chip represents one
 * trend; tapping it replaces the URL (router.replace) to the new slug so the
 * page content swaps without polluting browser history. Auto-scrolls so the
 * currently active chip is centered on mount.
 */
export function TrendRail({ trends, currentSlug }: Props) {
  const router = useRouter();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const activeChipRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const chip = activeChipRef.current;
    const scroller = scrollerRef.current;
    if (!chip || !scroller) return;
    // Center the active chip
    const sLeft = chip.offsetLeft - (scroller.clientWidth - chip.clientWidth) / 2;
    scroller.scrollTo({ left: Math.max(0, sLeft), behavior: "auto" });
  }, [currentSlug]);

  return (
    <section aria-labelledby="rail-heading" className="-mx-4">
      <div className="px-4 mb-2 flex items-baseline justify-between">
        <h3
          id="rail-heading"
          className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
          lang="hi"
        >
          अन्य ट्रेंड्स
        </h3>
        <span className="text-[10.5px] text-muted-foreground/70" lang="hi">
          टैप करके बदलें →
        </span>
      </div>
      <div
        ref={scrollerRef}
        className="flex gap-2 overflow-x-auto no-scrollbar scroll-snap-x px-4 pb-1"
        role="listbox"
        aria-label="अन्य ट्रेंड्स"
      >
        {trends.map((t) => {
          const isActive = t.slug === currentSlug;
          const isDev = /[\u0900-\u097f]/.test(t.tag_text);
          return (
            <button
              key={t.slug}
              ref={isActive ? activeChipRef : undefined}
              type="button"
              onClick={() => {
                if (isActive) return;
                router.replace(`/tag/${t.slug}`);
              }}
              role="option"
              aria-selected={isActive}
              className={cn(
                "shrink-0 scroll-snap-center w-32 rounded-2xl border bg-card px-3 py-2.5 text-left transition-transform",
                "focus:outline-none focus-visible:ring-2 focus-visible:ring-coral",
                isActive
                  ? "border-coral ring-2 ring-coral/40 scale-[1.04]"
                  : "border-border/60 hover:border-border",
              )}
            >
              <div className="flex items-center justify-between mb-1.5">
                <HeatBadge heat={t.heat} variant="compact" />
                <span className="text-[9px] uppercase tracking-wider text-muted-foreground" lang="hi">
                  {t.category_hi}
                </span>
              </div>
              <p
                className={cn(
                  "text-[11.5px] font-medium leading-tight line-clamp-2",
                  isDev && "font-devanagari",
                )}
                lang={isDev ? "hi" : "en"}
              >
                {t.tag_text.startsWith("#") ? t.tag_text : `#${t.tag_text}`}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
