# Manual QA Checklist — ShareChat Trending Tags POC

This checklist complements the automated Vitest unit tests. The automated tests cover
the pure-function logic (ranking math, dedup, safety blocklist, template fallback).
This document covers the things that only a human can verify on a real browser at
375×812: rendering, layout, interactions, Hindi typography, freshness, and
compliance with the requirements explicitly stated in the brief.

Run order: `npm install` → `npm run dev` → open http://localhost:3000 in DevTools
device mode at **iPhone X (375×812)** → walk every checkbox below.

Mark each item:
- ✅ pass
- ❌ fail (note what broke and the fix)
- ➖ N/A (note why)

---

## A — Functional (must pass before demo)

### A.1 — Cold start & basic loading
- [ ] `npm install` completes without errors
- [ ] `npm run dev` starts cleanly, prints the local URL
- [ ] `http://localhost:3000/` returns HTTP 200 within ~10 seconds on first load
- [ ] No unhandled errors appear in the browser console on initial page load
- [ ] No `404` for any static asset (fonts, favicons, JS chunks)

### A.2 — Feed (`/`)
- [ ] Top app bar renders: logo dot + "ट्रेंडिंग" title + "अभी" / "X मिनट पहले" pill
- [ ] At least **10 trend cards** appear (target is 12)
- [ ] Rank #1 card is visually distinguished as a hero (larger, gradient accent bar)
- [ ] Cards #2–#N are compact and consistent
- [ ] Every card shows: rank, heat badge, tag text, Hindi description, category pill, source count
- [ ] Long Hindi descriptions are clamped to 2 lines (no card grows uncontrollably tall)
- [ ] Tag text preserves casing — Roman-origin tags stay Roman (`#StrangerThings5`), Hindi-origin tags stay Devanagari
- [ ] Bottom navigation is always visible (sticky)

### A.3 — Detail (`/tag/[slug]`)
- [ ] Tapping any trend card navigates to `/tag/[slug]` (URL changes correctly)
- [ ] Back button (top-left) returns to `/` with scroll position preserved
- [ ] Detail header: tag, heat, category, source count, "X मिनट पहले अपडेट" meta
- [ ] "क्या हो रहा है?" summary card shows a 2–3 sentence Hindi paragraph
- [ ] "सोर्स ब्रेकडाउन" section shows at least one chip per source contributing to this trend (e.g., "गूगल ट्रेंड्स +0.34")
- [ ] "अन्य ट्रेंड्स" horizontal rail renders all top trends as scrollable chips
- [ ] The rail's currently-active chip has a coral ring and is centered on mount
- [ ] Tapping a chip in the rail updates the URL to that slug AND swaps the content (header / summary / posts) — without growing the back history
- [ ] Tapping the currently-active chip is a no-op
- [ ] Two mock posts ("संबंधित पोस्ट्स") appear, each with avatar + username + Hindi caption + like/share/comment counts
- [ ] Every mock post has a clearly visible **"डेमो"** badge (saffron pill, top right of post header)
- [ ] "डेमो डेटा" label appears next to "संबंधित पोस्ट्स" header

### A.4 — Deep linking
- [ ] Direct navigation to `http://localhost:3000/tag/<valid-slug>` works (page renders without going through `/`)
- [ ] Direct navigation to `http://localhost:3000/tag/does-not-exist` shows the "ट्रेंड नहीं मिला" 404 page with a working "वापस ट्रेंडिंग पर" link

### A.5 — API endpoints
- [ ] `GET /api/trending` returns HTTP 200
- [ ] Response has `trends` array with length ≥ 10
- [ ] Every trend has: `slug`, `tag_text`, `description_hi`, `category`, `category_hi`, `heat`, `sources`, `source_breakdown`, `cultural_importance`, `last_refreshed_at`, `rendered_with_fallback`
- [ ] Every `description_hi` is non-empty and contains Devanagari characters (`[\u0900-\u097f]`)
- [ ] Response has `cached_at`, `ttl_seconds: 600`, `degraded_sources` (array), `any_fallback` (boolean)
- [ ] `GET /api/trending?refresh=1` bypasses the cache: `cached_at` timestamp is fresher than the cached call
- [ ] `GET /api/trending/<valid-slug>` returns the trend + `summary_hi` + `posts` (length 2), each post has `is_demo: true`
- [ ] `GET /api/trending/does-not-exist` returns 404 with a Hindi error message

