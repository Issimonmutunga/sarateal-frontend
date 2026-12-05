# Sarateal Frontend

React/Vite frontend for Sarateal, an open-source farmer market access and food supply intelligence platform.

## STMOI opportunity engine

The frontend implements the **Spatiotemporal Market Opportunity Index (STMOI)** methodology
client-side. Per market–product cell it computes two separate scores:

- **Opportunity (O)** — weighted renormalized sum of evidence-backed components: supply–demand
  imbalance, price trend/level/volatility, spatial accessibility (underserved reach), seasonal
  + weather suitability, and competition. Only components with real evidence (confidence ≥ 0.05)
  participate.
- **Confidence (C)** — weighted sum over all five components of per-component confidence
  `f(N, R, Q, S, D)` (count ≥ 3 real points, recency, plausibility/quality, spatial spread,
  contributor diversity).

The two scores are combined **only** through the 2×2 entry-signal rule (strong entry / promising /
avoid / insufficient data). No blended score, no simulated or imputed records: empty data shows as
low confidence, never as a filled-in guess.

## Local-first data (IndexedDB via Dexie)

All observations (supply, demand, price) are stored in the browser in IndexedDB using
**Dexie.js** (`src/lib/db.ts`), with stores: `supplies`, `demands`, `prices`, `locations`
(geocode cache), `weatherCache`, `counties`, `products`, `markets`, `matches`, `settings`,
`matchEvents`.

- Reference data (counties, products, markets) is seeded from the Sarateal API with a 7-day TTL
  (`src/lib/cache.ts`).
- Live signals are TTL-cached: Open-Meteo weather for 3 h and Nominatim/OSM location lookup for
  30 days. Geocoding runs **directly in the browser** against the public Nominatim API (no backend
  geocoding endpoint) — unknown market/place names are resolved client-side and cached in Dexie
  (`src/lib/live.ts`).
- `src/engine/` holds the scoring engine, weights, and entry-signal rules.
- Top opportunity cells (signal = strong entry / promising) auto-persist to the `matches` store and
  can be tracked through their lifecycle (open → contacted → deal → closed) with real outcome notes
  (`src/engine/matches.ts`, `src/components/stmoi/MatchesPanel.tsx`). The matches tab adds status
  roll-ups, sort controls, an O-threshold pruner (dismiss all below a value), and a **match
  advisor** (`src/engine/advice.ts`): status-and-age rules suggest the next concrete step per card
  (follow up a stale open, re-engage a stalled contact, record thin evidence on a promising cell,
  close an agreed deal), and the stats row shows how many active matches need follow-up now.
- Entry forms support both single records and **batch import** — one pipe-delimited line per
  record, e.g. `supply|Bungoma|Maize|2000|kg` (`src/components/stmoi/EntryForms.tsx`).
- The **Opportunity** tab is the map-dominant signature surface: scored market–product locations
  render on a Leaflet map (darkened OpenStreetMap basemap) as crop pins: the **icon** is the crop
  (hand-drawn set in `src/lib/productIcons.ts`), **size** is opportunity, **ring colour** is the
  entry signal and the **ring arc** is confidence (full ring = 100); places closer than ~15 km fan
  out instead of overlapping, and a map key explains the encoding. The same map appears on Home
  next to "Best opportunities right now". Clicking a location opens a detail card with the O/C bars, supply–demand–price
  stats, a live-weather note, the per-component breakdown, and the exact evidence gaps blocking
  action (`src/components/stmoi/OpportunityScreen.tsx`, `src/components/stmoi/OpportunityMap.tsx`).
  Full-text and entry-signal filters drive both map and list, and the scored cells can be exported
  as a CSV report — unscored cells are dropped, rows are deterministic with an `actionable` flag
  and the latest match status per cell (`src/lib/export.ts`, `surfaceCsv`).
- The whole workspace lives in `src/components/stmoi/` (entry forms, map-dominant opportunity
  surface, matches, data & export, live signals).
