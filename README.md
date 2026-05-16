# ShareChat — "Trending Tags" POC

A working prototype of an automated "Trending Tags" surface for ShareChat, India's largest vernacular social-media platform. The backend pulls live signals from four free, public sources and produces a ranked Hindi feed; the frontend renders it as a mobile-native web prototype with Facebook-style light chrome and a designed trend-detail experience.

**Repo:** [`github.com/shasmeen-shora/ShareChatTags`](https://github.com/shasmeen-shora/ShareChatTags)
**Run:** `npm install && npm run dev` → open `http://localhost:3000` in mobile viewport (375×812)
**Full design doc:** [`APPROACH.md`](./APPROACH.md) · **Manual QA checklist:** [`tests/manual-qa-checklist.md`](./tests/manual-qa-checklist.md)

---

## Problem

ShareChat's "Trending Tags" are one of the highest-leverage entry points into the feed for India's Hindi-speaking Bharat audience. Manual curation can't keep pace with the daily churn of cricket matches, news cycles, festivals, OTT releases, weather events, and devotional moments. This POC answers two questions: **(1) Can we surface what's actually trending in India *right now* using only free public data?** and **(2) Can the result be presented in a Hindi-first, mobile-native interface that feels designed — not scaffolded?**

## Approach in one paragraph

A single Next.js process pulls live signals from four free sources (Google Trends India RSS, YouTube trending India via Piped, a five-feed Indian news RSS bundle, and Reddit r/india's public JSON), deduplicates candidates with a Jaro-Winkler + word-containment heuristic, ranks them with a z-score-normalized weighted sum plus a multi-source-corroboration bonus, and renders Hindi metadata via a 750-entry built-in entity/glossary map (with Gemini Flash as an optional quality upgrade when `GEMINI_API_KEY` is set). The mobile-native frontend is a Tailwind v4 + shadcn/ui surface with Facebook-style light chrome, a fixed inner-scroll shell, a functional search input in the top bar, dense single-line trend cards, and a tag-detail screen with a Stories-style horizontal trend rail for fast topic-switching plus 10 labeled mock ShareChat posts with lazy-loading + see-more.

## Architecture

```
   Google Trends RSS ─┐
   YouTube (Piped)   ─┤  parallel fetch (Promise.allSettled, 8s timeouts each)
   News RSS bundle   ─┤              │
   Reddit r/india    ─┘              ▼
                       Heuristic dedup (Jaro-Winkler + word containment, longest entity-name greedy match)
                                     │
                                     ▼
                       Hindi entity/glossary map (750+ entries, no LLM)
                       ↘  optional Gemini Flash pass (one batched call) ↗
                                     │
                                     ▼
                       Z-score weighted ranking + heat = sigmoid · 100
                                     │
                                     ▼
                       Safety filter (Hindi+English blocklist + LLM verdict)
                                     │
                                     ▼
                       /api/trending  (10-min shared cache, force-refresh via ?refresh=1)
                                     │
                                     ▼
                       Mobile-native Next.js UI (FB palette, inner-scroll, search bar)
```

---

## Quick start

```bash
# 1. Install deps
npm install

# 2. (Optional but recommended) Add a free Gemini API key for higher-fidelity Hindi descriptions
cp .env.example .env.local
# Edit .env.local and paste your GEMINI_API_KEY from https://aistudio.google.com/app/apikey
# Without the key the app still works — it falls back to a 750-entry built-in Hindi entity/glossary map.

# 3. Run
npm run dev

# 4. Open in mobile viewport
# Open http://localhost:3000 in Chrome/Edge DevTools and switch to
# device mode: "iPhone X" (375×812) or any mobile preset.
```

First `/api/trending` call takes 3–6 seconds (all four sources fetched cold); subsequent calls within 10 minutes hit the shared module-scope cache. Type into the search bar at the top — filtering is live and client-side.

Other useful commands:

```bash
npm run lint                       # ESLint (Next.js + TypeScript rules)
npm test                           # Vitest unit tests (82 tests)
npm run build                      # production build (also type-checks)
npx tsx scripts/smoke-sources.ts   # one-off live smoke test of all 4 sources + orchestrator
```

---

## What's inside

- **`/`** — mobile-native trending feed with Facebook-style light palette: one hero card (rank #1) and ~8 compact cards. Search input lives in the top app bar (real, client-side filter). Inner-scroll layout — top bar and bottom nav are locked, only the middle `<main>` scrolls.
- **`/tag/[slug]`** — tag detail with a Hindi summary card, source-contribution chips, **horizontal trend rail** for Stories-style topic switching (tap a chip to swap the page content without back-navigating), and **10 mock ShareChat-style posts** (5 visible initially; lazy-loaded via IntersectionObserver + a manual "और देखें" button).
- **`/api/trending`** — JSON endpoint returning the ranked trends with full metadata. Honors `?refresh=1` to bypass the 10-minute cache.
- **`/api/trending/[slug]`** — JSON endpoint returning a single trend plus a summary and 10 mock posts.

---

## Tech stack

| | |
|---|---|
| **Frontend / Backend** | Next.js 16 App Router · React 19 · TypeScript (strict) · Tailwind v4 · shadcn/ui · Framer Motion · Lucide icons — one process, one repo, $0 to host on Vercel |
| **Data sources (all free, no mocks)** | Google Trends India (`trends.google.com/trending/rss?geo=IN`) · YouTube Trending IN (Piped public mirrors, with optional `YOUTUBE_API_KEY` for the official API) · News RSS bundle (TOI, Hindustan Times, NDTV, Aaj Tak, BBC Hindi) · Reddit r/india (`/r/india/hot.json`) |
| **Hindi rendering** | 750-entry built-in entity map (politicians, cricketers, places, festivals) + glossary (news verbs, common nouns, abstracts) for fully offline Hinglish tag generation; optional Gemini 2.5 Flash for higher fidelity (free tier: 1,500 req/day, well within budget at our 10-min cache TTL) |
| **Testing** | Vitest unit suite (**82 tests** across normalize, dedup, ranking, safety, template fallback, canonical-name extraction) + a 75-item manual QA checklist covering functional, compliance (Hindi rendering / freshness / mock labeling), and UI guideline checks |

---

## Five design decisions worth highlighting

1. **No LLM dependency for the happy path.** A 750-entry built-in Hindi map (entities + glossary) gives us Hinglish tag names like *पुणे · NEET*, *सुप्रीम कोर्ट · विरोध प्रदर्शन*, *विराट कोहली* without any API call. With a free Gemini key the descriptions and canonical names get sharper, but the demo runs zero-config out of the box — and we measured **10 of 12 trends rendered in Devanagari** without Gemini in a live snapshot.
2. **Honest degradation, not silent fakes.** If a source fails it's reported in `degraded_sources` and surfaced as a `⚠️` banner; if Gemini is unreachable, every affected trend gets a visible `टेम्प्लेट मोड` indicator. No source is ever silently mocked.
3. **Inner-scroll mobile shell, not page scroll.** The page chrome (top bar + bottom nav) is locked to a fixed `100dvh` flex container; only the middle `<main>` scrolls. This is the single biggest "feels-like-an-app" lever and replaced sticky positioning.
4. **Search in the top bar, not a placeholder tab.** The original design parked search in a "जल्द" bottom-nav placeholder. Iteration two moved it into the app bar as a real functional input that filters trends client-side via `useDeferredValue` — eliminating one fake feature and adding one real one.
5. **Stable cache across pages and routes.** Next.js 16's Turbopack splits route-handlers and server components into separate module contexts, which broke our initial `unstable_cache` approach (homepage and detail page were serving different trend lists). The fix was a `globalThis`-keyed module cache shared across all entry points — ensuring the slug a card links to is the same slug the detail page resolves.

---

## What's built and works

- ≥10 ranked trends returned from `/api/trending`, each with `tag_text`, Hindi description, category (Hindi label), 0–100 heat score, source attribution, and per-source z-score contributions — all populated, no empty fields.
- Mobile-native feed at `/` (375×812 first) with one hero card and ~8 compact cards, prominent Hindi tag headings, FB-style light chrome, functional search in the top bar, freshness pill (tap to force-refresh), and a 4-tab bottom nav.
- Tag detail at `/tag/[slug]` with a Hindi summary card, source-breakdown chips, an edge-to-edge horizontal trend rail (tap to switch topics without back-navigating), and 10 mock ShareChat-style posts (5 initial + lazy-load via IntersectionObserver + manual "और देखें" button).
- 10-minute response cache with bypass via `?refresh=1`; freshness pill shows `cached_at` and updates every 30s.
- Devanagari renders cleanly end-to-end including conjuncts (e.g. *क्रिकेट*); the entire UI uses `<html lang="hi">` and per-element `lang="hi"` attributes for screen readers.
- 82/82 Vitest tests pass; `tsc --noEmit` and `eslint` clean; production `next build` succeeds.

---

## Sample `/api/trending` response (shape)

```json
{
  "trends": [
    {
      "slug": "विराट-कोहली",
      "tag_text": "विराट कोहली",
      "description_hi": "विराट कोहली पर क्रिकेट प्रेमियों की पूरी नज़र — मैच की हर अपडेट से सोशल मीडिया गरम है।",
      "category": "cricket",
      "category_hi": "क्रिकेट",
      "heat": 69,
      "sources": ["google_trends", "news_rss"],
      "source_breakdown": [
        { "source": "google_trends", "z_score": 1.82, "weighted": 0.546 },
        { "source": "news_rss",      "z_score": 0.87, "weighted": 0.218 }
      ],
      "cultural_importance": 0,
      "last_refreshed_at": "2026-05-16T09:24:52.425Z",
      "rendered_with_fallback": true
    },
    {
      "slug": "neet-पेपर-लीक",
      "tag_text": "NEET · पेपर लीक",
      "description_hi": "NEET · पेपर लीक एक प्रमुख समाचार बना हुआ है — देशभर से प्रतिक्रियाएँ आ रही हैं।",
      "category": "news",
      "category_hi": "ख़बरें",
      "heat": 65,
      "sources": ["news_rss", "reddit"],
      "source_breakdown": [
        { "source": "news_rss", "z_score": 4.653, "weighted": 1.163 },
        { "source": "reddit",   "z_score": -0.387, "weighted": -0.058 }
      ],
      "cultural_importance": 0,
      "last_refreshed_at": "2026-05-16T09:24:52.425Z",
      "rendered_with_fallback": true
    },
    {
      "slug": "सुप्रीम-कोर्ट-विरोध-प्रदर्शन",
      "tag_text": "सुप्रीम कोर्ट · विरोध प्रदर्शन",
      "description_hi": "सुप्रीम कोर्ट · विरोध प्रदर्शन को लेकर राजनीतिक गलियारों में चर्चा तेज़ है।",
      "category": "politics",
      "category_hi": "राजनीति",
      "heat": 56,
      "sources": ["news_rss", "reddit"],
      "source_breakdown": [
        { "source": "news_rss", "z_score": 0.62, "weighted": 0.155 },
        { "source": "reddit",   "z_score": 0.41, "weighted": 0.062 }
      ],
      "cultural_importance": 0,
      "last_refreshed_at": "2026-05-16T09:24:52.425Z",
      "rendered_with_fallback": true
    }
  ],
  "degraded_sources": [],
  "cached_at": "2026-05-16T09:24:52.425Z",
  "ttl_seconds": 600,
  "any_fallback": true
}
```

(The fields above show the canonical schema. The actual lineup varies with the live news cycle — that's the point.)

---

## Configuration (`.env.local`)

| Variable | Default | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | *(unset)* | Optional. When set, enables LLM-powered Hindi descriptions, categorization, semantic dedup, cultural-importance signal, and safety verdicts. Get a free key at [aistudio.google.com](https://aistudio.google.com/app/apikey). Without it the app uses a 750-entry built-in Hindi entity/glossary map + handwritten templates. |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Override the Gemini model. |
| `YOUTUBE_API_KEY` | *(unset)* | Optional. When set, uses the official YouTube Data API v3 for trending IN videos (more reliable than the Piped fallback chain). Free quota: 10k units/day. |
| `TRENDING_CACHE_TTL_SECONDS` | `600` | Cache TTL for `/api/trending` (default = 10 minutes). |

---

## QA

- **Automated:** `npm test` runs **82 unit tests** covering the ranking math, deduplication, safety blocklist, Hindi-template categorization, normalization (Devanagari conjuncts, stopwords, slugs), and entity-aware canonical-name extraction (including in-place translation).
- **Manual:** [`tests/manual-qa-checklist.md`](./tests/manual-qa-checklist.md) — a structured 75-item checklist covering Functional, Compliance (Hindi rendering / freshness / safety / mock labeling), UI guidelines (viewport, touch targets, contrast, typography), and code quality. Run through it on Chrome DevTools mobile mode after `npm run dev`.

---

## Iteration-2 highlights

Things that changed after the initial build, all without adding any LLM dependency:

- **Facebook-style light palette** replaced the original ShareChat-ish coral/saffron dark theme. The `f` logo placeholder was later removed to give the search bar the full width.
- **Inner-scroll layout** — page chrome locked, only `<main>` scrolls. Eliminates the "everything moves" feeling.
- **Functional search bar in the top app bar** replaced the placeholder "खोज" bottom-nav tab (so bottom nav now has 4 tabs instead of 5).
- **Smaller, denser trend cards** — compact cards went from ~120px to ~60–70px while keeping the heading prominent. 8–9 cards fit per 812px viewport.
- **750-entry Hindi map** — grew from ~200 entity entries to over 750 (entities + verbs + common nouns + abstracts + connectors), plus a new `translateInPlace()` helper. **10 of 12 trends now render with Devanagari tag text without any LLM call.**
- **10 mock posts with lazy loading and a "और देखें" reveal** — replaced the original 2 mock posts; uses an expanded 25-user pool and 6–7 caption templates per category.

---

## Known limitations and next steps

- **YouTube reliability.** YouTube's trending HTML page no longer exposes videos to logged-out scrapers. We fall back to public Piped instances; if all instances are down, YouTube shows as a degraded source. Setting `YOUTUBE_API_KEY` (free Google Cloud key) avoids this entirely.
- **Some English headlines remain.** Headlines without proper-noun entities in the 750-entry map and that don't pass the 40%-Devanagari threshold from `translateInPlace` stay English (e.g. *Mohsin Naqvi*). Fixable by extending the map.
- **No real ShareChat content corpus.** The detail-view posts are clearly-labeled mock content. Wiring real ShareChat posts would replace `lib/mockPosts.ts` with a real fetch.
- **Single language.** Hindi only this iteration. The pipeline is structured so other Indian languages can extend `CATEGORY_HI`/`SOURCE_HI`, the entity map, and the templates.
- **No installable PWA.** Mobile-native = responsive web at 375×812. A manifest + service worker would make this installable on a phone.
- **No A/B testing or feedback loop.** A real trending engine would learn from user taps; this POC does not log or learn.

**Suggested next steps:** (1) connect Vercel deployment via the GitHub integration for a public URL, (2) add `YOUTUBE_API_KEY` for reliable YouTube coverage, (3) wire a free Gemini key in Vercel env for production-grade Hindi quality, (4) extend the entity map to ~2,000 entries to push the Devanagari ratio above 95% without LLM.

---

## Project layout

```
.
├── app/
│   ├── api/trending/
│   │   ├── route.ts                 # GET /api/trending (cached)
│   │   └── [slug]/route.ts          # GET /api/trending/:slug
│   ├── tag/[slug]/
│   │   ├── page.tsx                 # tag detail screen
│   │   └── not-found.tsx
│   ├── error.tsx                    # global error boundary
│   ├── globals.css                  # Tailwind v4 theme + Facebook-style palette
│   ├── layout.tsx                   # html lang="hi", fonts, fixed-height shell
│   ├── not-found.tsx
│   └── page.tsx                     # trending feed (Suspense + FeedClient)
├── components/                      # AppBar (with search input), FeedClient,
│   │                                # TrendCard (hero + compact), HeatBadge,
│   │                                # TrendRail, MockPostCard, MockPostsList
│   │                                # (with IntersectionObserver lazy-load),
│   │                                # BottomNav (4 tabs), ComingSoonSheet, etc.
│   └── ui/                          # shadcn primitives
├── lib/
│   ├── sources/                     # 4 free source connectors + util
│   ├── orchestrator.ts              # the pipeline
│   ├── getCachedTrending.ts         # globalThis-keyed shared cache
│   ├── ranking.ts                   # z-score + multi-source bonus + cultural signal
│   ├── dedup.ts                     # Jaro-Winkler + word containment
│   ├── canonicalName.ts             # entity-aware naming + translateInPlace
│   ├── hindiEntityMap.ts            # 750-entry English↔Hindi map
│   ├── gemini.ts + geminiPrompt.ts  # LLM client (optional)
│   ├── templateFallback.ts          # zero-LLM Hindi rendering
│   ├── safety.ts                    # blocklist + Gemini verdict
│   ├── indiaFilter.ts               # geography relevance
│   ├── mockPosts.ts                 # 25-user pool, 60+ caption templates
│   ├── normalize.ts                 # Devanagari-aware text utils
│   ├── format.ts                    # Hindi time-ago (full + compact), compact numbers
│   └── types.ts                     # shared TS types
├── scripts/
│   └── smoke-sources.ts             # one-shot live source test
├── tests/                           # Vitest unit tests
│   ├── manual-qa-checklist.md       # run this after npm run dev
│   ├── normalize.test.ts
│   ├── dedup.test.ts
│   ├── ranking.test.ts
│   ├── safety.test.ts
│   ├── templateFallback.test.ts
│   └── canonicalName.test.ts
├── APPROACH.md                      # full design document
└── README.md                        # this file
```
