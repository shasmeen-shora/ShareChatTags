/**
 * Shared time-ago helper for freshness rendering.
 * Returns Hindi text describing how long ago an ISO timestamp was.
 */
export function timeAgoHi(isoOrDate: string | Date | undefined | null): string {
  if (!isoOrDate) return "अभी";
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return "अभी";
  const secs = Math.max(0, (Date.now() - d.getTime()) / 1000);
  if (secs < 60) return "अभी";
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins} मिनट पहले`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} घंटे पहले`;
  const days = Math.floor(hrs / 24);
  return `${days} दिन पहले`;
}

/** Compact Indian-style number: 1.2k, 12k, 1.4L (lakh). */
export function compactNumberHi(n: number): string {
  if (!Number.isFinite(n)) return "0";
  if (n < 1000) return String(Math.round(n));
  if (n < 100_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0).replace(/\.0$/, "")}K`;
  if (n < 10_000_000) return `${(n / 100_000).toFixed(1).replace(/\.0$/, "")}L`;
  return `${(n / 10_000_000).toFixed(1).replace(/\.0$/, "")}Cr`;
}