- **Evidence-gap intelligence** (`src/engine/gaps.ts`): every cell lists exactly what is missing to
  act — per-component record counts against the three-point floor and live-signal blockers — and a
  surface-level **coverage summary** reports how many cells are scored, ready to act, and how many
  evidence gaps remain.
- The **Data & export** tab (`src/lib/export.ts`, `src/components/stmoi/DatasetPanel.tsx`)
  downloads the full local dataset as JSON or **CSV** and restores it again from either format
  (validated schema, deduplicated matches, safe defaults on import, **per-row skip reasons** on CSV
  import). Imports now go through a **preview-first flow**: the file is parsed and summarized
  (counts vs current records, deduplicated match count, row samples, skipped rows) and nothing is
  applied until you confirm. JSON exports are **schema v2** and carry the `matchEvents` lifecycle
  history so time-to-deal analytics survive a round-trip (v1 files still import). A **record
  management** panel lists every stored supply, demand, price and match with one-click deletion
  (`src/components/stmoi/RecordsManager.tsx`). Deletions are recoverable: they move to a capped
  **trash** (`trash` store, `src/lib/trash.ts`) where any record can be restored or purged.
  Explicit controls refresh the reference cache or erase all records. Its `buildDatasetSnapshot()`
  output doubles as the payload boundary for the optional remote-sync step.
- The matches tab can **restore dismissed matches** (with a show/hide dismissed section), alongside
  its status roll-ups, sort controls, and O-threshold pruner. Every status change is recorded as a
  **lifecycle event** (`matchEvents` store) so each card shows its own timeline and the panel can
  compute real **time-to-deal analytics** — deal rate, average O among deals, and median days from
  open to deal (`src/engine/matches.ts`, `src/engine/matchAnalytics.ts`).
- The **Sensitivity** tab exposes the methodology knobs — the five component weights and both
  entry-signal thresholds — as sliders that renormalize to 100%, recompute the surface live, and
  persist per-browser in a Dexie `settings` store (`src/engine/config.ts`,
  `src/components/stmoi/SensitivityPanel.tsx`, `src/lib/db.ts`). Sliders default to the exact
  methodology values; any deviation is flagged as a **what-if** view and never mutates records.
- **Data hygiene** (`src/lib/hygiene.ts`): records flagged as implausible (out-of-range
  price/quantity, unparseable date), **near-duplicates** (same product + market + contributor
  within 7 days), and **unit-coherence conflicts** (one market's price records mixing unit
  families like kg vs tonnes) are surfaced in the record-management panel.
- The **Insights** tab (`src/components/stmoi/InsightsPanel.tsx`, `src/engine/insights.ts`) gives a
  market-intelligence read over the live surface: top-5 opportunities (signal-first ranking, no
  blended O×C scores), a county leaderboard of actionable cells with tracked units and average O,
  evidence-coverage counts, and a match-pipeline funnel with deal rate + median time to deal.
- Matches newer than your last visit to the matches tab show a **"New since last visit"** chip
  (persisted in the `settings` store).
- The interface is minimal and wabi-sabi: muted moss-green background with a faint paper grain,
  warm rice-paper text, flat hairline-edged surfaces with slightly uneven (hand-thrown) corners,
  generous spacing, and one unbleached-cream accent for primary actions. Type, including the
  wordmark, is the **device's own UI font**, Apple-style (San Francisco on iPhone/Mac, Segoe UI
  on Windows, Roboto on Android): semibold, tightly tracked headlines over a regular body. No
  font files are downloaded and no third-party font service sees visitors. Inside the app a sidebar
  and slim top bar (desktop) or a bottom bar (phones) hold navigation. Styles live in
  `src/styles/`: `base.css` owns every token and shared primitive (buttons, chips, forms, tables,
  dialogs, maps); `shell.css` the site/app frame and landing hero; `flows.css`, `explore.css`,
  `records.css`, `pages.css` and `community.css` style their screens using only those tokens.
  Map colours mirror the tokens in `src/lib/mapTheme.ts`. The site is split across real paths
  (no router dependency): `/` landing, `/app` the working STMOI tool, `/about`, `/developers`,
  `/terms`, `/privacy` (`src/App.tsx` resolves `location.pathname` with a `#/app` hash fallback
  for older links).

