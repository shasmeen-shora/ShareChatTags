import { describe, expect, it } from "vitest";
import { profanityHit, safetyDecision } from "@/lib/safety";

describe("profanityHit", () => {
  it("returns null for clean Hindi text", () => {
    expect(profanityHit("क्रिकेट विश्व कप")).toBeNull();
  });

  it("returns null for clean English text", () => {
    expect(profanityHit("India vs Australia cricket match")).toBeNull();
  });

  it("catches Hindi profanity (Devanagari)", () => {
    expect(profanityHit("मादरचोद")).toBeTruthy();
    expect(profanityHit("तू चूतिया है")).toBeTruthy();
  });

  it("catches transliterated profanity (Roman)", () => {
    expect(profanityHit("madarchod")).toBeTruthy();
    expect(profanityHit("This is chutiya")).toBeTruthy();
  });

  it("ignores benign substrings that look like profanity codes", () => {
    expect(profanityHit("McDonalds menu")).toBeNull();
    expect(profanityHit("BC Roberts movie")).toBeTruthy(); // BC is a token here
  });

  it("is case-insensitive", () => {
    expect(profanityHit("MADARCHOD")).toBeTruthy();
    expect(profanityHit("Chutiya behaviour")).toBeTruthy();
  });
});

describe("safetyDecision", () => {
  it("allows clean tag with no Gemini verdict", () => {
    const r = safetyDecision({ tag: "India vs Australia" });
    expect(r.decision).toBe("allow");
  });

  it("rejects when blocklist hit (overrides Gemini)", () => {
    const r = safetyDecision({
      tag: "madarchod content",
      geminiVerdict: "allow",
    });
    expect(r.decision).toBe("reject");
  });

  it("rejects when description contains profanity", () => {
    const r = safetyDecision({
      tag: "Some Topic",
      description: "इस मादरचोद ने यह किया",
    });
    expect(r.decision).toBe("reject");
  });

  it("respects Gemini 'reject' on otherwise-clean text", () => {
    const r = safetyDecision({
      tag: "Clean topic",
      geminiVerdict: "reject",
      geminiReason: "communal hate speech",
    });
    expect(r.decision).toBe("reject");
    expect(r.reason).toContain("communal");
  });

  it("respects Gemini 'flag' on clean text", () => {
    const r = safetyDecision({
      tag: "Clean topic",
      geminiVerdict: "flag",
    });
    expect(r.decision).toBe("flag");
  });
});
