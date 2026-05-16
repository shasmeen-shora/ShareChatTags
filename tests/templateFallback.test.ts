import { describe, expect, it } from "vitest";
import { templateFallback } from "@/lib/templateFallback";
import type { CandidateGroup, Candidate, CategorySlug } from "@/lib/types";

function c(tag: string): Candidate {
  return {
    tag,
    source: "news_rss",
    raw_score: 100,
    raw_metadata: {},
    ts: new Date().toISOString(),
  };
}

function group(name: string, extras: string[] = []): CandidateGroup {
  return {
    group_key: `g-${name}`,
    provisional_name: name,
    members: [c(name), ...extras.map(c)],
    sources: ["news_rss"],
  };
}

describe("templateFallback", () => {
  it("routes cricket-related text to 'cricket' category", () => {
    expect(templateFallback(group("Virat Kohli century")).category).toBe("cricket");
    expect(templateFallback(group("IPL final highlights")).category).toBe("cricket");
  });

  it("routes festival-related text to 'festival' category", () => {
    expect(templateFallback(group("दिवाली 2026 shopping")).category).toBe("festival");
    expect(templateFallback(group("Eid Mubarak")).category).toBe("festival");
  });

  it("routes weather-related text to 'weather' category", () => {
    expect(templateFallback(group("Mumbai rains cause flooding")).category).toBe("weather");
    expect(templateFallback(group("UP storm 111 dead")).category).toBe("weather");
  });

  it("routes politics-related text to 'politics' category", () => {
    expect(templateFallback(group("PM Modi speech")).category).toBe("politics");
    expect(templateFallback(group("Rahul Gandhi address")).category).toBe("politics");
  });

  it("routes entertainment-related text to 'entertainment' category", () => {
    expect(templateFallback(group("Stranger Things 5 trailer")).category).toBe("entertainment");
    expect(templateFallback(group("Shahrukh Khan new film")).category).toBe("entertainment");
  });

  it("does NOT false-positive 'test' inside 'protest'", () => {
    expect(templateFallback(group("Farmer protest in Delhi")).category).not.toBe("cricket");
  });

  it("falls back to 'viral' for unmatched text", () => {
    expect(templateFallback(group("Quantum kerfuffle widget")).category).toBe("viral");
  });

  it("produces non-empty Hindi description", () => {
    const result = templateFallback(group("IPL final"));
    expect(result.description_hi.length).toBeGreaterThan(20);
    expect(/[\u0900-\u097f]/.test(result.description_hi)).toBe(true);
  });

  it("produces valid CategorySlug for varied inputs", () => {
    const valid: CategorySlug[] = [
      "cricket", "sports", "news", "entertainment", "festival", "devotional",
      "finance", "weather", "politics", "regional", "technology", "viral",
    ];
    for (const input of ["cricket", "diwali", "rains", "modi", "rcb", "bollywood", "rbi", "tech", "mumbai", "supreme court"]) {
      const result = templateFallback(group(input));
      expect(valid).toContain(result.category);
    }
  });

  it("safety_verdict defaults to 'allow'", () => {
    expect(templateFallback(group("Regular trend")).safety_verdict).toBe("allow");
  });

  it("cultural_importance is 0 (no LLM signal)", () => {
    expect(templateFallback(group("Whatever")).cultural_importance).toBe(0);
  });
});
