"use client";

import { Search, X } from "lucide-react";
import { FreshnessPill } from "@/components/FreshnessPill";

interface Props {
  cachedAt?: string;
  /** True when at least one of the 4 sources failed on this fetch. */
  degradedCount?: number;
  /** Search input state — pass these to make the search bar functional. */
  query?: string;
  onQueryChange?: (q: string) => void;
}

export function AppBar({ cachedAt, degradedCount = 0, query, onQueryChange }: Props) {
  const interactive = typeof onQueryChange === "function";
  const value = query ?? "";

  return (
    <header className="shrink-0 safe-pt bg-card border-b border-border z-10">
      <div className="px-3 py-2 flex items-center gap-2">
        <div className="flex-1 relative min-w-0">
          <Search
            className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none"
            aria-hidden
          />
          <input
            type="search"
            value={value}
            onChange={(e) => onQueryChange?.(e.target.value)}
            placeholder="ट्रेंड खोजें…"
            disabled={!interactive}
            className="w-full pl-7.5 pr-7 py-1.5 text-[13px] bg-secondary text-foreground rounded-full border-0 focus:outline-none focus:ring-2 focus:ring-primary/40 placeholder:text-muted-foreground disabled:opacity-60"
            style={{ paddingLeft: "1.875rem" }}
            lang="hi"
            aria-label="ट्रेंड खोजें"
            enterKeyHint="search"
          />
          {interactive && value.length > 0 && (
            <button
              type="button"
              onClick={() => onQueryChange?.("")}
              className="absolute right-1 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground"
              aria-label="साफ़ करें"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <FreshnessPill cachedAt={cachedAt} compact />
      </div>
      {degradedCount > 0 && (
        <div className="px-3 pb-1.5 -mt-0.5">
          <p className="text-[10.5px] text-destructive/90" lang="hi">
            ⚠️ {degradedCount} स्रोत अभी अनुपलब्ध — बाक़ी से लाइव डेटा
          </p>
        </div>
      )}
    </header>
  );
}
