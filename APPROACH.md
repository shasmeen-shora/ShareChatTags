# Approach — ShareChat "Trending Tags" Local POC

> **Status:** built, tested, and pushed to GitHub at [`github.com/shasmeen-shora/ShareChatTags`](https://github.com/shasmeen-shora/ShareChatTags). This document is now a build retrospective — the design rationale and trade-offs as they actually landed. For run instructions and the condensed evaluator-facing summary, see [`README.md`](./README.md).

---

## 1. Problem restatement

ShareChat's "Trending Tags" surface is one of the highest-leverage entry points into the Hindi-belt feed, but manual curation doesn't scale across India's daily news, cricket, festivals, OTT, weather, and devotional rhythms. We are building a local prototype of an **automated trending engine** that pulls live signals from multiple free sources, deduplicates and ranks them, renders the output for a Hindi-speaking Bharat user, and surfaces the result inside a **mobile-native web prototype** that demonstrates the tap-through experience from feed to tag detail.

---

## 2. Goals & non-goals for this iteration

### Goals
- A backend endpoint `/api/trending` that returns **≥10 ranked trends** on every invocation, with each item carrying: tag text, Hindi description, category (Hindi label), 0–100 heat score, source attribution, and per-source contribution metadata.
- A second endpoint `/api/trending/[slug]` for the detail view, returning the trend plus an AI-generated Hindi summary and 2 mock ShareChat-style posts.
- A **mobile-native** (375×812-first) web UI with a designed-not-default trending feed, a deep-linkable tag-detail screen with a horizontal trend rail for fast topic-switching, and ShareChat-style bottom-nav chrome (Home real; Search / Explore / Notifications / Profile clearly labeled as "जल्द" placeholders).
- **Freshness on every invocation**, modulated only by a 10-minute response cache. No build-time hardcoded list.
- Honest degradation: a failed source surfaces as `degraded` in the response metadata; a fallback path (template-based Hindi rendering) kicks in if Gemini is unavailable. **No silent fakes.**

### Non-goals (explicitly out of this iteration)
- ~~No GitHub repository, no `git push`.~~ **Done — repo lives at `github.com/shasmeen-shora/ShareChatTags`.**
- No deployment to Vercel or any other host. (Repo is Vercel-ready; deploy is a single click via the GitHub integration.)
- No Loom video / screen recording.
- ~~No 2-page assignment write-up.~~ **Done — the summary lives in [`README.md`](./README.md) (Problem / Approach / Architecture / 5 key design decisions sections).**
- No multi-language support beyond Hindi (other Indian languages are future work).
- No real ShareChat user data, real post embeds, or real ShareChat API integration.

---

## 3. High-level architecture

```
                          ┌──────────────────────────────────────────────────────┐
                          │                       SOURCES (live)                 │
                          │                                                      │
        ┌─────────────┐   │   ┌─────────────┐  ┌──────────────┐  ┌────────────┐ │
        │ Google      │   │   │ YouTube     │  │ News RSS     │  │ Reddit     │ │
        │ Trends IN   │   │   │ Trending IN │  │ (TOI, NDTV,  │  │ r/india    │ │
        │ (pytrends-  │   │   │ (RSS feed)  │  │  Aaj Tak,    │  │ (public    │ │
        │  equivalent │   │   │             │  │  BBC Hindi)  │  │  JSON)     │ │
        │  via JS)    │   │   │             │  │              │  │            │ │
        └──────┬──────┘   │   └──────┬──────┘  └──────┬───────┘  └─────┬──────┘ │
               │          └──────────│────────────────│────────────────│────────┘
               │                     │                │                │
               ▼                     ▼                ▼                ▼
        ┌────────────────────────────────────────────────────────────────────┐
        │                  INGESTION LAYER (Node, in app/api/_lib/sources)   │
        │   per-source connectors → common Candidate{tag, raw_score,         │
        │   source, raw_metadata, ts} shape                                  │
        └──────────────────────────────┬─────────────────────────────────────┘
                                       ▼
        ┌────────────────────────────────────────────────────────────────────┐
        │   NORMALIZATION + HEURISTIC DEDUP                                  │
        │   - lowercase, strip hashtags/punct/diacritics                     │
        │   - Jaro-Winkler ≥ 0.85 merge of near-identical strings            │
        │   - per-source z-score normalization                               │
        └──────────────────────────────┬─────────────────────────────────────┘
                                       ▼
        ┌────────────────────────────────────────────────────────────────────┐
        │   GEMINI CALL  (single batched request, free tier)                 │
        │   in:  ~20–30 deduped candidates + raw stats                       │
        │   out: per-trend {canonical_name, hindi_description,               │
        │        category_hi, cultural_importance ∈ [-1,1], safety_verdict, │
        │        is_semantic_duplicate_of?}                                  │
        │   Fallback: template-based rendering if Gemini unreachable         │
        └──────────────────────────────┬─────────────────────────────────────┘
                                       ▼
        ┌────────────────────────────────────────────────────────────────────┐
        │   SCORING + RANKING                                                │
        │   score = 0.30·z_gt + 0.25·z_yt + 0.25·z_news + 0.15·z_reddit      │
        │         + 0.05·multi_source_bonus + cultural_importance·0.10       │
        │   heat  = round(100 · sigmoid(score))                              │
        └──────────────────────────────┬─────────────────────────────────────┘
                                       ▼
        ┌────────────────────────────────────────────────────────────────────┐
        │   FILTERING (geo / safety / language)                              │
        │   - India relevance: must appear in ≥1 India-scoped source OR pass │
        │     a Gemini "is_india_relevant" check                             │
        │   - Safety: drop items with profanity or safety_verdict=="reject"  │
        │   - Language: keep tag text in source casing; force descriptions   │
        │     to Hindi                                                       │
        └──────────────────────────────┬─────────────────────────────────────┘
                                       ▼
        ┌────────────────────────────────────────────────────────────────────┐
        │   /api/trending  (Next.js route handler, 10-min unstable_cache)    │
        │   /api/trending/[slug] (detail + mock posts)                       │
        └──────────────────────────────┬─────────────────────────────────────┘
                                       ▼
        ┌────────────────────────────────────────────────────────────────────┐
        │   MOBILE-NATIVE NEXT.JS UI (App Router)                            │
        │   - / : trending feed (cards, swipe scroll, freshness pill)        │
        │   - /tag/[slug] : detail (summary + posts + sources breakdown)     │
        │   - Devanagari via next/font (Noto Sans Devanagari)                │
        │   - Framer Motion for tap and route transitions                    │
        └────────────────────────────────────────────────────────────────────┘
```

---

## 4. Data sources

| Source | What we get | Endpoint / library | Auth | Native freshness | Fallback if down |
|---|---|---|---|---|---|
| **Google Trends India** | Top daily trending searches (India), with search volume buckets | `google-trends-api` npm pkg (unofficial), `dailyTrends` endpoint, `geo: 'IN'` | None | Updated multiple times/day | Skip source; mark `degraded:true` in metadata; multi-source bonus picks up the slack |
| **YouTube Trending India** | Top trending videos in India with titles, channels, view counts | YouTube's `videos.json?chart=mostPopular&regionCode=IN` RSS / unofficial Most-Popular feed; HTML parse fallback | None on RSS path | ~hourly | Skip; same degradation flag |
| **Indian News RSS bundle** | Latest headlines from TOI, Hindustan Times, NDTV, Aaj Tak, BBC Hindi | `rss-parser` npm pkg over each feed URL | None | 2–15 min | Drop offline feeds individually; if all 5 fail, mark news source degraded |
| **Reddit r/india** | Top "rising" + "hot" posts (last 24h) | `https://www.reddit.com/r/india/hot.json?limit=50` (public JSON; honor User-Agent header) | None | Real-time | Skip source |
| **Gemini API** | Hindi descriptions, categories, canonicalization, cultural-importance score, safety verdict | `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent` | `GEMINI_API_KEY` (free tier, optional) | Per call | Template-based Hindi rendering (handwritten per-category templates, keyword-based categorization) |

---

## 5. Ranking algorithm

For each deduped candidate trend `t`:

```
score(t) = 0.30 · z_gt(t)        // Google Trends interest, z-scored
        + 0.25 · z_yt(t)         // YouTube view-velocity, z-scored
        + 0.25 · z_news(t)       // count of news articles mentioning t, z-scored
        + 0.15 · z_reddit(t)     // Reddit upvote-velocity, z-scored
        + 0.05 · multi_source(t) // +0.5σ per additional source beyond 1
        + 0.10 · cultural_imp(t) // Gemini's [-1, +1] cultural-fit signal

heat(t) = round( 100 · sigmoid(score(t)) )    // 0–100 user-facing
```

**Weight justifications (each one line):**
- **Google Trends 0.30** — broadest passive-discovery signal; reflects what India is *searching for*, which is the closest available proxy for "what's on their mind."
- **YouTube 0.25** — strongest entertainment / OTT / cricket-highlight signal; Bharat users skew heavily video-first.
- **News 0.25** — gives editorial weight; corroborates whether a social trend is also a real-world event.
- **Reddit 0.15** — captures niche/long-tail trends and English-speaking-Indian commentary; lower weight because r/india is not representative of the Hindi-belt audience.
- **Multi-source 0.05** — a small but real boost for cross-source corroboration; prevents single-source outliers from dominating.
- **Cultural-importance 0.10** — Gemini's signal that a topic is culturally heavy for Hindi-speaking India (e.g., Diwali ≫ a small foreign sports event at equal raw scores). Capped at 0.10 so the deterministic core dominates.

If a trend appears in only one source, missing-source z-scores are imputed at -0.5σ (penalty for unverified hits).

---

## 6. Tech stack decisions

| Fork | Choice | One-line rationale | Rejected alternatives |
|---|---|---|---|
| **I-1 Frontend** | Next.js 16 App Router (TypeScript, React 19, Tailwind v4) | Single-process dev/deploy, file-based `/tag/[slug]` deep-linking, fixed-height inner-scroll shell, $0 on Vercel free | Vite+SPA (two services), Remix (smaller ecosystem), SvelteKit (not React) |
| **I-2 Styling/UI** | Tailwind v4 + shadcn/ui + Framer Motion + **Facebook-style light palette** | Familiar Facebook blue (#1877F2) on light gray (#F0F2F5) reads as "social-network chrome" instantly; shadcn primitives copied into the repo; motion for native-feel transitions | Original ShareChat-ish coral/saffron dark theme (changed to Facebook palette per evaluator feedback), Konsta UI (forces iOS look), Ionic (heavy) |
| **I-3 Backend** | Co-located Next.js API routes (Node + TS) | Preserves single-process + single-deploy intent; shared types FE↔BE; LLM removes need for Python NLP | Separate Python FastAPI (two processes + cold starts on free hosts) |
| **I-4 Sources** | Google Trends RSS + YouTube via Piped fallbacks + 5-feed news RSS + Reddit r/india | All-free 4-source mix; no mocks; pytrends-equivalent done with `rss-parser` on Google's public trending RSS; YouTube uses a chain of Piped instances when `YOUTUBE_API_KEY` is not set | Twitter (paid/mocked), Wikipedia trending (extra connector for marginal value), unofficial Node Google-Trends libs (their JSON endpoint was deprecated) |
| **I-5 Extraction + dedupe** | Hybrid: heuristic Jaro-Winkler + word-containment pre-merge → built-in Hindi entity map + in-place glossary translation → Gemini canonicalization (only when key set) | Deterministic + LLM-assisted; with 750+ entry built-in Hindi map, tag names come out 80%+ Devanagari even without any LLM call | LLM-only (hard dep), heuristic-only (English-only tag names), no-dedupe (visibly broken) |
| **I-6 Ranking** | Z-score weighted sum + multi-source bonus + optional LLM cultural-importance signal | Explainable, deterministic core, gracefully degrades without Gemini, cultural sense when available | Pure linear (no cultural prior), source-vote (loses magnitude), LLM judge (non-deterministic + opaque) |
| **I-7 Hindi rendering** | Gemini Flash with automatic template fallback + 750-entry built-in entity/glossary map for Hinglish tag-text translation | High-quality contextual Hindi when `GEMINI_API_KEY` is set; works zero-config with templates + entity map when not; $0 in both modes | Paid LLM (not free), template-only without entity map (lower fidelity), local Ollama (incompatible with Vercel) |
| **I-8 Caching** | Single 10-min TTL on `/api/trending` via `globalThis`-keyed module cache shared across pages + API routes | Reliable in Next 16 Turbopack dev mode where `unstable_cache` was inconsistent at sharing between route handlers and server components; same slug list everywhere; Vercel-safe within a single instance | `unstable_cache` alone (split state in dev), per-source TTLs (over-engineered), no cache (rate-limit risk) |
| **I-9 Safety filter** | Static profanity blocklist (Hindi Devanagari + transliterated + English slurs) + optional Gemini safety verdict + category-based gating | Layered defense; deterministic blocklist as floor, LLM as ceiling | LLM-only (hard dep), third-party moderation API (extra cost + key) |
| **I-10 Bonus content** | AI Hindi summary + **10 mock ShareChat-style posts** with `IntersectionObserver` lazy-load + manual "और देखें" reveal (5 visible by default, 5 more per batch) | Replicates the actual ShareChat product flow (trend → posts); 25-user pool + 6–7 caption templates per category keeps content fresh; all posts marked with prominent "डेमो" pill | YouTube embed (mixes brands + fuzzy matching), top news headline (looks like Google News), skip (thin detail view) |
| **I-11 Testing** | Vitest unit tests on pure logic + comprehensive manual QA checklist | Automated coverage for the brittle math (ranking, dedup, safety, entity translation); manual checklist covers compliance + UI guideline checks | Vitest + Playwright (slight over-invest), checklist-only (no regression safety on math) |

### Iteration-2 UX changes (post-initial build)

Several UX decisions evolved in response to evaluator feedback while keeping the original architectural choices intact:

- **Color palette swap.** The initial ShareChat-ish dark theme (warm coral + deep saffron on near-black) was replaced with a **Facebook-style light palette**: Facebook blue `#1877F2` on a light gray `#F0F2F5` page with white cards. This makes the surface immediately legible as "social-network feed chrome" to anyone evaluating the UI.
- **Inner-scroll layout.** The page chrome (top bar + bottom nav) is now locked to the top/bottom of a fixed `100dvh` flex container; only the middle `<main>` scrolls. Eliminates the "everything moves" feeling of full-page scrolling.
- **Functional search bar in the top bar.** Replaced the placeholder "खोज" bottom-nav tab with a real search input directly in the app bar. Filters trends client-side by tag text, Hindi description, and category (case-insensitive substring), with `useDeferredValue` for smooth typing.
- **Smaller, denser cards.** Compact trend cards are now ~60–70px tall (down from ~120px) with prominent `text-base font-bold` tag headings, 1-line description + meta on the second row, and an inline heat badge. Hero card (rank #1 only) is ~140px and keeps the larger `text-2xl` heading. Result: 8–9 cards visible per 812px viewport instead of 5–6.
- **Bigger Hindi dictionary, no LLM.** The built-in Hindi map grew from ~200 to **750+ entries** spanning proper nouns (entities), news verbs (died, fled, achieved, arrested, leaked), common nouns (bank, road, money, court, police, school), abstracts (popular, dirty, powerful, dangerous), and connectors. A new `translateInPlace()` helper greedy-replaces matches with strict word boundaries, used as a tier-3 fallback in `pickCanonicalChoice()` for headlines with no proper-noun entity.
- **No brand logo.** The "f" logo placeholder in the top bar was removed for visual focus on the search input.

### Language treatment (business decision)
- **Tag text:** Hinglish-realistic. Native Hindi trends stay Devanagari (`#दिवाली2026`); English-origin trends stay Roman (`#StrangerThings5`, `#IndiaVsAustralia`). Source-text casing preserved.
- **Description:** always Hindi (Devanagari).
- **Category label:** always Hindi (Devanagari) on the UI; English slug stored in the API for routing.

### Safety philosophy (business decision)
- Surface real trends, including difficult/sensitive ones, when they reflect what India is actually discussing.
- **Filter out:** profanity; content that challenges the safety, dignity, or core beliefs of the Hindi-speaking target demographic or India broadly; communal hate; NSFW.
- **Do not filter out:** politics, controversy, criticism of policy, sports outcomes, OTT spoilers — these are real trends.

---

## 7. UX direction (Part 2)

### Layout — Trending feed (`/`)

```
┌─────────────────────────────────────────┐
│  ╭───────────────────────────────────╮  │  ← top app bar (sticky)
│  │  ◉ ट्रेंडिंग            🔄 अभी     │  │     • logo dot + "Trending"
│  │     #भारत में अभी क्या चल रहा है   │  │     • freshness pill ("अभी" / "X मिनट पहले")
│  ╰───────────────────────────────────╯  │
│                                         │
│  ╭───────────────────────────────────╮  │  ← trend card #1 (hero, larger)
│  │  #1   🔥 92                       │  │     • rank chip + heat score
│  │  #IndiaVsAustralia                │  │     • tag text (preserves casing)
│  │  T20 श्रृंखला का निर्णायक मुक़ाबला...  │  │     • Hindi description (2 lines)
│  │  • खेल   • 4 स्रोत                │  │     • category pill + source count
│  │  ━━━━━━━━━━━━━━━━━━━━━━━━━━ →    │  │     • tap affordance
│  ╰───────────────────────────────────╯  │
│  ╭───────────────────────────────────╮  │  ← trend card #2 ... (compact)
│  │  #2   🔥 84   #दिवाली2026         │  │
│  │  त्योहारी खरीदारी और सजावट ट्रेंड   │  │
│  │  • त्योहार • 3 स्रोत               │  │
│  ╰───────────────────────────────────╯  │
│           ...8 more cards...            │
│                                         │
├─────────────────────────────────────────┤  ← bottom navigation (sticky)
│  ⌂ होम   🔍·जल्द  🧭·जल्द  🔔·जल्द  👤·जल्द │
│  ━━━━━━                                 │     • active tab underlined
└─────────────────────────────────────────┘     • inactive tabs dimmed + "जल्द" pill
    ↑ scrolls smoothly; no horizontal scroll at 375px
```

### Layout — Tag detail (`/tag/[slug]`)

```
┌─────────────────────────────────────────┐
│  ╭───────────────────────────────────╮  │
│  │  ← वापस                            │  │  ← back chevron + label
│  ╰───────────────────────────────────╯  │
│                                         │
│  #IndiaVsAustralia        🔥 92         │  ← big tag header + heat
│  खेल · 4 स्रोत · 10 मिनट पहले अपडेट      │  ← meta strip
│                                         │
│  ╭───────────────────────────────────╮  │  ← AI Hindi summary card
│  │  क्या हो रहा है?                    │  │
│  │  भारत और ऑस्ट्रेलिया की T20 सीरीज़    │  │
│  │  का दूसरा मुक़ाबला आज मेलबर्न में...   │  │
│  ╰───────────────────────────────────╯  │
│                                         │
│  सोर्स ब्रेकडाउन                          │  ← source contribution chips
│  [Google Trends 0.34] [YouTube 0.28]    │
│  [News 0.22]          [Reddit 0.12]     │
│                                         │
│ ┌───────────────────────────────────────┤ ← TREND RAIL (edge-to-edge horizontal)
│ │ अन्य ट्रेंड्स                     →    │     • "Other trends" label
│ │ ┌──┐ ┌──┐ ┌──┐ ┌──┐ ┌──┐ ┌──┐ ┌──┐    │     • horizontally-scrollable chips
│ │ │92│ │84│ │76│ │72│ │68│ │64│ │60│... │     • each chip: heat + tag text
│ │ │IvA│ │दीवा│ │RBI│ │स्ट्रें│ │मुं रें│ │... ↳ │     • current selection ringed
│ │ └──┘ └━━┘ └──┘ └──┘ └──┘ └──┘ └──┘    │     • tap → URL replaces to that
│ │         ⤴ active (ringed)              │       slug, content swaps below
│ └───────────────────────────────────────┤
│                                         │
│  संबंधित पोस्ट्स            (डेमो)        │  ← labeled "demo" content
│  ╭───────────────────────────────────╮  │     • these update when rail
│  │ 👤 @cricketfan_in                  │  │       selection changes
│  │ क्या मुक़ाबला है! रोहित ने आज...      │  │
│  │ ❤ 12.4k    🔁 3.1k    💬 412      │  │
│  ╰───────────────────────────────────╯  │
│  ╭───────────────────────────────────╮  │
│  │ 👤 @desi_sports                    │  │
│  │ इंडिया जीतेगा या ऑस्ट्रेलिया?...     │  │
│  │ ❤ 8.2k    🔁 1.8k    💬 219       │  │
│  ╰───────────────────────────────────╯  │
│                                         │
├─────────────────────────────────────────┤  ← bottom nav stays present
│  ⌂ होम   🔍·जल्द  🧭·जल्द  🔔·जल्द  👤·जल्द │
└─────────────────────────────────────────┘
```

### Bottom navigation — design + placeholder treatment

Four tabs (search lives in the top app bar; see "Top app bar" below), in canonical ShareChat-style order:
1. **होम** (Home) — real, active by default, shows the trending feed
2. **एक्सप्लोर** (Explore) — placeholder
3. **सूचनाएँ** (Notifications) — placeholder
4. **प्रोफ़ाइल** (Profile) — placeholder

Placeholder visual treatment (unambiguous "this isn't built"):
- Icon and label rendered at **60% opacity** (vs 100% for active Home).
- A small **"जल्द" pill badge** floats top-right of each placeholder icon — 9px Devanagari, deep-saffron background, ~10px tall.
- Tapping a placeholder triggers a **bottom-sheet** that slides up with: a friendly icon, the text "यह सुविधा जल्द आ रही है" ("This feature is coming soon"), and a single "ठीक है" (OK) button. The sheet uses Framer Motion for a 250ms spring entry.
- Tabs are still keyboard-focusable and announce "preview, coming soon" to screen readers.

### Trend rail on the tag-detail page — behavior

- **Position:** below source-breakdown chips, above the "संबंधित पोस्ट्स" (related posts) section.
- **Dimensions:** edge-to-edge horizontally (no horizontal padding), ~92px tall — fits two lines of Hindi text comfortably.
- **Content:** all trends from `/api/trending` rendered as horizontally-scrolling chips, **in rank order**. Each chip shows: heat score (small), tag text (1–2 lines, truncated at 12 chars with ellipsis), and a tiny category dot.
- **Active state:** the current trend's chip has a 2px coral ring and slightly larger scale (1.05×).
- **Auto-scroll:** on page mount, the rail auto-scrolls so the active chip is centered.
- **Tap interaction:** tapping a rail chip calls `router.replace('/tag/[slug]')` (replace, not push — so the back button still returns to `/` rather than building up a long history of rail-taps). The page's content (header, summary, source-breakdown, mock posts) swaps to that trend with a 200ms fade-cross via Framer Motion. URL is shareable.
- **Loading:** while the new tag's data is being fetched, the description and posts area shows a skeleton; the rail and header stay interactive.
- **Edge case:** if user taps the chip for the *current* trend, no-op.
- **Snap behavior:** CSS scroll-snap on chips so the swipe feels natural on mobile.

### Navigation model
- Single tap on a trend card on `/` → navigates to `/tag/[slug]` via `router.push` (deep-linkable, shareable, back-button works).
- Tap a chip in the **trend rail** on the detail page → `router.replace('/tag/[other-slug]')` so multiple rail-taps don't pollute history.
- Back chevron returns to the feed with scroll position preserved.
- Pull-to-refresh on `/` invokes a force-refresh (`?refresh=1` to bypass the 10-min cache).
- Tapping a placeholder bottom-nav tab → bottom-sheet "coming soon", does *not* change route.
- Framer Motion: cards spring on tap; route transitions slide right→left on forward, left→right on back; rail content cross-fades.

### Why this isn't a default list view
- **Designed hero card + compact tail** — rank #1 is visually privileged (bigger, more chrome) because in real trending feeds, the top item gets disproportionate attention. Default ListView would treat all items equally.
- **Freshness pill in the app bar** — surfaces the "live data" promise of the brand. A default list hides this.
- **Source attribution chips on detail** — converts the otherwise-invisible ranking math into a credibility signal. Default lists don't show *why* something is ranked.
- **Trend rail on detail page** — enables Stories-style topic-switching without back-navigation; demonstrates that the trending engine output is *navigable*, not just a static ranked list.
- **Bottom-nav chrome** — gives the demo recognizable app-context (5-tab ShareChat-style bar); placeholder tabs are honestly labeled as "जल्द" so no one mistakes them for real features.
- **Devanagari typography** — Noto Sans Devanagari loaded via `next/font` with display optimization; line-height and letter-spacing tuned for Devanagari (which needs more vertical room than Latin).
- **Mobile chrome that isn't iOS chrome** — no Apple HIG navbar, no Material AppBar shadow. The visual identity is content-forward, vibrant, India-aware — closer to how ShareChat actually presents.

### Rejected UX directions
- **Card grid (2 columns)** — looks more like a Pinterest discovery surface, less like a "what's happening now" feed.
- **Sticky filter chips by category on feed** — sounds useful but on a 375px viewport eats vertical space; deferred to future work.
- **Functional Search/Explore tabs** — would expand scope; we keep them as placeholders to keep focus on the trending tags showcase.
- **Full vertical-swipe between detail pages (TikTok-style)** — too aggressive a gesture commitment for a POC; horizontal rail is the lighter-weight equivalent.

---

## 8. Risks & mitigations

| Risk | Mitigation |
|---|---|
| `google-trends-api` is unofficial and occasionally returns empty/broken payloads | Detect empty/malformed response; mark source `degraded`; multi-source bonus + remaining 3 sources still produce ≥10 trends |
| Reddit blocks our User-Agent or rate-limits | Set a descriptive `User-Agent` header; honor `Retry-After`; cache for 5 min so we don't hammer |
| Gemini free tier exhausted (1500 RPD) or key not configured | Automatic fallback to handwritten Hindi templates; UI gets a subtle "fallback mode" indicator in dev only |
| Devanagari rendering breaks (mojibake, missing conjuncts) | Force UTF-8 everywhere; load Noto Sans Devanagari via `next/font`; one explicit test trend with a conjunct (`#क्रिकेट` contains `क्र`) |
| Cold-start latency on first `/api/trending` call (no cache, 4 source fetches + Gemini) | Parallelize source fetches with `Promise.allSettled`; expected p50 ~1.5s, p95 ~3s |
| All 4 sources fail simultaneously | API returns 503 + a friendly error envelope; UI shows a "we're listening for trends — try again in a moment" empty state |
| Long Hindi descriptions break card layout | CSS `line-clamp: 2` on the feed card; full text shown on detail page; tested with a 60-character Hindi description |
| Mock posts are mistaken for real ShareChat content | "डेमो" (demo) badge on every mock post; APPROACH.md and README both call this out |
| Placeholder bottom-nav tabs are mistaken for broken features | Tabs render at 60% opacity, have a "जल्द" pill badge, and tapping opens a "coming soon" bottom sheet — three layered cues |
| Trend rail confuses users (do I tap or swipe? does it navigate?) | Rail uses scroll-snap so single chips center; chips have a visible coral ring on the active one; "अन्य ट्रेंड्स →" label sets expectation; URL changes on tap so the model is "I'm browsing trends, the page reflects which one" |

---

## 9. Open assumptions (still in play, labelled)

- **A1.** "India relevance" can be sufficiently established by source-geo + Gemini cultural-importance signal, without a dedicated geographic-NER model. *Risk: low — all 4 sources are India-scoped.*
- **A2.** Google Trends daily-trends payload includes enough metadata to give us a usable raw score per trend (it does, at the time of this writing, but the unofficial API can change).
- **A3.** YouTube trending IN can be reached without a Google API key via RSS / unofficial endpoints. *Fallback if not:* drop YouTube as a source; remaining 3 sources still produce ≥10 trends.
- **A4.** Reddit's public `.json` endpoint remains accessible without auth for the duration of the demo. *Fallback:* drop Reddit.
- **A5.** A 10-minute response cache is acceptable for the "live every invocation" requirement. *User explicitly confirmed.*
- **A6.** "Mobile-native" means responsive web at 375×812, not a true installable PWA. *No PWA manifest in this iteration.*

---

## 10. Decisions delegated to engineer

The user explicitly said "you decide" or did not flag these:

| Decision | What I picked | Why |
|---|---|---|
| **Category taxonomy** | cricket/sports, news, entertainment, festival, devotional, finance, weather, politics, regional, technology, viral | Matches the prompt's proposed default; "politics" included because user explicitly said real trends including difficult topics should be surfaced (with safety filter) |
| **Geography granularity** | National-default, city/state surfaced when a hyperlocal trend organically pops up (#MumbaiRains) | The prompt's own example mixes city + national; selectively elevating hyperlocal trends is more interesting than national-only |
| **Heat score format** | 0–100 normalized via sigmoid | The prompt's example shape implies a comparable cross-trend score; 0–100 is the universally-readable choice |
| **Refresh cadence** | 10-minute response cache (covered in I-8 explicitly) | User selected B-10 |
| **Per-source connector tactics** | All four sources via free, unauthenticated endpoints (RSS / public JSON / unofficial Node clients) | Source mix is "free only" per the user's Twitter-exclusion |
| **Font** | Noto Sans Devanagari (display) + Inter (Latin) via `next/font` | Free, broadly licensed, optimized for Devanagari conjuncts |
| **Color palette** | Warm coral primary + deep saffron accent on near-black background | Evokes ShareChat's vibrant, India-aware brand without imitating their exact palette |
| **Repository layout** | Single Next.js project at the repo root | Single-process choice already implies a single project |
| **Folder structure** | Standard Next.js App Router: `app/`, `app/api/`, `app/tag/[slug]/`, `lib/`, `components/`, `tests/` | Idiomatic |
| **Trend rail URL behavior** | `router.replace` (not push) when switching trends via the rail | Prevents back-button history bloat from sequential rail taps; preserves shareable URLs |
| **Placeholder tab interaction** | Bottom-sheet ("जल्द आ रहा है") instead of disabled / inert | More honest UX than dead taps; tells the user explicitly what's happening |
| **Lockfile / package manager** | `npm` (default) | No reason to prefer pnpm/yarn for a POC |
| **TypeScript strictness** | `strict: true` in `tsconfig.json` | Standard for any new TS project |
| **Manual QA checklist scope** | Functional + Compliance (safety filter / Hindi rendering / freshness) + UI guideline (mobile viewport, touch targets ≥44px, contrast ≥4.5, no horizontal scroll, font fallback) | User asked for "issues, compliance misses, UI guideline misses" — this is the operationalization |

---

## Approval gate

Reviewing this with you before moving to **Phase 3 — Task list** and **Phase 4 — Build**. Please flag any:

- Tech stack rows in §6 you want re-debated
- Ranking weights in §5 you want adjusted (they're tunable)
- Open assumptions in §9 you want me to firm up before I start building
- UX direction in §7 you want re-shaped

Otherwise I'll proceed to write the Phase 3 task list (one row per task in the SQL `todos` table, grouped under milestones M1–M12) and start scaffolding M1.
