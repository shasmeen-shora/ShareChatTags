import { describe, expect, it } from "vitest";
import { findHindiEntities, pickCanonicalChoice } from "@/lib/canonicalName";

describe("findHindiEntities", () => {
  it("translates a single politician name", () => {
    expect(findHindiEntities("PM Modi attends G20")).toEqual(["पीएम मोदी"]);
  });

  it("greedy-matches the longer entity (Narendra Modi over Modi)", () => {
    expect(findHindiEntities("Narendra Modi visits Delhi")).toEqual([
      "नरेंद्र मोदी",
      "दिल्ली",
    ]);
  });

  it("finds multiple distinct entities in order", () => {
    expect(findHindiEntities("Putin to visit China after Trump trip")).toEqual([
      "पुतिन",
      "चीन",
      "ट्रंप",
    ]);
  });

  it("returns empty array when no entity is in the map", () => {
    expect(findHindiEntities("Quantum kerfuffle widget update")).toEqual([]);
  });

  it("respects word boundaries (no false positive inside another word)", () => {
    // 'rcb' is in the map; it must NOT match inside 'crbacks' (fake word).
    expect(findHindiEntities("crbacks lose match")).toEqual([]);
  });

  it("handles Hindi text already in source", () => {
    expect(findHindiEntities("मोदी विदेश दौरे पर")).toEqual([]);
  });

  it("matches case-insensitively", () => {
    expect(findHindiEntities("KOHLI smashes century")).toEqual(["कोहली"]);
  });
});

describe("pickCanonicalChoice", () => {
  it("returns Hindi entity name for an English politician headline", () => {
    const out = pickCanonicalChoice([
      "PM Modi rejects foreign travel tax claim",
    ]);
    expect(out.name).toBe("पीएम मोदी");
    expect(out.isFromEntityMap).toBe(true);
    expect(out.isDevanagari).toBe(true);
  });

  it("joins two entities with a separator when both are found", () => {
    const out = pickCanonicalChoice([
      "Putin to visit China after Trump trip",
    ]);
    expect(out.name).toBe("पुतिन · चीन");
    expect(out.isFromEntityMap).toBe(true);
  });

  it("prefers an existing Devanagari member without translating", () => {
    const out = pickCanonicalChoice(["दिवाली 2026", "Diwali festival shopping"]);
    expect(out.name).toContain("दिवाली");
    expect(out.isDevanagari).toBe(true);
  });

  it("falls back to shortest English member when no entity matches", () => {
    const out = pickCanonicalChoice([
      "Quantum kerfuffle widget update worldwide",
      "Kerfuffle widget",
    ]);
    expect(out.name).toBe("Kerfuffle widget");
    expect(out.isFromEntityMap).toBe(false);
  });

  it("truncates very long fallback names", () => {
    const out = pickCanonicalChoice([
      "Some unrecognized very long headline that goes on forever and never matches anything in the map",
    ]);
    expect(out.name.length).toBeLessThanOrEqual(40);
  });

  it("handles empty input", () => {
    const out = pickCanonicalChoice([]);
    expect(out.name).toBe("Trend");
  });
});