### A.6 — Freshness
- [ ] Two consecutive `/api/trending` calls within 10 minutes return the same `cached_at` (cache is being hit)
- [ ] A `?refresh=1` call returns a newer `cached_at` than the cached version
- [ ] Tapping the freshness pill on the feed triggers a refresh (the pill briefly shows "रीफ्रेश हो रहा है…" with a spinning icon)
- [ ] After refresh completes, the pill shows "अभी"

---

## B — Compliance (against the brief)

### B.1 — Hindi rendering
- [ ] All descriptions render in Devanagari without mojibake (no `α` or replacement-char artifacts in the browser; terminals will mis-display but browsers should be correct)
- [ ] At least one trend in the wild output contains a Devanagari **conjunct** (e.g., `क्र` in `#क्रिकेट`), and it renders without breaking
- [ ] Category labels everywhere are in Hindi (e.g., "क्रिकेट", "ख़बरें", "त्योहार"), not in English
- [ ] Source attribution labels are in Hindi (e.g., "गूगल ट्रेंड्स", "यूट्यूब", "न्यूज़", "रेडिट")
- [ ] All navigation labels are in Hindi (होम, खोज, एक्सप्लोर, सूचनाएँ, प्रोफ़ाइल)
- [ ] All error/empty/not-found states use Hindi copy

### B.2 — Source freshness (must NOT be hardcoded)
- [ ] Stopping and restarting `npm run dev` and re-hitting `/api/trending` returns a fresh `last_refreshed_at` timestamp (proves no build-time hardcoding)
- [ ] Different runs of `?refresh=1` produce different (or evolving) trend lists when source feeds have updated
- [ ] The response does NOT contain a known fixed list of canonical tags across multiple runs (the lineup should drift with the news cycle)

### B.3 — Degradation honesty
- [ ] When at least one source fails, `degraded_sources` is non-empty in the API response
- [ ] When at least one source is degraded, the feed UI shows a small warning banner under the app bar with the count
- [ ] When no Gemini key is set, the feed shows "टेम्प्लेट मोड" pills on cards and the detail page shows "टेम्प्लेट सारांश" label
- [ ] No source is silently mocked — every result has an honest `source` value matching one of the four real sources or `gemini`

### B.4 — Safety / sensitive content
- [ ] No profanity (English or Hindi) appears in any trend or description in 5+ refresh cycles
- [ ] No tag containing communal slurs is present
- [ ] No NSFW tag is present
- [ ] Politically critical headlines (e.g., opposition criticism, policy criticism) **are** present — the brief explicitly allows these as "difficult but real trends"
- [ ] Manual test: a forced profanity input string is filtered by the unit tests (see `tests/safety.test.ts`)

### B.5 — Mock content labeling
- [ ] Every mock ShareChat-style post on the detail page has a visible "डेमो" badge
- [ ] The "संबंधित पोस्ट्स" section has a "डेमो डेटा" label adjacent to the heading
- [ ] APPROACH.md explicitly documents mock posts as labeled demo content
- [ ] No mock post is presented as if it were a real ShareChat post

### B.6 — Placeholder UI honesty
- [ ] Bottom nav placeholder tabs (खोज, एक्सप्लोर, सूचनाएँ, प्रोफ़ाइल) render at ~60% opacity
- [ ] Each placeholder tab has a visible "जल्द" pill badge in the top-right corner of its icon
- [ ] Tapping any placeholder tab opens a bottom sheet ("यह सुविधा जल्द आ रही है") — it does NOT navigate
- [ ] The bottom sheet has a single "ठीक है" button to dismiss

---

## C — UI guidelines (mobile design quality)

