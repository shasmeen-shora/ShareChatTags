import { describe, expect, it } from "vitest";
import {
  WEIGHTS,
  sigmoid,
  zScoreNormalize,
  deriveGroupSignals,
  computeZScoresPerSource,
  scoreGroups,
} from "@/lib/ranking";
import type { Candidate, CandidateGroup, GeminiOutput, SourceName } from "@/lib/types";

function cand(tag: string, source: SourceName, raw_score: number): Candidate {
  return { tag, source, raw_score, raw_metadata: {}, ts: new Date().toISOString() };
}

function group(name: string, members: Candidate[]): CandidateGroup {
  const sources = Array.from(new Set(members.map((m) => m.source))) as SourceName[];
  return {
    group_key: `g-${name}`,
    members,
    sources,
    provisional_name: name,
  };
}

describe("sigmoid", () => {
  it("returns 0.5 at 0", () => {
    expect(sigmoid(0)).toBeCloseTo(0.5);
  });
  it("approaches 1 for large positive", () => {
    expect(sigmoid(10)).toBeGreaterThan(0.99);
  });
  it("approaches 0 for large negative", () => {
    expect(sigmoid(-10)).toBeLessThan(0.01);
  });
});

describe("zScoreNormalize", () => {
  it("returns 0 array for constant input", () => {
    expect(zScoreNormalize([5, 5, 5, 5])).toEqual([0, 0, 0, 0]);
  });
  it("returns mean=0 for varied input", () => {
    const out = zScoreNormalize([1, 2, 3, 4, 5]);
    const mean = out.reduce((s, v) => s + v, 0) / out.length;
    expect(mean).toBeCloseTo(0, 5);
  });
  it("returns empty array for empty input", () => {
    expect(zScoreNormalize([])).toEqual([]);
  });
});

describe("deriveGroupSignals", () => {
  it("aggregates raw_scores by source per group", () => {
    const groups = [
      group("a", [cand("a1", "google_trends", 100), cand("a2", "news_rss", 200)]),
      group("b", [cand("b1", "news_rss", 50)]),
    ];
    const sig = deriveGroupSignals(groups);
    expect(sig.get(0)?.get("google_trends")).toBe(100);
    expect(sig.get(0)?.get("news_rss")).toBe(200);
    expect(sig.get(1)?.get("news_rss")).toBe(50);
    expect(sig.get(1)?.get("google_trends")).toBe(0);
  });
});

describe("computeZScoresPerSource", () => {
  it("imputes -0.5 for non-contributing groups", () => {
    const groups = [
      group("a", [cand("a", "google_trends", 100)]),
      group("b", [cand("b", "news_rss", 50)]),
    ];
    const sig = deriveGroupSignals(groups);
    const z = computeZScoresPerSource(groups, sig);
    expect(z.get(1)?.get("google_trends")).toBe(-0.5);
  });
});

describe("scoreGroups", () => {
  it("ranks high-signal multi-source trend above single-source low-signal", () => {
    const groups = [
      group("highMulti", [
        cand("X", "google_trends", 1000),
        cand("X variant", "news_rss", 800),
      ]),
      group("lowSingle", [cand("Y", "reddit", 10)]),
    ];
    const scored = scoreGroups(groups);
    expect(scored[0].group.provisional_name).toBe("highMulti");
    expect(scored[0].heat).toBeGreaterThan(scored[1].heat);
  });

  it("heat is always in [0,100]", () => {
    const groups = [
      group("a", [cand("a", "google_trends", 1)]),
      group("b", [cand("b", "google_trends", 1e9)]),
    ];
    const scored = scoreGroups(groups);
    for (const s of scored) {
      expect(s.heat).toBeGreaterThanOrEqual(0);
      expect(s.heat).toBeLessThanOrEqual(100);
    }
  });

  it("applies cultural_importance from Gemini output", () => {
    const g = group("a", [cand("a", "google_trends", 500)]);
    const gWithoutGemini = scoreGroups([g]);
    const geminiMap = new Map<string, GeminiOutput>([[
      g.group_key,
      {
        group_key: g.group_key,
        canonical_name: "a",
        description_hi: "x",
        category: "festival",
        cultural_importance: 1.0,
        safety_verdict: "allow",
      },
    ]]);
    const gWithGemini = scoreGroups([g], geminiMap);
    expect(gWithGemini[0].score).toBeGreaterThan(gWithoutGemini[0].score);
    expect(gWithGemini[0].score - gWithoutGemini[0].score).toBeCloseTo(WEIGHTS.cultural_importance, 5);
  });

  it("multi-source bonus increases score", () => {
    const single = group("a", [cand("a", "google_trends", 1000)]);
    const multi = group("b", [
      cand("b", "google_trends", 1000),
      cand("b alt", "reddit", 100),
    ]);
    const scored = scoreGroups([single, multi]);
    const singleScored = scored.find((s) => s.group.provisional_name === "a")!;
    const multiScored = scored.find((s) => s.group.provisional_name === "b")!;
    expect(multiScored.score).toBeGreaterThan(singleScored.score);
  });
});

describe("WEIGHTS", () => {
  it("source + multi-source weights sum to 1.0", () => {
    const sum = WEIGHTS.google_trends + WEIGHTS.youtube + WEIGHTS.news_rss + WEIGHTS.reddit + WEIGHTS.multi_source;
    expect(sum).toBeCloseTo(1, 2);
  });
});
