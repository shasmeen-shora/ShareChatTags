# ShareChat — Trending Tags POC

**Repo:** `github.com/shasmeen-shora/ShareChatTags` · **Live:** [share-chat-tags.vercel.app](https://share-chat-tags.vercel.app) · **Run locally:** `npm install && npm run dev` → `http://localhost:3000` (375×812 mobile viewport) · **Design doc:** `APPROACH.md`

---

## How Trending Works

The pipeline pulls live signals from four free public sources in parallel using `Promise.allSettled` with 8-second timeouts per source: Google Trends India RSS, YouTube Trending IN via public Piped mirrors (or the official Data API v3 if `YOUTUBE_API_KEY` is set), a five-feed Indian news RSS bundle (TOI, Hindustan Times, NDTV, Aaj Tak, BBC Hindi), and Reddit r/india's public JSON endpoint.

Raw strings from each source are deduplicated using a Jaro-Winkler similarity heuristic combined with word-containment checks. Candidates that exceed the Jaro-Winkler threshold are merged using a longest-entity-name greedy match, so "Virat Kohli" absorbs "Kohli" rather than treating them as distinct trends. Survivors are mapped through a 750-entry built-in Hindi entity/glossary map covering politicians, cricketers, places, festivals, news verbs, and common nouns — this produces Hinglish tag names like *विराट कोहली* or *NEET · पेपर लीक* with no API call. When `GEMINI_API_KEY` is set, a single batched Gemini 2.5 Flash call sharpens canonical names, descriptions, and categorization; the free tier (1,500 req/day) is well within budget at the 10-minute cache TTL.

Ranking computes a z-score for each candidate within each source, then takes a weighted sum across sources. A multi-source-corroboration bonus is added for any topic appearing in two or more sources simultaneously. The final `heat` score is produced by a sigmoid function scaled to 0–100: `heat = sigmoid · 100`. Candidates must pass a geography-relevance filter (`indiaFilter`) before ranking. After ranking, a safety filter applies a Hindi + English blocklist; if `GEMINI_API_KEY` is set, an LLM verdict supplements the blocklist for edge cases. The ranked output is served from `/api/trending` behind a 10-minute shared `globalThis`-keyed module cache (force-refreshable via `?refresh=1`). Any source failure is recorded in `degraded_sources` and surfaced to the UI rather than silently dropped.

---

## Pipeline Diagram

```
[Google Trends RSS]  [YouTube / Piped]  [News RSS x5]  [Reddit r/india]
        |                   |                 |               |
        └───────────────────┴─────────────────┴───────────────┘
                             │  raw strings (parallel, 8s timeout each)
                             ▼
                    ┌─────────────────┐
                    │  Deduplication  │  Jaro-Winkler + word-containment
                    │  (dedup.ts)     │  → merged candidate strings
                    └────────┬────────┘
                             │  deduplicated entity strings
                             ▼
              ┌──────────────────────────────┐
              │  Entity Map / LLM Pass       │
              │  hindiEntityMap (750 entries)│
              │  + optional Gemini Flash     │  → Hindi tag text, category,
              │    (canonicalName, gemini.ts)│    description, cultural signal
              └──────────────┬───────────────┘
                             │  enriched candidates
                             ▼
                    ┌─────────────────┐
                    │    Ranking      │  z-score per source → weighted sum
                    │  (ranking.ts)   │  + multi-source bonus
                    │                 │  → heat = sigmoid · 100
                    └────────┬────────┘
                             │  scored, ordered candidates
                             ▼
                    ┌─────────────────┐
                    │  Safety Filter  │  blocklist (Hindi+EN)
                    │  (safety.ts)    │  + optional Gemini verdict
                    └────────┬────────┘
                             │  safe, ranked trends
                             ▼
                    ┌─────────────────┐
                    │   API Cache     │  globalThis-keyed, TTL 600s
                    │ /api/trending   │  → JSON (trends, degraded_sources,
                    └────────┬────────┘    cached_at, ttl_seconds)
                             │
                             ▼
                    ┌─────────────────┐
                    │  Mobile-native  │  Next.js 16 App Router
                    │       UI        │  Tailwind v4, FB palette,
                    └─────────────────┘  inner-scroll, search bar
```

---

## Stage-by-Stage Decisions

| Stage | Technique / Model | Why |
|---|---|---|
| Parallel fetch | `Promise.allSettled`, 8 s per source | Prevents one slow/dead source from blocking the others; partial results are always better than a timeout. |
| Deduplication | Jaro-Winkler + word-containment, greedy longest-match | Edit-distance handles romanisation variants; word-containment catches substring duplicates; greedy longest-name merge preserves the most informative form. |
| Hindi rendering | 750-entry built-in entity/glossary map (`translateInPlace`) | Zero-dependency happy path; 10 of 12 trends render in Devanagari without any LLM call. |
| LLM enrichment | Gemini 2.5 Flash, single batched call | Optional upgrade path; free tier sufficient at 10-min TTL; keeps the app fully functional with no API key. |
| Ranking | Z-score normalisation + weighted sum + multi-source sigmoid | Z-scores make cross-source volumes comparable; the multi-source bonus rewards corroboration; sigmoid bounds heat to 0–100. |
| Safety | Blocklist + optional Gemini verdict | Blocklist is O(1) and catches known terms deterministically; LLM handles novel phrasing when available. |
| Caching | `globalThis`-keyed module cache, TTL 600 s | Next.js 16 Turbopack splits route-handlers into separate module contexts, breaking `unstable_cache`; `globalThis` is the only scope shared across all entry points. |

---

## UX Rationale

The interface is optimised for one thing: getting a Hindi-speaking user from zero context to a trending topic in under two taps, on a cheap Android phone in portrait mode. That constraint eliminated several directions early. A dark coral/saffron theme was built first and rejected — not because it lacked character, but because high-ambient-light conditions (which describe most Bharat usage) make dark backgrounds harder to scan quickly. The Facebook-style light palette is not a creative choice; it is a legibility choice, and the data on light-mode prevalence in Indian social apps backs it.

The inner-scroll layout — top bar and bottom nav locked to a fixed `100dvh` flex container with only `<main>` scrolling — replaced sticky positioning after the sticky approach produced a "everything moves" effect that broke the mental model of a native app shell. This is the single decision most responsible for the surface feeling designed rather than scaffolded.

Search placement went through two iterations. The initial design parked a "खोज" tab in the bottom nav as a placeholder — a deferred feature masquerading as navigation. Moving search into the top app bar as a functional `useDeferredValue`-filtered input eliminated one fake feature and replaced it with a real one, while freeing the bottom nav from five tabs to four, which is the comfortable thumb-reach ceiling on a 375 px viewport.

Card density was deliberately pushed higher than the first build. Compact cards dropped from roughly 120 px to 60–70 px, letting 8–9 trends fit in a single 812 px viewport without scrolling. The heading text stays prominent at all sizes; what was removed was padding and secondary metadata that users don't read when scanning. The tag-detail horizontal rail for topic-switching was retained because it removes the back-navigate penalty entirely — tapping a chip swaps page content in place, which is how a native app would handle it and how web almost never does.
