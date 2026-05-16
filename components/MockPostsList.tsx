"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, Sparkles } from "lucide-react";
import type { MockPost } from "@/lib/types";
import { MockPostCard } from "@/components/MockPostCard";

interface Props {
  posts: MockPost[];
  /** Initial visible count (default 5). */
  initialShown?: number;
  /** How many to reveal per "see more" click (default 5). */
  batchSize?: number;
}

/**
 * Progressively-disclosed mock posts list.
 *
 * - Renders {initialShown} posts up-front.
 * - As the user scrolls and the last visible post comes near the viewport, the
 *   next {batchSize} are auto-revealed (IntersectionObserver lazy load).
 * - Once all posts are shown, a friendly "अंत" footer message replaces the
 *   button. If lazy auto-load is disabled (small list or no observer), a
 *   manual "और देखें" button serves the same purpose.
 */
export function MockPostsList({ posts, initialShown = 5, batchSize = 5 }: Props) {
  const [shown, setShown] = useState(Math.min(initialShown, posts.length));
  const sentinelRef = useRef<HTMLDivElement>(null);

  const remaining = posts.length - shown;
  const visible = posts.slice(0, shown);

  // Auto-load on scroll when the sentinel becomes visible.
  useEffect(() => {
    if (remaining <= 0) return;
    if (typeof IntersectionObserver === "undefined") return;
    const el = sentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            setShown((s) => Math.min(s + batchSize, posts.length));
          }
        }
      },
      { rootMargin: "120px 0px" },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [remaining, batchSize, posts.length]);

  function loadMore() {
    setShown((s) => Math.min(s + batchSize, posts.length));
  }

  return (
    <div className="flex flex-col gap-3">
      <AnimatePresence initial={false}>
        {visible.map((p, idx) => (
          <motion.div
            key={p.username}
            initial={idx >= initialShown ? { opacity: 0, y: 8 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
          >
            <MockPostCard post={p} />
          </motion.div>
        ))}
      </AnimatePresence>

      {/* Sentinel just above the load-more button — IntersectionObserver
          target. When user scrolls near here we auto-reveal the next batch. */}
      <div ref={sentinelRef} aria-hidden style={{ height: 1 }} />

      {remaining > 0 ? (
        <button
          type="button"
          onClick={loadMore}
          className="self-stretch flex items-center justify-center gap-2 rounded-xl border border-border bg-card hover:bg-secondary py-3 text-sm font-medium text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          lang="hi"
        >
          <ChevronDown className="h-4 w-4" aria-hidden />
          और {remaining} पोस्ट देखें
        </button>
      ) : posts.length > initialShown ? (
        <div
          className="self-stretch flex items-center justify-center gap-2 py-2 text-[11px] text-muted-foreground"
          lang="hi"
        >
          <Sparkles className="h-3 w-3" aria-hidden />
          अंत — और पोस्ट जल्द आ रहे हैं
        </div>
      ) : null}
    </div>
  );
}