## What makes it different

The landing page says this in plain words (`DIFFERENCE` in `src/lib/seo.ts`,
`src/components/DifferenceSection.tsx`), next to an illustration of the same
market scored with thin and with solid evidence:

1. **Two scores, never blended.** Opportunity and confidence are computed and
   shown separately; a single rating would hide how much evidence is behind it.
2. **Nothing is made up.** Missing records lower confidence and are listed as
   evidence gaps; they are never imputed.
3. **No database of you.** Records live in the browser. The server has no user
   table and no record store.
4. **Proof without handing data over.** The server signs a record's fingerprint
   and forgets it; anyone can verify the receipt.
5. **Conversations that leave no trace.** Presence-only rooms, hidden numbers,
   end-to-end encrypted private messages.
6. **Rules you can read and change.** Published weights and thresholds with a
   what-if view, open code, open API.

## How-to walk-through and motion

The landing page has a silent, text-only walk-through of the four steps
(`src/components/HowToSection.tsx`, copy in `HOW_TO` in `src/lib/seo.ts`).
Six short lines appear word by word, once, and it rests on the last; the matching step lights up
beside them, and tapping a step or a progress tick jumps to it. It pauses when
off screen, under the pointer, or with its pause button. Each line has a small picture of the
matching app screen, drawn in markup. There is no video or audio, and the same steps are in the prerendered HTML.

Everything that moves lives in `src/styles/motion.css`, loaded last and wrapped
in `prefers-reduced-motion: no-preference`, so asking the device for less
motion gives a still page with nothing hidden: the walk-through then stays on
one line until a step is tapped.

## Works offline, installs like an app

- **Service worker** (`scripts/sw.template.js`, written to `dist/sw.js` by the
  build): after the first visit the app opens with no connection. Pages are
  fetched network-first (a new release is picked up on the next visit) and fall
  back to the cached copy when the network fails or takes longer than 4 s;
  content-hashed files under `/assets/` are served cache-first. Only the site's
  own files are handled: API calls, map tiles, geocoding and the live socket
  are never intercepted or cached. It is registered in production builds only
  (`src/lib/offline.ts`).
- **Install manifest** (`public/manifest.webmanifest`, icons in
  `public/icons/`): "Add to Home screen" opens straight into `/app`.
- **Instant start.** Reference data (counties, products, markets) is written
  from the copy bundled with the app first and refreshed from the API in the
  background (`src/lib/cache.ts`), so the workspace never waits for a sleeping
  API host.
- **Offline notice** (`src/components/OfflineNotice.tsx`) says what still
  works and what comes back on reconnect.

## Production readiness

- **Resilient API client** (`src/lib/api.ts`): every request has a timeout
  (20 s by default, 70 s for things a person is waiting on such as sign-in, to
  cover a cold start). Optional background signals such as weather fail fast
  for 30 s after the server was unreachable instead of stalling scoring.
- **Deterministic scoring.** Record recency is measured against an injectable
  clock (`EngineInput.now`), so the same records and the same moment always
  give the same score, and the tests no longer depend on today's date. A date
  up to two days ahead of the clock (a date-only value read in another
  timezone, a phone set slightly fast) counts as fresh instead of invalid.
- **Error boundary** (`src/components/ErrorBoundary.tsx`): a crash in one
  screen shows a calm message and a reload button, and recognises the
  "new version was deployed while this tab was open" case.
- **Real 404s.** Unknown addresses render a not-found page; on Vercel they are
  served `404.html` with a 404 status (there is no catch-all rewrite).
- **Code splitting.** The workspace, About, Developers and legal pages are
  separate chunks; the landing page ships about a quarter less JavaScript.
- **Security headers** (`vercel.json`): a strict Content-Security-Policy
  (scripts from this origin only), HSTS, `nosniff`, frame denial, a
  referrer policy and a permissions policy. `npm run preview` serves the build
  with the same headers, so a CSP mistake shows up locally. **If you change
  `VITE_API_BASE_URL`, update `connect-src` in `vercel.json` too** —
  `scripts/deploy.test.ts` fails if they drift apart.