### C.1 — Viewport & layout
- [ ] At 375×812 (iPhone X) the feed scrolls vertically with NO horizontal scroll
- [ ] At 360×800 (small Android) the feed scrolls vertically with NO horizontal scroll
- [ ] At 414×896 (iPhone XR) the layout still feels right (cards aren't stretched too wide)
- [ ] The top app bar stays sticky during scroll
- [ ] The bottom navigation stays sticky during scroll
- [ ] No content is hidden behind the sticky bottom nav (last card has enough bottom padding to be fully readable)
- [ ] Safe-area-inset padding is respected on iOS-shaped viewports (the bottom nav doesn't cover home indicator content)

### C.2 — Touch targets
- [ ] Every trend card is fully tappable (the whole card area is the link, not just the title)
- [ ] Bottom nav tabs are each at least 44×44 px
- [ ] The back chevron on the detail page is at least 44×44 px
- [ ] The trend-rail chips are at least 44 px tall and have visible spacing between them
- [ ] No two interactive elements overlap

### C.3 — Typography
- [ ] Devanagari text uses Noto Sans Devanagari (or browser's appropriate fallback) — visible in DevTools → Computed → font-family
- [ ] Latin text uses Inter (or browser fallback) — visible in DevTools
- [ ] Line-height for Hindi descriptions is comfortable (≥ 1.55, ideally 1.6 — verify the descriptions don't feel cramped)
- [ ] Heading hierarchy is clear: tag text ≫ description ≫ meta strip in size + weight
- [ ] Numbers in heat badges and post stats use tabular-nums (digits stay aligned)

### C.4 — Color contrast (WCAG AA 4.5:1 minimum for body text)
- [ ] Heading text on background: contrast ratio ≥ 4.5:1 (use Chrome DevTools color picker)
- [ ] Muted-foreground text on background: ≥ 4.5:1
- [ ] Heat badges remain readable across all heat ranges (high/med/low)
- [ ] Coral active-tab indicator is distinguishable for color-blind users (also has the underline)

### C.5 — Interactions & feedback
- [ ] Tapping a trend card produces a subtle scale-down (Framer Motion `whileTap`)
- [ ] Tapping a placeholder tab produces a 250ms slide-up bottom sheet
- [ ] The bottom sheet has a backdrop fade
- [ ] Trend-rail chips scroll smoothly with scroll-snap (no jitter)
- [ ] Active chip auto-centers when the page loads
- [ ] Switching trends via the rail produces a smooth content swap (no page flash)
- [ ] Back navigation animates appropriately

### C.6 — Empty / error / loading states
- [ ] First-load skeleton appears for ~1 second before content (Suspense fallback works)
- [ ] 404 page on a non-existent tag slug renders with friendly Hindi copy and a "वापस" link
- [ ] Global 404 (e.g., `/random-path`) renders with friendly Hindi copy
- [ ] Disconnecting from the internet and refreshing produces a graceful error state, not a crash

### C.7 — Accessibility (POC-acceptable)
- [ ] `<html lang="hi">` is set
- [ ] Devanagari elements use `lang="hi"` attribute (helps screen readers select Hindi voice)
- [ ] Placeholder tabs include `aria-label` indicating "preview, coming soon"
- [ ] Decorative icons use `aria-hidden`
- [ ] Tab order via keyboard moves through cards in visual order
- [ ] Focus rings are visible (coral) on focus-visible

---

## D — Code quality

- [ ] `npx tsc --noEmit` exits 0 (no TypeScript errors)
- [ ] `npm run lint` exits 0 (no ESLint errors)
- [ ] `npm test` exits 0 (all 69 unit tests pass)
- [ ] No `console.error` or `console.warn` in the browser console on normal load (server-side warnings about source degradation are OK)
- [ ] No secrets committed to the repo (`.env.local` is gitignored; only `.env.example` exists)
- [ ] No `TODO` / `FIXME` comments that mask known broken behavior in production paths

---

## Run results
<!-- Fill in after running through each section -->

| Section | Pass | Fail | N/A | Notes |
|---|---|---|---|---|
| A Functional | / | / | / |  |
| B Compliance | / | / | / |  |
| C UI Guidelines | / | / | / |  |
| D Code Quality | / | / | / |  |

**Date run:**
**Run by:**
**Build version:** package.json `version` field
**Gemini configured:** yes / no
**Notable issues:**
