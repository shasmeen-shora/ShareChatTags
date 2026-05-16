import { describe, expect, it } from "vitest";
import { normalizeTag, normalizeTagWords, tagSlug, stripNoisyPrefix } from "@/lib/normalize";

describe("normalizeTag", () => {
  it("lowercases Latin and strips punctuation", () => {
    expect(normalizeTag("#IndiaVsAustralia")).toBe("indiavsaustralia");
    expect(normalizeTag("'Hello, World!'")).toBe("hello world");
  });

  it("preserves Devanagari script characters", () => {
    expect(normalizeTag("#दिवाली2026")).toBe("दिवाली2026");
    expect(normalizeTag("भारत में बारिश")).toBe("भारत में बारिश");
  });

  it("handles Devanagari conjuncts cleanly", () => {
    expect(normalizeTag("क्रिकेट")).toBe("क्रिकेट");
    expect(normalizeTag("#क्रिकेट")).toBe("क्रिकेट");
  });

  it("folds Latin diacritics", () => {
    expect(normalizeTag("café")).toBe("cafe");
    expect(normalizeTag("naïve")).toBe("naive");
  });

  it("decodes HTML entities through stripNoisyPrefix", () => {
    expect(stripNoisyPrefix("&#039;nsl bdlo&#039;")).toBe("'nsl bdlo'");
    expect(stripNoisyPrefix("AT&amp;T story")).toBe("AT&T story");
  });

  it("returns empty for empty/whitespace input", () => {
    expect(normalizeTag("")).toBe("");
    expect(normalizeTag("   ")).toBe("");
  });
});

describe("normalizeTagWords", () => {
  it("removes English stopwords", () => {
    expect(normalizeTagWords("the cricket world cup")).toEqual(["cricket", "world", "cup"]);
  });

  it("removes Hindi stopwords", () => {
    // "भारत में" (India in) are stopwords; "बारिश" (rain) and "मौसम" (weather) remain
    expect(normalizeTagWords("भारत में बारिश का मौसम")).toEqual(["बारिश", "मौसम"]);
  });

  it("returns multi-word array for non-stopword phrases", () => {
    expect(normalizeTagWords("Virat Kohli century")).toEqual(["virat", "kohli", "century"]);
  });

  it("filters tokens shorter than 2 chars", () => {
    expect(normalizeTagWords("a b cd ef ghi")).toEqual(["cd", "ef", "ghi"]);
  });
});

describe("tagSlug", () => {
  it("produces URL-safe lowercase slug", () => {
    expect(tagSlug("India vs Australia")).toBe("india-vs-australia");
    expect(tagSlug("#StrangerThings5")).toBe("strangerthings5");
  });

  it("preserves Devanagari in slug", () => {
    expect(tagSlug("#दिवाली2026")).toBe("दिवाली2026");
  });

  it("falls back to 'trend' on empty input", () => {
    expect(tagSlug("")).toBe("trend");
    expect(tagSlug("!@#$%")).toBe("trend");
  });

  it("truncates very long slugs", () => {
    const long = "a".repeat(120);
    expect(tagSlug(long).length).toBeLessThanOrEqual(80);
  });
});

describe("stripNoisyPrefix", () => {
  it("removes LIVE: prefix", () => {
    expect(stripNoisyPrefix("LIVE: India vs Australia")).toBe("India vs Australia");
  });

  it("removes [TAG] brackets", () => {
    expect(stripNoisyPrefix("[BREAKING] Modi speech")).toBe("Modi speech");
  });

  it("removes leading emoji indicators", () => {
    expect(stripNoisyPrefix("🔴 LIVE: cricket")).toBe("cricket");
  });

  it("preserves text without noise", () => {
    expect(stripNoisyPrefix("Hello world")).toBe("Hello world");
  });
});
