interface Props {
  summaryHi: string;
  withFallback?: boolean;
}

export function SummaryCard({ summaryHi, withFallback }: Props) {
  return (
    <section
      className="rounded-2xl bg-card border border-border p-4 shadow-sm"
      aria-labelledby="summary-heading"
    >
      <div className="flex items-center gap-2 mb-2">
        <span className="text-base" aria-hidden>💡</span>
        <h2 id="summary-heading" className="text-[13px] font-semibold text-foreground/90" lang="hi">
          क्या हो रहा है?
        </h2>
        {withFallback && (
          <span className="ml-auto text-[10px] text-muted-foreground" lang="hi" title="No Gemini key set">
            टेम्प्लेट सारांश
          </span>
        )}
      </div>
      <p className="text-sm leading-relaxed text-foreground/95 font-devanagari" lang="hi">
        {summaryHi}
      </p>
    </section>
  );
}