- **Accessibility.** Skip-to-content link, labelled landmarks, reduced-motion
  support.
- **CI** (`.github/workflows/ci.yml`): lint, tests, production build and a
  check that every page and the service worker were emitted.

## Trust & community

Records still live only in IndexedDB. Optional phone sign-in adds two things
on top, without any server-side storage:

- **Signed receipts** (`src/lib/receipts.ts`): while signed in, each new or
  corrected record is sent once as canonical JSON to `POST /receipts`. The server
  checks it against reference data and plausibility bounds and returns an Ed25519
  receipt, stored in the Dexie `receipts` table. Records show **Verified**,
  **Edited after signing**, **Not accepted** or **Unverified**; signatures are
  checked in the browser with WebCrypto (server fallback for older browsers).
  JSON backups carry the receipts, so whoever imports a shared dataset can see
  which records are attested and untouched.
- **Live community** (`src/lib/community.ts`, `src/components/community/`):
  county, crop and all-Kenya rooms plus private chats, only with people online
  right now. Nothing is written to IndexedDB; closing the tab clears it. Private
  messages are end-to-end encrypted (per-session ECDH P-256 key, HKDF, AES-GCM
  bound to sender and recipient), with a **safety code** both people can compare
  to rule out interception.

- **People here now** (`src/lib/presence.ts`, `src/components/OnlineNow.tsx`): an anonymous
  count of open tabs (random per-tab id, pinged at most every ~45 s while visible, kept 90 s in
  server memory) plus how many are in the community, with a "Say hello" link. Shown on the landing
  page, in the app sidebar / top bar and on the community screen.

Sign-in lives in `src/lib/session.ts` and `src/components/SignInDialog.tsx`;
account, community name and "sign my records now" are under
**Settings → Account & privacy**.

## Crawlability & AI extraction

- **Prerendered static content**: the production build runs `scripts/prerender.ts` after
  `vite build`, baking the core text of each page into the initial HTML — `dist/index.html`
  (home), `dist/app.html`, `dist/about.html`, `dist/developers.html`, `dist/terms.html` and
  `dist/privacy.html` — so a raw-HTML crawler sees the full page in the first response even if
  interactive widgets are still client-rendered. Vercel's `cleanUrls` serves `/app` from
  `app.html` and so on; anything else gets `404.html`. All copy comes from one source of truth,
  `src/lib/seo.ts`, shared with the React components (hero, features, workspace intro, API
  endpoints) so the static shell and the live app cannot drift.
- **Robots**: `dist/robots.txt` allows all crawlers explicitly, including ClaudeBot, GPTBot,
  OAI-SearchBot, ChatGPT-User, PerplexityBot, Google-Extended, Googlebot, Bingbot and Applebot,
  and points at `sitemap.xml`.
- **Sitemap**: `dist/sitemap.xml` lists `/`, `/app` and `/developers` with
  `https://sarateal.simonmapper.co.ke` as the base (`SITE.url` in `src/lib/seo.ts`; change it
  there if the site moves to another address).
- **Structured data**: schema.org JSON-LD is emitted per page — Organization + WebSite on home,
  SoftwareApplication on `/app`, WebPage on `/developers` — matched only to content that is
  visibly on the page.
- **`llms.txt`**: `dist/llms.txt` is a curated Markdown index (key pages, STMOI methodology, API
  endpoints). Cheap housekeeping; treat it as a hint, not a ranking signal.

## Backend

The frontend connects to the Sarateal API (serving reference data and live weather signals):

```text
https://sarateal.onrender.com
```
Set the API base URL with:

```text
VITE_API_BASE_URL=https://sarateal.onrender.com
```

## Development

```text
npm install
npm run dev
```

Open:

```text
http://localhost:5173
```

## Tests

