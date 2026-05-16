import { describe, expect, it } from "vitest";
import { jaroWinkler, wordContainment, similarity, dedupCandidates } from "@/lib/dedup";
import type { Candidate } from "@/lib/types";

function c(tag: string, source: Candidate["source"], raw_score: number): Candidate {
  return { tag, source, raw_score, raw_metadata: {}, ts: new Date().toISOString() };
}

describe("jaroWinkler", () => {
  it("returns 1.0 for identical strings", () => {
    expect(jaroWinkler("cricket", "cricket")).toBe(1);
  });

  it("returns 0 for empty vs non-empty", () => {
    expect(jaroWinkler("", "foo")).toBe(0);
  });

  it("returns 1.0 for two empty strings", () => {
    expect(jaroWinkler("", "")).toBe(1);
  });

  it("scores common-prefix typo high", () => {
    expect(jaroWinkler("cricet", "cricket")).toBeGreaterThan(0.9);
  });

  it("scores unrelated strings low", () => {
    expect(jaroWinkler("cricket", "weather")).toBeLessThan(0.6);
  });
});

describe("wordContainment", () => {
  it("returns 1.0 when one set ⊂ other", () => {
    expect(wordContainment(["virat", "kohli"], ["virat", "kohli", "scores", "century"])).toBe(1);
  });

  it("returns fractional for partial overlap", () => {
    const r = wordContainment(["a", "b", "c"], ["a", "b", "d"]);
    expect(r).toBeCloseTo(2 / 3);
  });

  it("returns 0 for empty sets", () => {
    expect(wordContainment([], ["a"])).toBe(0);
  });
});

describe("similarity", () => {
  it("merges short tag inside long headline", () => {
    expect(
      similarity("Virat Kohli", "Virat Kohli reveals why RCB winning IPL title would have"),
    ).toBeGreaterThanOrEqual(0.66);
  });

  it("does NOT merge unrelated short tags", () => {
    expect(similarity("Diwali 2026", "Mumbai rains")).toBeLessThan(0.5);
  });

  it("merges typo variants", () => {
    expect(similarity("Bollywood", "Bolywood")).toBeGreaterThan(0.7);
  });

  it("merges Hinglish typo variants", () => {
    expect(similarity("IndiaVsAustralia", "India vs Australia")).toBeGreaterThan(0.6);
  });
});

describe("dedupCandidates", () => {
  it("merges multi-source duplicates into one group", () => {
    const cands: Candidate[] = [
      c("Virat Kohli", "google_trends", 1000),
      c("Virat Kohli reveals batting plan", "news_rss", 500),
      c("virat kohli century vs Aus", "reddit", 200),
    ];
    const groups = dedupCandidates(cands);
    expect(groups.length).toBe(1);
    expect(groups[0].sources.sort()).toEqual(["google_trends", "news_rss", "reddit"]);
  });

  it("keeps unrelated trends in separate groups", () => {
    const cands: Candidate[] = [
      c("Diwali 2026", "google_trends", 1000),
      c("Mumbai rains", "news_rss", 800),
      c("RBI repo rate cut", "reddit", 500),
    ];
    const groups = dedupCandidates(cands);
    expect(groups.length).toBe(3);
  });

  it("orders groups by raw_score (highest first)", () => {
    const cands: Candidate[] = [
      c("Diwali festival", "reddit", 50),
      c("Cricket match update", "google_trends", 5000),
      c("Bollywood premiere", "news_rss", 500),
    ];
    const groups = dedupCandidates(cands);
    // The highest-scoring candidate seeds the first group. Its provisional_name
    // is now entity-translated to Hindi ("क्रिकेट") instead of the raw English.
    expect(groups[0].members[0].source).toBe("google_trends");
    expect(groups[0].members[0].raw_score).toBe(5000);
    expect(groups[0].provisional_name).toBe("क्रिकेट");
  });

  it("handles mixed Latin + Devanagari without false merges", () => {
    const cands: Candidate[] = [
      c("IndiaVsAustralia", "google_trends", 1000),
      c("दिवाली2026", "news_rss", 800),
    ];
    const groups = dedupCandidates(cands);
    expect(groups.length).toBe(2);
  });
});
