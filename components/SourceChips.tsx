import type { SourceContribution } from "@/lib/types";
import { SOURCE_HI } from "@/lib/types";

interface Props {
  breakdown: SourceContribution[];
}

/**
 * Show per-source contribution chips. Each chip shows the source name (Hindi)
 * and its weighted contribution to the final score. Positive contributions are
 * highlighted; negative (the imputation case for missing sources) are dimmed.
 */
export function SourceChips({ breakdown }: Props) {
  if (breakdown.length === 0) return null;
  return (
    <section aria-labelledby="sources-heading">
      <h3
        id="sources-heading"
        className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2"
        lang="hi"
      >
        सोर्स ब्रेकडाउन
      </h3>
      <div className="flex flex-wrap gap-1.5">
        {breakdown.map((s) => {
          const positive = s.weighted > 0;
          return (
            <span
              key={s.source}
              className={
                positive
                  ? "inline-flex items-center gap-1.5 text-[11px] px-2 py-1 rounded-full bg-secondary text-secondary-foreground"
                  : "inline-flex items-center gap-1.5 text-[11px] px-2 py-1 rounded-full bg-muted text-muted-foreground"
              }
              title={`z=${s.z_score.toFixed(2)}, weighted=${s.weighted.toFixed(3)}`}
            >
              <span lang="hi" className="font-medium">{SOURCE_HI[s.source] ?? s.source}</span>
              <span className="tabular-nums opacity-80">
                {positive ? "+" : ""}
                {s.weighted.toFixed(2)}
              </span>
            </span>
          );
        })}
      </div>
    </section>
  );
}