The scoring engine has a regression suite that exercises the methodology math directly
(2×2 entry-signal rule, component weights, evidence-confidence ramp, recency/plausibility,
weather suitability, seasonality, competition, accessibility, and full surface integration), plus
**data round-trip tests** over the CSV parser (quoted fields, doubled quotes, numeric/boolean
coercion, product-name resolution, skipped rows), **evidence-gap tests** (blocking vs
one-sided gaps, coverage counts, the three-point floor), **configuration tests** (weight
renormalization, sanitization of stored configs, custom entry-signal thresholds), **data
conversion of stored configs, custom entry-signal thresholds), **data
hygiene tests** (plausibility flags, near-duplicate pairing rules), **match lifecycle tests**
(timeline ordering, time-to-deal, median deal durations), **match advisor tests** (status/age
rules, evidence nudges, dismissed/avoid exclusions), **insights tests** (opportunity
ranking, county aggregation, pipeline funnel, coverage, unit-conflict detection), **data-resilience
tests** (v2 snapshot parsing, import summaries, match dedupe, event normalization, trash cap):

```text
npm test              # node:test + tsx, no browser needed
npm run check         # lint + tests + production build, as CI does
```

## Build

```text
npm run build
```

Lint:

```text
npm run lint
```

Preview production build:

```text
npm run preview
```

## Tech stack

```text
React
TypeScript
Vite
CSS
Dexie.js (IndexedDB)
```
## People online on the map

The maps on Home and Opportunities can show roughly where people who are online are. It is off until a person turns it on.

- **On the device** (`src/lib/cells.ts`, `src/lib/whereabouts.ts`): the position is looked up once, with low accuracy, and snapped to a square of the standard web-map tile grid (about 5 km wide, or about 80 km for "my wider region"). Only the square's name (a quadkey) is kept and sent with the normal presence ping. Coordinates are never stored or sent. A new fix only changes the square when it lands clearly outside the old one, so edge wobble does not leak.
- **On the server** (`app/services/presence.py` in the API repo): squares are held in memory for 90 seconds. A square with fewer than five people is merged, a whole family of four at a time, into its parent until it has five; at the coarsest level a quiet square is published as "a few" with no number. Everyone gets the same 30-second snapshot.
- **On the map** (`OpportunityMap.tsx`): each square gets a faint outline and one dot per person. Dot positions come from the square's name (a hash-seeded low-discrepancy pattern), not from where anyone is, so they are the same for everyone and carry no more than the count. Zoomed out, squares are grouped until each is about 64 px wide. The map cannot zoom in past the size of the squares.

This is a combination of known techniques (spatial cloaking with a minimum-count floor, on-device grid snapping, dot-density mapping), not a new one. Known limits: it does not stop someone running many fake clients to fill a square, the server still sees the IP address and the square of each ping, and counts watched over time can reveal arrivals and departures in a quiet square.

The `Permissions-Policy` header in `vercel.json` allows `geolocation=(self)` for this and for the locate button below, and nothing else.

## The main map

The app opens on the opportunities map (`DEFAULT_TAB` in `src/lib/journey.ts`; the welcome steps still come first on a first visit). The map is the page: `OpportunityScreen` adds `is-map-view` to `<html>`, and `shell.css` folds the sidebar to a rail of icons and floats the top bar and the tabs over the map. Measured, the map is about 94% of the view on a desktop and about 92% on a phone; with the default panels open, about 80% of the view is still uncovered map.

- **Small panels** (`explore.css`, "The full map"): a search box with the filters behind one button, three numbers that open into a short list (a pill that opens as a sheet on a phone), and tool buttons bottom right. The list starts open only on screens of 1280 × 760 or more, and then with three rows.
- **Where am I** (`src/lib/myLocation.ts`): the locate button asks the browser for the position and draws a "You" marker, with a dashed line and the straight-line distance to the place that is picked (`src/lib/distance.ts`). The list can be ordered by nearest. The position stays in memory on the device while the map is open: it is never saved and never sent. This is separate from "Show me on the map" above, which is the only thing that shares anything, and only a coarse square.
- A saved "on" choice is picked up on the next visit only when the browser has already granted permission, so nobody gets a permission question they did not ask for.
