import { cn } from "@/lib/utils";

interface Props {
  heat: number;
  variant?: "full" | "compact";
  className?: string;
}

/**
 * Heat badge: 🔥 + 0-100. Color graded by heat:
 *  90+: coral (very hot)
 *  70+: saffron (hot)
 *  50+: dim saffron (warming)
 *  else: cool blue (low signal)
 */
export function HeatBadge({ heat, variant = "full", className }: Props) {
  const colorClass =
    heat >= 90 ? "text-heat-high bg-heat-high/15" :
    heat >= 70 ? "text-heat-med bg-heat-med/15" :
    heat >= 50 ? "text-heat-med/85 bg-heat-med/10" :
                 "text-heat-low bg-heat-low/15";
  const sizeClass =
    variant === "compact"
      ? "text-[10px] px-1.5 py-0.5 gap-0.5"
      : "text-xs px-2 py-1 gap-1";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full font-semibold tabular-nums",
        colorClass,
        sizeClass,
        className,
      )}
      aria-label={`heat ${heat}`}
    >
      <span aria-hidden>🔥</span>
      <span>{heat}</span>
    </span>
  );
}
