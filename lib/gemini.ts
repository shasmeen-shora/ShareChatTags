/**
 * Gemini API client. Single batched call for all dedup groups.
 *
 * Free tier: 1500 requests/day, 15 requests/minute on gemini-2.5-flash.
 * With our 10-minute cache, worst-case daily usage is ~144 calls — comfortably
 * within quota.
 *
 * Throws on missing API key or HTTP error. Caller is responsible for catching
 * and falling back to templateFallback.
 */
import type { CandidateGroup, GeminiOutput, CategorySlug } from "@/lib/types";
import { warn, withTimeout } from "@/lib/sources/_util";
import { SYSTEM_PROMPT, buildUserPrompt, RESPONSE_SCHEMA, CATEGORY_SLUGS } from "@/lib/geminiPrompt";

const DEFAULT_MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";

interface GeminiResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    finishReason?: string;
  }>;
  promptFeedback?: { blockReason?: string };
  error?: { message?: string; status?: string };
}

export class GeminiUnavailableError extends Error {}

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return typeof key === "string" && key.trim().length > 0;
}

export async function geminiBatchProcess(groups: CandidateGroup[]): Promise<GeminiOutput[]> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new GeminiUnavailableError("GEMINI_API_KEY not set");
  if (groups.length === 0) return [];

  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${DEFAULT_MODEL}:generateContent` +
    `?key=${encodeURIComponent(apiKey)}`;

  const body = {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ role: "user", parts: [{ text: buildUserPrompt(groups) }] }],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: RESPONSE_SCHEMA,
      temperature: 0.3,
      maxOutputTokens: 8192,
    },
    safetySettings: [
      { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_ONLY_HIGH" },
      { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_ONLY_HIGH" },
      { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
      { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_ONLY_HIGH" },
    ],
  };

  let res: Response;
  try {
    res = await withTimeout(
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
      18000,
      "gemini",
    );
  } catch (err) {
    warn("gemini", "request failed", { error: (err as Error).message });
    throw new GeminiUnavailableError(`request failed: ${(err as Error).message}`);
  }

  if (!res.ok) {
    let errText = "";
    try {
      errText = await res.text();
    } catch {
      /* ignore */
    }
    warn("gemini", `HTTP ${res.status}`, { body: errText.slice(0, 240) });
    if (res.status === 429) throw new GeminiUnavailableError("rate limited");
    if (res.status === 401 || res.status === 403)
      throw new GeminiUnavailableError("auth failed (invalid API key)");
    throw new GeminiUnavailableError(`HTTP ${res.status}: ${errText.slice(0, 120)}`);
  }

  const data = (await res.json()) as GeminiResponse;
  if (data.promptFeedback?.blockReason) {
    throw new GeminiUnavailableError(`prompt blocked: ${data.promptFeedback.blockReason}`);
  }
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    warn("gemini", "empty response", { finishReason: data.candidates?.[0]?.finishReason });
    throw new GeminiUnavailableError("empty response from Gemini");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    warn("gemini", "JSON parse failed", { error: (err as Error).message, preview: text.slice(0, 200) });
    throw new GeminiUnavailableError("invalid JSON in Gemini response");
  }

  if (!Array.isArray(parsed)) {
    throw new GeminiUnavailableError("Gemini response was not an array");
  }

  const validated: GeminiOutput[] = [];
  for (const raw of parsed) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const group_key = typeof r.group_key === "string" ? r.group_key : "";
    const canonical_name = typeof r.canonical_name === "string" ? r.canonical_name : "";
    const description_hi = typeof r.description_hi === "string" ? r.description_hi : "";
    const categoryStr = typeof r.category === "string" ? r.category : "";
    const cultural_importance =
      typeof r.cultural_importance === "number" ? clamp(r.cultural_importance, -1, 1) : 0;
    const safety_verdict =
      r.safety_verdict === "reject" || r.safety_verdict === "flag" ? r.safety_verdict : "allow";
    const safety_reason = typeof r.safety_reason === "string" ? r.safety_reason : undefined;
    const semantic_duplicate_of =
      typeof r.semantic_duplicate_of === "string" && r.semantic_duplicate_of.length > 0
        ? r.semantic_duplicate_of
        : undefined;

    if (!group_key || !canonical_name || !description_hi) continue;
    const cat: CategorySlug = (CATEGORY_SLUGS as readonly string[]).includes(categoryStr)
      ? (categoryStr as CategorySlug)
      : "viral";

    validated.push({
      group_key,
      canonical_name,
      description_hi,
      category: cat,
      cultural_importance,
      safety_verdict,
      safety_reason,
      semantic_duplicate_of,
    });
  }
  return validated;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
