"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RotateCw } from "lucide-react";
import { timeAgoHi } from "@/lib/format";

interface Props {
  cachedAt?: string;
  className?: string;
  /** Compact mode: smaller pill with abbreviated time and icon-only refresh. */
  compact?: boolean;
}

function timeAgoHiCompact(iso: string | Date | undefined | null): string {
  if (!iso) return "अभी";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return "अभी";
  const secs = Math.max(0, (Date.now() - d.getTime()) / 1000);
  if (secs < 60) return "अभी";
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}मि`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}घं`;
  const days = Math.floor(hrs / 60 / 24);
  return `${days}दि`;
}

export function FreshnessPill({ cachedAt, className = "", compact = false }: Props) {
  const [, forceTick] = useState(0);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  useEffect(() => {
    const id = window.setInterval(() => forceTick((t) => t + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const label = compact ? timeAgoHiCompact(cachedAt) : timeAgoHi(cachedAt);

  function refresh() {
    startTransition(async () => {
      try {
        await fetch("/api/trending?refresh=1", { cache: "no-store" });
      } catch {
        /* swallow */
      }
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      onClick={refresh}
      disabled={isPending}
      aria-label="ट्रेंड्स को अभी रीफ्रेश करें"
      className={
        (compact
          ? "inline-flex items-center gap-1 rounded-full bg-coral/15 px-2.5 py-1 text-[11px] font-medium text-coral active:scale-95 transition-transform disabled:opacity-70 "
          : "inline-flex items-center gap-1.5 rounded-full bg-coral/15 px-3 py-1 text-xs font-medium text-coral active:scale-95 transition-transform disabled:opacity-70 ") +
        className
      }
    >
      <span className="relative flex h-1.5 w-1.5">
        {!isPending && (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-coral opacity-60" />
        )}
        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-coral" />
      </span>
      <span lang="hi" className="tabular-nums">{isPending ? "…" : label}</span>
      <RotateCw className={(compact ? "h-2.5 w-2.5 " : "h-3 w-3 ") + (isPending ? "animate-spin" : "")} aria-hidden />
    </button>
  );
}
