# CLAUDE.md: Wardrobe (working name)

AI wardrobe stylist for Indian closets. Users digitise their clothes and get outfit
suggestions for real occasions (college, office, interviews, haldi/mehendi/sangeet, Durga
Puja, Diwali, …). It tracks each item's real-life state (laundry, istriwala, lent) and avoids
repeats. Mobile-first installable PWA; Play Store (TWA) later. Users: Indian college students
and young professionals, any gender.

- Full brief: [docs/BRIEF.md](docs/BRIEF.md). Agreed changes, data model refinements, engine
  design and slice list: [docs/PLAN.md](docs/PLAN.md) (**PLAN wins over BRIEF**).
- Dashboard/Docker setup: [docs/SETUP.md](docs/SETUP.md).

## Current status

**Phase 1: slice 1 done (2026-11-25). Slice 2 done LOCALLY (2026-12-05, pushed 2026-12-11);
its deploy steps are still open (below). Slices 3 (closet), 4 (bulk add), 5 (outfit engine)
and 6 (Today) done and verified locally (2026-12-15); slice 7 (Plan) done 2026-12-21;
slice 8 (hardening) done 2026-12-29. Phase 1 code is complete; what's left is the owner's
deploy (below) and the post-deploy checklist at the end of this section. Extras after
Phase 1 (2026-12-31, overnight session with the owner's blanket OK): see "After Phase 1".**

History fix (2026-12-31, owner's OK): slice 6's commit had slice 5's message; reworded with
`git filter-branch --msg-filter` (tree hash checked identical) and force-pushed with a lease.
Slice 6 is now `54602e2`; the old tips are on the LOCAL branch `backup/before-reword`.

GitHub: https://github.com/Agniva-Mallick/wardrobe-app (`origin`, `main` tracks `origin/main`).
Hosted Supabase project: ref `wglleuorlfycunodqoxn` (https://wglleuorlfycunodqoxn.supabase.co),
Mumbai, email sign-in OFF. The owner has its publishable key (needed for Cloudflare).

Slice 2 (local): migrations (schema, CHECKs, composite FKs, RLS, private `closet` bucket,
sign-up trigger, `log_wear()` + once-per-day fix, explicit grants), 74 pgTAP assertions,
local stack without Google, dev magic-link sign-in (DEV builds only), generated DB types,
auth/onboarding/profile UI. Details in git history (`feat(slice-2)` commits).

Slice 3 done (closet), verified on the local stack with headless Chrome (27/27 end-to-end
checks + 5/5 service-worker checks, scripts were scratch files, not committed):

- Domain (pure TS): taxonomy (6 slots, 50 subcategories with defaults, `panjabi` alias),
  21 colours + CIELAB/CIEDE2000 matching, patterns, fabrics, statuses, automatic item names.
- Photo pipeline on the phone (`src/lib/photos/`): EXIF-aware decode → 800px WebP q0.75 +
  256px thumb (JPEG fallback) → colour detection (border = background, centre-weighted
  k-means in Lab). Verified: a photo with GPS + Orientation 6 is stored upright with **no
  EXIF at all**.
- Storage: immutable versioned paths `{uid}/{itemId}-{v}.webp`; upload first, then insert;
  replace photo = new paths + old files deleted; delete = files removed, row archived.
- Signed URLs batched (a 6-item grid = 1 request) and reused until 5 min before expiry;
  service worker caches photos with the token stripped: a reload with new tokens downloads
  **0** photos (checked against the storage server's request log); sign-out clears the cache.
- UI: closet grid (3 columns) + search + slot/status chips + style/colour filters in the URL,
  add (camera / gallery / no photo, background tip, "Save and add another"), tagging form
  (type + colour required, defaults pre-filled, "Fine-tune" section), item detail (one-tap
  status, lent-to name, favourite, facts, edit, delete with confirmation), edit + replace
  photo.
- **Average bytes per item: ~70 KB** (full 800px ≈ 57 KB + thumb ≈ 10.5 KB; 5 real photos,
  33–136 KB each, originals 0.5–15 MB). 100 items ≈ 6.6 MB of the 1 GB storage; a 100-item
  grid ≈ 1 MB of thumbnails, downloaded once. Busy textures (zari sari close-up) are the
  largest. Processing took 0.1–0.3 s per photo in desktop Chrome (phones will be slower).
- Tests: 114 Vitest (domain, photos, filters, draft, closet pages), 74 pgTAP. Bundle
  196 KB gzip.

Open from slice 2 (owner steps, in order; do these before or alongside slice 4):

1. ~~Hosted DB~~ **DONE 2026-12-31**: CLI logged in and linked; all 9 migrations (up to
   `…_unlog_wear.sql`) pushed; `migration list --remote` shows local = remote. Next schema
   change: `npm run db:push:prod -- --dry-run`, then `-- --yes` (see Gotchas: IPv6).
2. Google OAuth client (SETUP.md §4) → paste ID/secret into the hosted dashboard (§3.3) and
   into local `supabase/.env` → `db:stop`/`db:start` → test "Continue with Google" locally.
3. Cloudflare Pages (SETUP.md §5): `VITE_SUPABASE_URL=https://wglleuorlfycunodqoxn.supabase.co`,
   publishable key, `NODE_VERSION=24` → then Supabase URL config (§3.4) and Google JS origin.
4. On the phone: install the PWA, sign in, onboarding, add an item with the camera; two-account
   RLS check on the deployed app; check `_headers` and photo caching in DevTools; check that
   the camera photo is upright and the colours are sensible; iPhone: confirm JPEG fallback.

Slice 4 done (bulk add, `/closet/bulk`), verified in headless Chrome with 21 files (20 real
photo variants + 1 fake .jpg): 11/11 checks with workers, 9/9 with workers disabled.

- Pick up to 60 photos → processed in a pool of **2 Web Workers** (`photo.worker.ts`, own
  chunk, 3.9 KB gzip, precached) → one card per photo (type, colours; optional fields
  folded into "More details") → "Save & next" saves in the background (2 uploads at a time)
  and shows the next card at once. Failed saves: Retry/Skip on the summary.
- Fallbacks: a photo the worker can't decode is retried on the main thread; workers that are
  unsupported or crash are dropped for the rest of the batch; an unreadable file gets a
  "Tag without the photo" card.
- Carry-forward: type + fine-tune values (and which of them the user changed); not colours,
  pattern, fabric, name, favourite or occasions. Measured: **35 taps for 21 items** (3 for the
  first of a kind, 1 for each next one when the colours are right).
- Main-thread blocking while 21 photos were processed, CPU throttled 6× (≈ mid-range phone):
  **515 ms with workers vs 2,368 ms without**; longest freeze 180 vs 342 ms. Unthrottled
  desktop: 0 vs 19 ms. Later cards were ready with no wait (≤ 50 ms).
- Protection: full-screen route (no bottom nav), Exit asks when photos aren't saved,
  `beforeunload` prompt, pull-to-refresh off; after a reload the page lists the unsaved file
  names (sessionStorage). Checked: reload → prompt → "1 of 3 saved. Not saved: …".
- Tests: 136 Vitest (task queue, worker pool with fake workers, reducer, carry-forward,
  bulk page incl. failed save + retry). Bundle 201 KB gzip + 3.9 KB gzip worker chunk.

Slice 5 done (outfit engine, `src/engine/`, pure TS; demo closets), 111 engine tests:

- `suggestOutfits(input)`: hard filters → item scores, best 8 per slot → templates
  (`separates` = top + bottom + shoes, `one_piece` = set/saree/dress + shoes) → pairing rules
  → optional layer/accessory only if the score rises ≥ 0.01 → outfit score (colour harmony,
  formality, weather/fabric, freshness, preference, occasion colours; weighted mean) →
  greedy 3 sharing ≤ 1 piece, each with its own main piece → 1–3 reasons + `features` for
  `suggestion_events`. Everything tunable is in `config.ts` / `occasionRules.ts` (21 occasions).
- Relaxation: repeat → formality ±1 → style families → weather, then earlier steps are
  re-tightened if not needed; the note comes from the engine ("Not enough fresh tops for
  college, so here's one you wore yesterday."). Status/archived/gym list/pairing: never.
  `missing` text when nothing works ("No clean footwear for college.").
- Seeded: jitter = mulberry32(seed + hash(outfit key)); Shuffle = new seed + `excludeKeys`
  (shown main pieces rank 0.9×). `summariseWeather(hourly, occasion.hours)` for slice 6.
- `toEngineItem(row)` (structural `ItemRow`, no Supabase import), `localIsoDate()`.
- Speed: 0.1–4 ms per request on the 34-item demo closets (first, cold call ≈ 15 ms).
- Demo closets: menswear-leaning and womenswear-leaning (34 items each, a few worn recently,
  in laundry, at the istriwala, lent, stored). Profile + empty closet: "Load … closet" (ONE
  insert, `is_demo`, "Demo" badge) / "Clear demo items" (hard delete after a confirm; own
  items untouched). Headless Chrome on the local stack: 8/8 checks.
- `npm run engine:demo` prints 7 scenarios × 2 closets + a Shuffle (fixed date and seed), and
  (since 2026-12-31) "Wear it with" for a kurta: its outfit counts per occasion and 3 ideas.
- Tests: 249 Vitest in total. Bundle 205 KB gzip (+4 KB: demo data and panel; the engine
  itself ships with slice 6).

Slice 6 done (Today, `/today` + `/today/log`), headless Chrome on the local stack at 360px:
23/23 checks (+ the slice 5 demo check 8/8 again):

- Weather: `WeatherProvider` (`src/lib/weather/types.ts`) + `openMeteoForecast` (hourly air
  and feels-like temperature, humidity, rain chance for one local day; coordinates rounded to
  2 decimals; HTTP 400 = no forecast for that day → null). The swap point is `weatherProvider`
  in `features/suggestions/api.ts`; the card shows the provider's attribution link. The engine
  gets FEELS-LIKE temps for the occasion's hours; the card shows air temps (+ "feels like" when
  ≥ 2° hotter). 6 s timeout, 1 retry; no forecast = "No forecast right now…" and suggestions
  without weather (checked by blocking Open-Meteo in the browser).
- Today: occasion `<select>` (grouped, in the URL `?occasion=`), weather card, "Logged today"
  line, relaxation note, 3 outfit cards (photo/colour tiles linking to the item, reasons,
  Wore it / Like / Skip), Shuffle (round + 1, shown keys excluded), "Log what I wore",
  laundry card. Empty closet: engine's "Add some clothes…" + demo buttons (loading one fills
  the screen at once).
- The screen is a SNAPSHOT (`useSuggestionScreen`, was `useTodayScreen`): built once all data
  has settled, rebuilt only for a new occasion/Shuffle/visit, so "Wore it" doesn't make the outfit vanish. Seed =
  hash(date|occasion) + round, so a revisit shows the same screen.
- `suggestion_events`: one insert of up to 3 rows per new screen (shared `request_id`, rank,
  score, features, weather, `engine_version`, `source: 'today'`; action defaults to `shown`).
  Logged once per screen per day (`shownLog.ts`, localStorage, cleared on sign-out): a reload
  inserted nothing new (checked). Like/Skip/Wore it update `action` + `acted_at`; un-Like
  sets `shown` + null. **Outfits with a demo item are not logged** (decided: training data
  must be real clothes).
- Wore it → `log_wear()` (optimistic counters/`last_worn_on`) → "Logged for today" + wash
  prompt for due WASHABLE pieces → "Send to laundry" (bulk `usePatchItems`, resets the wash
  counter). "Log what I wore" (`/today/log`): clean items by slot, Today/Yesterday, occasion.
- Laundry card: "Back from wash" (all ticked, untick what's still out) → `needsIroning` types
  to `at_ironing`, the rest to `clean`; "Back from istri" → `clean`.
- Engine change found in the browser: **no shorts when it's cold** (`weather.coldAvoidHard`,
  a weather rule, so relaxed last, with its own note).
- UI fix found in the browser: `Button`/`ButtonLink` got `size` (`md`/`sm`) and `danger` /
  `danger-ghost` variants; className overrides like `px-3` never applied (see Gotchas). The
  item page's ghost "Delete" was grey instead of red because of it.
- Tests: 279 Vitest (forecast parsing, Today helpers, shown-log de-duplication, Today page:
  3 logged rows, relaxation note, `log_wear` call + `worn` update + wash prompt, Like/Skip,
  demo outfits not logged, Shuffle = new request, no forecast, laundry split; log page).
  No migrations (pgTAP unchanged, 74). Bundle **220 KB gzip** (+15 KB: engine + Today).

Slice 7 done (Plan, `/plan` + `/plan/new`), headless Chrome on the local stack at 360px:
16/16 checks (+ slice 6's Today check 23/23 again):

- Shared code moved to `src/features/suggestions/` (Today and Plan both use it): the screen
  snapshot hook `useSuggestionScreen({ source, today, date, request, reservedItemIds })`,
  `useDayWeather`, history/feedback hooks, shown-log, logging + reactions, `OutfitPieces` /
  `OutfitReasons`, `SkippedOutfit`, `useSuggestionAction`, `WeatherCard`, `OccasionSelect`.
  A screen records `source`, `shownOn` (de-dup day) vs `date` (target) and `weatherKind`.
- Weather: `WeatherProvider.pastDays()` (archive API, rain 0/100 per hour from
  precipitation ≥ 0.1 mm) + `lib/weather/typical.ts` (`typicalSampleRange`: same date in the
  latest full year ± 3 days; `typicalDay`: per-hour means, rain = share of rainy days).
  `useDayWeather`: forecast up to today + 15, else typical (also when a later day's forecast
  is missing; never for today). Card label "Typical weather · not a forecast". Checked live:
  Delhi, 40 days ahead, sangeet hours → 13–16°C, rain 14%, humidity 88%.
- DB (migration `…_plans.sql`): `save_plan(date, occasion, item_ids, title)` → one
  transaction (outfit `planned` + pieces with role = slot + event), refuses no items,
  archived/unknown items, dates before yesterday. `delete_plan(id)` deletes the event and its
  outfit unless a wear log (or another event) uses it. SECURITY INVOKER, anon can't execute.
  pgTAP: 94 (06_plans 17, plus "anon executes no function" and grants).
- `/plan/new?date=&occasion=`: date (today … + 1 year, default tomorrow), occasion, optional
  name; 3 cards with "Save this outfit" / Skip, Shuffle. Saving → `save_plan` → row action
  `liked` → `/plan` with "Plan saved.". Logged as `source 'plan'`, `target_date`, weather kind.
- Plan availability: items in the wash/at the istriwala count as clean when the event is
  ≥ 3 days ahead (`engineItemsFor`, `LAUNDRY_TURNAROUND_DAYS`); lent/stored never.
- `/plan`: upcoming plans (event_date ≥ today, soonest first; one request with embedded
  `outfits(outfit_items)`), pieces with warnings ("In laundry" < 3 days ahead, "Lent to …",
  "Stored", "Deleted from closet") + "1 piece may not be ready in time.", Delete with
  confirm (optimistic).
- Reserved items: Today passes pieces of plans from today to today + 2 (×0.6); a new plan
  passes pieces of other plans within ± 2 days. Today shows "Planned: …" cards at the top
  with Wore it → `log_wear(p_outfit_id)`; shown as worn after a reload when all its pieces
  are logged today.
- Fix found while formatting: `brand-300`/`brand-900` were used (slice 6 cards) but never
  defined, so those borders/text had no colour. Tokens added (see Gotchas).
- Tests: 298 Vitest (typical weather, archive parsing, plan helpers, laundry availability,
  plan rows in `suggestion_events`, Plan list/delete/empty, new plan + save, typical
  weather on the page, planned-today card, reserved ids passed to the engine). Shared test
  helpers in `src/test/suggestionTables.ts`. Bundle **224 KB gzip** (+4 KB).

Slice 8 done (hardening), checked on the PRODUCTION build (`npm run preview`, service worker
on) in headless Chrome at 360px: 12/12 checks; Lighthouse (mobile) 100/100/100/100 on
sign-in, privacy, Today, Closet, New plan and Profile; Chrome reports no installability
errors:

- Code splitting: every page behind sign-in is `lazyPage(() => import(…), 'Name')`
  (`src/app/lazyPage.ts`, named exports kept); tab pages suspend inside `AppLayout` (bottom
  nav stays), full-screen pages at the top. Library chunks via rolldown `codeSplitting.groups`
  (`react`, `supabase`, `vendor`; icons left automatic): their hashes don't change between
  app builds (checked), so an update re-downloads only app chunks. First load (sign-in):
  **224 → 167 KB gzip** (index 10.5 + vendor 18 + supabase 56 + react 82); pages are
  1–9 KB chunks. The sign-in page loads no page chunk (checked).
- `zod` → `zod/mini` (3 small schemas): 81 KB → 18 KB minified.
- `ErrorBoundary` + `PageError` ("This page couldn't open" + Reload) around routes, keyed by
  path inside the layout: a crash or a chunk that fails to download no longer blanks the
  app. Checked by aborting `PlanPage-*.js`; the tab bar keeps working.
- Offline: a never-opened tab still opens (all 56 files precached; queries pause offline, so
  data areas show their skeleton). Precache duplicates removed (`includeAssets` +
  `includeManifestIcons: false`; 63 → 56 entries).
- Privacy page `/privacy` (public, lazy), linked from sign-in and Profile: what is stored,
  who sees it, photos (re-encoded, no AI services), what leaves the phone (Open-Meteo:
  rounded coordinates, city search text), on-device data, deletion. `brand.contactEmail`
  (null) adds the "email us to delete everything" line once set.
- Profile "Your closet" stats (`statsData.ts`, pure + tests; `ClosetStats.tsx`): items per
  slot, worn in the last 30 days, most worn, not worn in 60 days (never-worn items count
  from the day they were added), lent out (to whom). Placeholder while the closet loads
  (Lighthouse found a 0.23 layout shift on a direct load; now 0.014).
- `public/robots.txt` (SEO 91 → 100: the SPA fallback served HTML as robots.txt).
- "Plan saved." no longer reappears after a reload (state copied, then cleared from history).
- Supabase CLI 3.4 → **3.8.0** (`config.jsonc` loads, same containers, same generated types,
  pgTAP 94 pass). `npm audit fix`: `cross-spawn` 7.0.6 → 7.1.2 (a new CRITICAL Windows
  command-injection advisory, via ESLint/workbox-build, dev only); back to the 4 accepted
  moderate ones.
- Tests: 306 Vitest (+ lazyPage real behaviour and chunk failure, closet stats, privacy route,
  profile stats). `src/test/setup.ts` (Vitest `setupFiles`) replaces `lazyPage` with a
  preloading stand-in so page tests render synchronously.

After the deploy (owner steps above first), in order:

1. Phone checks (step 4 above) + Lighthouse on the real `pages.dev` URL (real network).
2. Content-Security-Policy: generated into `dist/_headers` at build time and tested locally
   with `wrangler pages dev` (see "After Phase 1"). On the deployed site: DevTools → Network →
   the document's response has `content-security-policy` naming the hosted Supabase URL;
   Console shows no "Refused to …" while signing in with Google, on Today (photos, weather),
   Plan, bulk add.
3. Set `brand.contactEmail` (an address the owner is happy to publish) before sharing the
   app; Google consent screen: privacy policy link `https://<pages>.pages.dev/privacy`,
   then Audience → Publish app (SETUP.md §4.7).
4. On the phone: Profile → Delete account with a throwaway Google account (checks
   `delete_account()` on the HOSTED database; locally it passed, see "After Phase 1").
5. Then Phase 2: the PLAN section is written (docs/PLAN.md "Phase 2 plan", a DRAFT that needs
   the owner's OK; measured models, decisions, slices P2-1 to P2-4). First step: measure the
   models on the owner's phone (`tools/ml-spike/README.md`, USB port forwarding, ~10 min).

### After Phase 1 (2026-12-31)

- **Linux build check** (what Cloudflare Pages will run): `git archive HEAD` into a `node:24`
  container → `npm ci` (44 s) → `npm run build` passes; the lockfile has the Linux binaries
  (rolldown, Tailwind oxide, lightningcss, Supabase CLI), and the library chunk hashes are the
  same as the Windows build.
- **Delete account** (Profile → Delete account → type DELETE): the app lists and deletes the
  user's photo files through the Storage API (100 per request, progress shown), then calls
  `delete_account()` (migration `…_delete_account.sql`, SECURITY DEFINER, no arguments,
  deletes `auth.uid()` from `auth.users`; every table cascades). The function refuses while
  any of the user's photos remain, so a failed run never orphans files; running it again
  finishes the job. Then signs out locally (fallback when offline: clears the stored session
  and caches by hand) and the sign-in page says "Your account and everything in it has been
  deleted." once. Privacy page updated. No Edge Function, no service-role key.
  pgTAP 07_delete_account (13): refuses with photos, deletes every row, other user untouched,
  refuses without a user. Headless Chrome on the local stack: 12/12 (files gone from storage,
  download 4xx, B untouched, session gone, notice once).
- **CI** (`.github/workflows/ci.yml`, GitHub Actions, free for public repos): on every push to
  `main` and every PR, job `app` = `npm ci` + `npm run check` + `npm run build` (placeholder
  Supabase values), job `database` = local stack from scratch + `db:test` + "generated types
  match the migrations" (`db:types` + `git diff --exit-code`). README has the badge. Checked
  first in a Linux `node:24` container: `npm run check` passes there too.
- **Wear history with undo** (`/today/history`, "Wear history" under "Log what I wore" on
  Today): the last 60 days of wear logs by day ("Today", "Yesterday", "Mon, 28 Dec"), pieces
  in slot order linking to the item, occasion label; "Remove" → inline confirm →
  `unlog_wear()` (migration `…_unlog_wear.sql`, SECURITY INVOKER): the log goes, each piece's
  wear and wash counts −1 (never below 0), `last_worn_on` falls back to the latest remaining
  log, and a suggestion marked "worn" that day with only those pieces is "shown" again (a
  mis-tap isn't a training positive). Today's card stops saying "Logged for today"
  (`forgetWornActions` in the shown-log). Not optimistic: a failed undo keeps the card and says
  why. pgTAP 08_unlog_wear (18). Headless Chrome: 9/9 (Wore it → history → Remove → every
  item's counts exactly as before, suggestion "shown", Today card reset). Known limits (in
  the migration): no wash history, so an old wear lowers today's wash count; demo items'
  made-up "last worn" becomes empty after an undo.
- **Phase 2 spike** (`tools/ml-spike/`, own package.json, not built or linted): browser
  harness (transformers.js 4.4 + onnxruntime-web 1.31, WASM) + 32 checked Commons photos
  (`photos.json`, licences kept, files not committed). Tagging over all 50 types:
  Marqo-FashionSigLIP int8 26/32 top-1 (30/32 top-3, 343 ms per photo on 4 laptop threads)
  vs OpenAI CLIP B/32 16/32; 4-bit Marqo same accuracy but 2× slower on WASM. Background:
  U²-Netp (4.4 MB, 440–990 ms) beats MODNet (portrait model). Results, exclusions (licences) and
  the proposed design are in PLAN's "Phase 2 plan".
- **Share outfit** (Today's cards, new-plan candidates, saved plans): "Share" draws the outfit
  on the phone as one 1080×1350 JPEG (title, date, a tile per piece with its name, "Styled
  with Wardrobe") and opens the share sheet (`navigator.share` with the file); without file
  sharing (most desktops) the picture is downloaded with a note. Full 800px photos via the
  signed-URL cache, colour tiles for pieces without a photo (or when a photo fails). If the
  browser refuses because the tap is too old (photos took a while), the button becomes "Send
  picture" for one more tap. Pure layout in `collageData.ts` (tested), drawing in
  `outfitCollage.ts`, own 4 KB gzip chunk. Also: photo tiles in the app and the picture got
  a faint outline (white clothes vanished on white cards). Privacy page: shared pictures are
  made on the phone and go only where the user sends them. Headless Chrome: 9/9 (JPEG handed
  to the share sheet with the right name/title/caption, 1080×1350, plan + candidate sharing,
  download fallback, outline present, no console errors).
- **Content-Security-Policy** (`src/lib/csp.ts` + a Vite plugin): the build writes it into
  the `/*` block of `dist/_headers`: own origin for scripts, Supabase (HTTPS + realtime
  socket) and the 3 Open-Meteo APIs for connections, Supabase + data:/blob: for images,
  `frame-ancestors 'none'`, `object-src 'none'`. Tested on the production build served by
  `wrangler pages dev` (applies `_headers` like Pages): 11/11, every screen incl. the service
  worker, Share and bulk add's Web Workers, zero violations.
- **Fix: closet photos broke once the service worker took over** (found by the CSP run; same
  failure without CSP): the photo route's cache-key function used `URL`, imported in
  vite.config.ts, which the config bundler renamed to `URL$1` in sw.js → ReferenceError in
  the worker → every photo `net::ERR_FAILED` from the second visit on. Now plain string
  operations; `scripts/check-sw.mjs` runs after every build (also on Cloudflare) and fails if
  sw.js contains a renamed name. Checked: photos load under the worker, cache keys have no
  token, a reload with re-signed URLs downloads 0 photos.
- **Wear it with** (item page, under the facts; from the earlier feature-ideas list): "Goes into 29
  outfits from your closet", occasion chips with a count each ("College 29", "Office 24"),
  up to 3 outfits built around the piece (the piece itself isn't repeated in the cards; each
  idea pairs it with a different partner: other bottoms for a shirt, other tops for jeans),
  "Other outfits" / "Start over". Occasion in the URL (`?with=office`, kept on Back); it opens
  on one of the item's own occasion tags, else the usual day, else the occasion with the most
  outfits. Engine: `suggestOutfits({ anchorItemId })` (templates that have a place for the
  piece; a layer or accessory is always worn; no optional layer around an anchor) and
  `outfitCountsWith()` (`src/engine/unlocks.ts`: strict rules, no weather, colours at least
  "fair" (`unlocks.minHarmony` 0.6), distinct outfits over all occasions, stops at 99). Speed on
  the 34-item demo closets: ≤ 3.1 ms per item for the counts. Every chip gives at least one
  outfit on both demo closets (checked for all 68 items). The page chunk is 4.5 KB gzip; the
  engine chunk is shared with Today/Plan; first load unchanged. A piece that is away says so
  under its photo ("In laundry", "Lent to Riya"; Plan's `pieceWarning`). Headless Chrome: 13/13
  (counts, chips, distinct bottoms, every bottom in the wash and still used, `?with=` + Back,
  Other outfits, a sherwani given `?with=college` falls back to Sangeet, nothing logged, no
  console errors). This is the groundwork for Phase 3 gap analysis (the same counting with a
  made-up item).
- Engine 1.1.0 (logged in `engine_version`): accessories are checked against the pairing rules
  too (they used to be added unchecked), and a belt never goes with a kurta, sherwani, set,
  saree, lehenga, pyjama, churidar, dhoti, track pants or joggers (found in the browser: "Brown
  leather belt" with a sherwani).
- **Download my data** (Profile, under Privacy): one JSON file (`wardrobe-data-YYYY-MM-DD.json`)
  with the profile, every item (deleted ones too), wear logs + pieces, outfits + pieces, plans
  and suggestion rows. Made on the phone from plain RLS reads (`src/features/profile/exportData.ts`),
  1000 rows per request in primary-key order; one failed read fails the whole export (no half
  file). Photos aren't inside (items name their paths). `downloadFile()` moved to
  `src/lib/download.ts` (Share uses it too). Privacy page: "Getting a copy". Headless Chrome:
  7/7 (file named after the day, every table, counts equal to the database with 1,005
  suggestion rows = 2 pages, a second user's demo closet absent, no console errors; 75 ms).
- **Fix: a new page opens at the top** (`src/app/ScrollToTop.tsx`, in AppRoutes): following a
  piece from "Wear it with" to another item page kept the scroll position (1189 px down; found
  by a browser check). Only a new PATH scrolls (occasion chips change `?with=` and stay put),
  Back/Forward is left to the browser. The item page is keyed by id, so an open delete
  confirmation or a shuffle doesn't carry over to the next item. Headless Chrome: 5/5.
- Lighthouse (mobile, production build): item page with "Wear it with" (two URLs) and Profile
  with "Download my data" 100/100/100/100. The first run found two accessibility misses on the
  chips (fixed): a faded count on the teal "picked" chip (3.7:1 contrast) and an accessible name
  ("College, 29 outfits") that didn't contain the visible text ("College 29"); now
  "College 29 outfits".
- **Phase 3 research** (docs only): PLAN "Phase 3 notes: gap analysis" measures the obvious
  prototype (add a made-up item, count with `outfitCountsWith`) on the demo closets. It's fast
  (0.4–0.6 ms per candidate). Raw counts rank stoles and shawls first, suggest a palazzo to a
  menswear closet, and tie every neutral colour. The notes end with 4 open questions for the
  owner. Nothing built.
- Tests: 380 Vitest, 125 pgTAP.

## Hard constraints

- **₹0 budget.** Free tiers only. Never add anything that needs a credit card or costs
  money without asking the owner first.
- **No Vercel** (Hobby plan forbids commercial use). Hosting is **Cloudflare Pages**.
- **No paid APIs.** No phone OTP/SMS. Google sign-in only.
- **User photos never go to free-tier LLM/AI APIs** (they may train on or human-review
  inputs). Prefer on-device open-source models (Phase 2).
- **EXIF stripping:** every photo is re-encoded through canvas before upload (removes GPS).
- **RLS on every table**, users see only their own rows. The service-role/secret key never
  appears in frontend code or any `VITE_*` variable. Never commit real keys (`.env.local`,
  `supabase/.env` are gitignored; commit `*.example` files).
- **Open-Meteo's free API is non-commercial.** Switch weather provider (behind
  `WeatherProvider`) before monetising. Its data needs an attribution line in the UI.
- **No scraping** for shopping features (Phase 3: affiliate APIs only).
- Scripts must be cross-platform: npm scripts run in `cmd.exe` on Windows (no `rm -rf`,
  no inline `VAR=x cmd`, no bash-only syntax).

## Stack (installed versions)

React 19.3 · React Router 8.5 (declarative `<BrowserRouter>/<Routes>`, not framework mode) ·
TypeScript 6.0 (strict + `noUncheckedIndexedAccess`) · Vite 8.3 · Tailwind 4.3 (CSS-first
config in `src/styles/index.css`, no tailwind.config.js) · vite-plugin-pwa 2.0 · TanStack
Query 5 · zod 4 · lucide-react 1.x · Vitest 5.1 (+ jsdom, Testing Library) · ESLint 10 +
typescript-eslint 8 (`strictTypeChecked`) + react-hooks 7 · Prettier 3 (+ Tailwind class
sorting) · Node 24 (`.nvmrc`) · supabase-js 2.119 · Supabase CLI 3.8 (devDependency; run
via npm scripts or `npx supabase`) · tsx 4 (runs `engine:demo`). Postgres 17 locally.

## Commands

| Command                           | What it does                                                      |
| --------------------------------- | ----------------------------------------------------------------- |
| `npm run dev`                     | Dev server at http://localhost:5173 (no service worker)           |
| `npm run build`                   | Typecheck + build to `dist/` (`sw.js`, CSP in `_headers`) + check |
| `npm run preview`                 | Serve `dist/` at http://localhost:4173 (test PWA/install here)    |
| `npm run check`                   | typecheck + lint + format check + tests (run before committing)   |
| `npm run typecheck` / `lint`      | `tsc -b` / `eslint .`                                             |
| `npm run format` / `format:check` | Prettier write / check                                            |
| `npm test` / `npm run test:watch` | Vitest once / watch                                               |
| `npm run icons`                   | Regenerate PWA icons from `public/icon.svg` (commit the PNGs)     |
| `npm run db:start` / `db:stop`    | Start/stop the local Supabase stack (Docker must be running)      |
| `npm run db:status`               | Local URLs and keys (API, Studio, publishable key)                |
| `npm run db:reset`                | Recreate the LOCAL database from `supabase/migrations/`           |
| `npm run db:test`                 | pgTAP tests in `supabase/tests/` against the LOCAL database       |
| `npm run db:types`                | Regenerate `src/lib/supabase/database.types.ts` from LOCAL        |
| `npm run db:push:prod -- --yes`   | Apply new migrations to the HOSTED (production) project           |
| `npm run engine:demo`             | Print engine suggestions for the demo closets (no DB needed)      |

### Dev workflow (agreed)

1. Start Docker Desktop → `npm run db:start` (API http://127.0.0.1:54321, Studio
   http://127.0.0.1:54323). Open the app at **http://localhost:5173** (not 127.0.0.1).
2. Build and test against the **local** stack only. Schema change: `npx supabase migration
new <name>` → edit SQL → `npm run db:reset` → `npm run db:test` → `npm run db:types`.
3. End of slice: `npm run check` + `npm run db:test` → commit → `npm run db:push:prod -- --yes` →
   `git push` → Cloudflare Pages deploys `main`.
4. **Never develop against hosted Supabase.** CLI 3.x commands are LOCAL by default and only
   touch production with `--remote`; never run `db reset --remote` (wipes production).
5. When done: `npm run db:stop`, quit Docker Desktop.

Env files: root `.env.local` = Vite's `VITE_*` values (public; local API URL + publishable
key). `supabase/.env` = CLI secrets for `config.jsonc` (Google Client ID/secret). Both
gitignored; `.env.example` and `supabase/.env.example` are the templates. Keep secrets out of
root `.env*` files: Vite reads those.

## Architecture and folder rules

```
src/
  app/          routes (lazy pages), providers, layout, bottom nav, brand.ts, update prompt,
                error boundary + error/loading pages
  features/     one folder per area: auth, today, closet, plan, profile, legal (privacy)
                (pages, guards, TanStack Query hooks in api.ts); suggestions/ = what Today
                and Plan share (screen snapshot, weather, logging, card parts)
  components/ui shared presentational components (Button, PageHeader, EmptyState, …)
  hooks/        shared React hooks (useDebouncedValue)
  domain/       pure TS vocabulary: occasions, categories, colours (+ CIELAB maths), item
                attributes, automatic item names, seeded random (mulberry32)
  engine/       pure TS outfit engine: config, occasion rules, filters, scoring, reasons,
                suggest() (+ anchor item), unlocks (outfits per item); demo/ = demo
                closets + `engine:demo` script
  lib/          adapters: env.ts, supabase/ (client, generated types), weather/ (geocoder,
                forecast + archive, typical weather; WeatherProvider),
                photos/ (processing, colour detection, PhotoStore, signed-URL cache),
                csp.ts (Content-Security-Policy, used by vite.config.ts at build time)
  test/         fakes (session, profile, item, query builder), supabaseMock, renderApp,
                suggestionTables (Today/Plan table router), setup.ts (preloads lazy pages)
  styles/       index.css (Tailwind + design tokens)
supabase/       config.jsonc, migrations/, tests/database/ (pgTAP), seed.sql (empty)
docs/           BRIEF.md, PLAN.md, SETUP.md
scripts/        check-sw.mjs (runs after every build)
tools/ml-spike/ Phase 2 model spike (standalone: own package.json, ESLint-ignored, not built)
```

- Routes: public (`/sign-in`, `/auth/callback`, `/privacy`) → `RequireAuth` (`/onboarding`) →
  `RequireProfile` (the four tabs). Onboarding is complete when the profile has a name and a
  city.
- Tests that render routes use `renderApp()` from `src/test/` (it can preload `profile` and
  `items`) and must `vi.mock('@/lib/supabase/client', …)` (`createSupabaseMock()` +
  `fakeQuery()` for closet pages); no test talks to a network.

- **`src/engine` and `src/domain` are pure TypeScript**: no React, Supabase, TanStack,
  lucide, or imports from `app/ features/ components/ lib/` (ESLint `no-restricted-imports`
  enforces it). `domain` may not import `engine`. All engine weights/thresholds live in
  config files.
- External services sit behind interfaces in `src/lib/` (`PhotoStore`, `WeatherProvider`)
  so providers can be swapped without touching the UI.
- Supabase client is only created in `src/lib/supabase/`; features talk to data through
  TanStack Query hooks.
- Routes are defined in `src/app/AppRoutes.tsx` (separate from `<BrowserRouter>` so tests can
  use `<MemoryRouter>`).

## Conventions

- Imports use the `@/` alias (`@/features/closet/ClosetPage`). Named exports, one component
  per file, PascalCase component files.
- Tailwind only, mobile-first. Use `brand-*` tokens for the accent colour. Tap targets
  ≥ 44px. Respect safe areas (`env(safe-area-inset-*)`). Icons get `aria-hidden` and a
  visible text label.
- Tests: `*.test.ts(x)` next to the code. Default environment is Node; component tests start
  with `// @vitest-environment jsdom` and call `afterEach(cleanup)`.
- `vite.config.ts` / `pwa-assets.config.ts` import local TS with the `.ts` extension (Vite
  8's future native config loader requires it).
- Rename the app: `src/app/brand.ts`, `<title>` in `index.html`, Google consent screen.
- Git: commit at the end of each slice (smaller commits fine), message like
  `feat(slice-N): …`. Branch `main`.

## Working with the owner

- BTech CSE student; strong in JS/Node and Python ML (XGBoost), newer to React/TS. Will
  discuss this project in placement interviews: **explain every non-obvious decision in
  1–2 lines** (in replies, code comments where useful, and the decisions log below).
- **One slice per session.** At the end of each slice: run `npm run check`, start the dev
  server, give exact click-by-click verification steps, commit, then **update "Current
  status" above with what's done and the next slice's checklist**, so the owner can
  `/clear` and start fresh.
- If something in the brief or plan looks like a bad idea, say so before building it.
- Keep README.md current (setup + deploy steps a new contributor could follow).
- Windows + VS Code; Git Bash and PowerShell both available.

## Decisions log

- **PWA `registerType: 'prompt'`**: an update never auto-reloads (would lose bulk-add
  progress); `UpdatePrompt` toast lets the user reload. No service worker in `npm run dev`.
- **TanStack `refetchOnWindowFocus: false`**: on phones every app switch is a "focus";
  refetching wastes mobile data and free-tier egress.
- **Type-checked ESLint (`strictTypeChecked`)**: catches floating promises and unsafe `any`
  from Supabase/JSON early.
- **Icons generated once from `public/icon.svg`** and committed (no image tooling in the
  Cloudflare build).
- **`.gitattributes` forces LF**: Windows Git + Prettier otherwise fight over line endings.
- **`npm audit`: 4 moderate** (glob/minimatch via `workbox-build`). Build-time only, never
  shipped to users; the only "fix" downgrades vite-plugin-pwa. Accepted; recheck later.
  Anything with a non-breaking fix (`npm audit fix`, e.g. cross-spawn in slice 8) is applied.
- **Composite foreign keys on child tables** (`(item_id, user_id) → items(id, user_id)`): the
  database itself refuses links to another user's rows, so every RLS policy stays
  `user_id = (select auth.uid())`.
- **`(select auth.uid())` in policies**: evaluated once per query, not once per row.
- **Wear dates are `date` (`last_worn_on`, `worn_on`)**, not timestamps: "worn 2 days ago"
  must not shift at midnight UTC.
- **`suggestion_events` is append-only for clients**: column-level grant allows updating only
  `action`/`acted_at`; no deletes. Protects the future training data.
- **`log_wear()` is SECURITY INVOKER**: runs as the caller, so RLS applies inside it; one
  transaction for the log + counters.
- **anon has no table privileges at all** (revoked), on top of RLS.
- **PKCE OAuth flow**: tokens never appear in the URL/history; Google returns a one-time code.
- **Sign out is `scope: 'local'`** (this device only) and clears the TanStack cache.
- **Local stack trimmed** (realtime, S3, vector, edge runtime, analytics off) to fit in
  WSL's memory cap; the mail catcher (Mailpit) is on for dev sign-in. The CLI suggested an
  experimental "lighter stack"; not adopted (stable over experimental).
- **Explicit grants per table** (`revoke all` from `authenticated`, then grant exactly what
  RLS needs): privileges don't depend on the platform's "expose new tables" default, and
  clients lose TRUNCATE (which ignores RLS). `05_privileges.test.sql` fails for any new table
  without its own grant block.
- **`log_wear()` locks the item rows (`FOR UPDATE`, id order) before "already logged
  today?"**: the check alone misses a concurrent double tap's uncommitted rows; id order
  avoids deadlocks. Returns `wear_log_id = null` when nothing new was logged.
- **Local Google sign-in off by default**: `supabase/.env` turns it on with
  `SUPABASE_AUTH_EXTERNAL_GOOGLE_ENABLED=true` (the CLI maps `SUPABASE_<PATH>` env vars onto
  config.jsonc). An unset `env()` otherwise left Google "enabled" with a placeholder ID.
- **Dev sign-in = email magic link, local only**: rendered only when `import.meta.env.DEV`
  (dead code in production builds); email is enabled only in config.jsonc (local); the hosted
  project has email off. Magic link (not password) so it uses the same PKCE `/auth/callback`
  path as Google.
- **Photo paths are immutable** (`{uid}/{itemId}-{random}.webp`): replacing a photo writes
  new files and deletes the old ones, so a cached photo can never be stale and the service
  worker can cache cache-first for a year.
- **Upload first, then insert the row** (item id generated on the client so it can name the
  files); on a failed insert the uploaded files are deleted. Delete does the reverse: files
  first, then archive the row, so "Deleted" is never shown while the photo still exists.
- **Signed URLs: batched + reused, SW cache key without the token**: a re-signed URL is a
  cache hit, not a new download from the 5 GB/month egress. `<img crossOrigin="anonymous">`
  so production (cross-origin) responses aren't opaque and can be cached.
- **Colour maths lives in `domain/` (CIELAB + CIEDE2000)**, detection in `lib/photos/`:
  distances match what people see, unlike RGB. A colour common on the border AND in the centre
  is not background (garments that touch the frame edges). Gold is manual-only.
- **Display names are derived, not stored** ("Navy cotton kurta"): fixing a colour fixes the
  name; only a user-typed name is saved.
- **The whole closet is one query** (80–100 rows ≈ a few KB): filters, search and the detail
  page work from the cache. Filters live in the URL; the search box text is local state
  (an input controlled by the URL drops fast keystrokes; found by the headless run).
- **Status changes are optimistic; on failure the closet is refetched**, not rolled back to a
  snapshot (a rollback could undo a second tap made meanwhile). Going to the laundry resets
  `wears_since_wash`. Footwear/accessories store `wears_before_wash = 50` (never washed).
- **Tagging defaults**: picking a type pre-fills style/formality/warmth/wash count, but never
  overwrites fields the user changed (edit treats saved values as changed).
- **Bulk add processes photos in 2 Web Workers** (pool, one job each), not in one: two decoded
  12 MP photos (~48 MB each) is the memory ceiling we accept on low-end phones; more would
  risk the tab being killed. Measured gain at 6× CPU throttle: 78% less main-thread blocking.
- **Each bulk item is saved on "Save & next"** (in the background, 2 at a time), not at the
  end: an interruption loses at most the untagged photos. The batch itself isn't persisted
  (photos would need IndexedDB); after a reload the page names the unsaved files instead.
- **Bulk add is a full-screen route outside the tab layout**: `useBlocker` needs a data router
  (we use declarative `<BrowserRouter>`), so the bottom nav is simply not there.
- **The worker pool takes its worker factory and main-thread fallback as parameters**: the
  pool logic (reuse, fallback, dispose) is unit-tested with fake workers in Node.
- **Engine = rules + weighted scores, not ML (yet)**: explainable reasons, works from item 1,
  and every shown outfit logs its `features`, which become the XGBoost ranker's training data.
- **Complementary/analogous colours use the artist's (RYB) wheel** from config; CIEDE2000
  only decides "same colour". In CIELAB hue angles red and green are only ~100° apart.
- **Relax, then re-tighten**: after relaxing in the agreed order, each earlier rule is
  restored if outfits still exist. So no rule is broken for nothing, and every remaining
  relaxation is needed by every outfit (the note is true for each).
- **Pairing rules are hard and never relaxed** (`config.pairing`: kurta + shorts, saree +
  sports shoes, what each layer may go over): a score can't express "blazer over a saree".
- **Shoes and accessories: no style filter, ±1 formality slack**, off-style shoes score 0.6×:
  juttis suit a wedding, sneakers with a kurta are normal at college.
- **Interview = western formals first**, range 3–4 (5 is wedding wear); ethnic via relaxation.
  Target users interview on campus and at companies.
- **Diversity: each suggestion has its own top/one-piece** (not the same dress with other
  shoes); Shuffle never repeats an outfit and ranks already-shown main pieces 0.9×.
- **Jitter from hash(seed + outfit key)**, not from a shared RNG stream: results don't depend
  on the order items arrive in, and the same seed always gives the same suggestions.
- **No "first outing" reason; "Dressed right for …" only for dressy occasions**: in a new
  closet everything is unworn, and "right for college" says nothing. Reasons rank by
  weight × score × priority.
- **The engine declares the row shape it reads (`ItemRow`)** instead of importing Supabase
  types: engine/domain stay pure, and a real row matches structurally.
- **Demo items are hard-deleted, not archived**: they aren't the user's clothes, and every
  load/clear would leave 34 archived rows. Their wear-log rows go with them (FK cascade).
- **Today is a snapshot, not a live view**: the engine runs when the data has settled and
  again only for a new occasion/Shuffle/visit. A live view would replace the outfit you just
  tapped "Wore it" on (its items' `last_worn_on` changes). Empty results do follow the closet.
- **Wait for weather/history/likes before the first run** (forecast timeout 6 s): a screen
  that changed a second later would be logged twice and confuse the user.
- **Same day + occasion + round = same seed**, and `shownLog` remembers logged screens per day
  in localStorage: switching tabs or reopening the app doesn't add duplicate `shown` rows.
- **Outfits with demo items are not logged**: training data must describe real clothes and
  real choices; demo items are deleted later anyway.
- **The engine gets feels-like temperatures; the card shows air temperature**: humid 33°C
  feels like 40°C, which is what decides silk vs cotton; people know the air number.
- **Forecast coordinates rounded to 2 decimals (~1 km)**: the profile holds a city centre
  anyway; identical URLs for a city, nothing more precise than needed leaves the phone.
- **No shorts when it's cold** (`coldAvoidHard`): a sweater over shorts at 12°C showed up in
  the browser check. A weather rule, so it is relaxed last and explained.
- **Wash prompt only for washable slots**: footwear/accessories store a placeholder limit of
  50 and are never "due for a wash", whatever the database computes.
- **Button `size`/`variant` props instead of className overrides**: Tailwind orders its CSS
  by utility, not by class order, so `px-3` next to the built-in `px-5` silently loses.
- **`save_plan()` in SQL, not 3 client inserts**: outfit + pieces + event in one transaction;
  a dropped connection can't leave an orphan outfit. SECURITY INVOKER, so RLS still applies.
- **`delete_plan()` keeps a worn outfit**: a wear log pointing at it is history; deleting the
  plan shouldn't rewrite what you wore.
- **Typical weather = same date ± 3 days in the latest full year**: one day of history is
  noise (it rained that evening or didn't); 7 samples give a fair "chance of rain". Older
  years only when last year's window isn't in the archive yet. Labelled "not a forecast".
- **Forecast up to today + 15, typical after** (Open-Meteo forecasts 16 days); a missing
  forecast for a later day falls back to typical, today never does ("no forecast right now"
  is more honest than last year's numbers).
- **Laundry counts as back 3+ days ahead in Plan**: a plan for next week shouldn't skip the
  kurta that's in today's wash; lent/stored never count (we can't know when they return).
- **Reserved = penalty (×0.6), not exclusion**: a small closet may need that piece; ranking
  it lower keeps Saturday's sangeet kurta out of Thursday's top pick without empty screens.
- **Plan suggestions update live with date/occasion** (no "Suggest" button), like Today's
  occasion picker; each change is a new logged screen, de-duplicated per day like Today's.
  Half-typed or out-of-range dates are ignored.
- **One screen hook for Today and Plan** (`useSuggestionScreen`): same snapshot, seed and
  logging rules; the shown-log is keyed by the day it was shown, the signature includes
  source + target date so a plan and Today never collide.
- **Lazy pages, eager shell**: sign-in, the auth callback, guards and the layout are in the
  first chunk; everything else loads on first open. The service worker still precaches all
  chunks after the first visit, so the gain is a faster first screen (less JS to parse on a
  cheap phone), not fewer bytes overall.
- **Named library chunks** (`react`, `supabase`, `vendor`): libraries change rarely, so their
  file hashes survive app releases and phones don't re-download ~155 KB gzip per update.
- **`zod/mini`**: the same schemas as functions (`z.optional(z.string())`) let the bundler
  drop unused validators; the classic method API ships everything (~60 KB minified).
- **Supabase realtime not stubbed**: supabase-js always bundles it (~14 KB gzip, unused);
  aliasing it to a stub would depend on library internals and break silently on upgrade.
- **Error boundary keyed by path**: a crashed page stays contained to that page; switching
  tabs remounts the boundary. The fallback offers Reload (a new deploy replaces chunk files).
- **Tests preload lazy pages** (setup file mock) instead of every test waiting for a
  Suspense fallback; the real `lazyPage` has its own test (fallback, then page; a failed
  chunk shows the error screen).
- **Privacy page lists only what the app really does** and is public (the Play Store and
  Google consent screen need a URL); keep it in step with new data flows.
- **Stats from the cached closet, no new query**: `wear_count`/`last_worn_on` are already kept
  by `log_wear()`; "forgotten" counts never-worn items from the day they were added.
- **CSP generated at build time from VITE_SUPABASE_URL** (`src/lib/csp.ts`, plugin in
  vite.config.ts → `dist/_headers`): the policy names the Supabase project, which differs
  between local, CI and production, so a hand-written line would be wrong somewhere. No
  inline scripts (none in index.html), `'unsafe-inline'` for styles only (React `style`).
  **A new external service must be added to `src/lib/csp.ts`** or the browser blocks it.
- **Runtime-caching functions use only their arguments** (`scripts/check-sw.mjs` after
  every build): vite-plugin-pwa copies them into sw.js as source text, where the config's
  imports don't exist.
- **Delete account = a SQL function, not an Edge Function**: `delete_account()` is SECURITY
  DEFINER with no arguments and deletes only `auth.uid()`, so there's no service-role key to
  store anywhere and the local stack (no Edge runtime) can test it. Google Play requires
  in-app deletion for apps with sign-up.
- **Photos first, enforced by the database**: storage rows aren't linked to the user and
  can't be deleted with SQL (Storage's `protect_delete` trigger; the files live outside
  Postgres), so the function refuses while photos remain. A crash halfway leaves a retryable
  account, never orphaned photos of a deleted one.
- **Type DELETE to confirm**: the only action with no undo gets friction a tap can't give.
- **Undo rebuilds `last_worn_on` from the remaining logs** instead of storing the old value in
  every log: in the app every date comes from a log, so it's exact without a new column; the
  suggestion row is matched by date + "all its pieces were in the log" (overlap alone could
  revert a second outfit worn the same day with the same shoes).
- **Share = a picture made on the phone, not a link**: a link would need public pages for
  private closets; a JPEG works in every chat app, offline, and nothing is uploaded. 4:5 so
  WhatsApp/Instagram show it uncropped; the date is written out ("Sat, 9 Jan") because the
  picture is often seen a day later. Web Share needs a recent tap, so a slow picture gets a
  second "Send picture" tap instead of failing.
- **CI runs the database too**: migrations are applied from scratch and pgTAP runs on every
  push, and a stale `database.types.ts` fails the build, so "works on my machine" can't hide
  a migration that only applies on top of an old local database.
- **"Wear it with" uses the whole closet and no weather**: it answers "what goes with this
  piece", not "what can I wear now" (Today does that). Laundry, istriwala and lent items count
  (they come back); deleted ones don't. Counting uses the strict rules (no relaxing), so a
  number never includes a rule broken to fill a screen.
- **"Wear it with" is not logged to `suggestion_events`**: browsing ideas for one piece isn't
  a choice of what to wear; mixed into the training data it would teach the ranker that every
  outfit with that piece was "shown and ignored".
- **An anchor changes diversity, not scoring**: each idea pairs the piece with a different
  partner (the first other main piece), otherwise the top 3 for a shirt were one pair of
  trousers with three pairs of shoes. Same scores, same reasons, same seed rules as Today.
- **Counts stop at 99 and only colours that go together count**: a jacket in a 100-item closet
  would mean thousands of combinations on a phone for a number nobody needs; a clash (red +
  mustard) isn't an outfit anyone would wear, so it doesn't make a piece look more useful.
- **Scroll to the top on a new path, not on every navigation**: `<BrowserRouter>` has no
  scroll restoration (that needs a data router); a query change (`?with=`, `?occasion=`) is the
  same page, and on Back the browser already returns to where you were.
- **Data export on the phone, not a server function**: the same RLS-protected selects the app
  already makes, so there's no new endpoint, key or permission to get wrong, and it can only
  ever contain the caller's rows. Paged by primary key because the API caps a response at 1000
  rows (`suggestion_events` grows by 3 per screen). JSON, not CSV: nested arrays (colours,
  item ids, features) survive as they are. India's DPDP Act gives users the right to a summary
  of their data; this is the simple way to honour it.

## Gotchas

- Local Google OAuth callback: `http://127.0.0.1:54321/auth/v1/callback` (must be in the
  Google client's redirect URIs). Local Google sign-in needs `skip_nonce_check: true` (set).
- **Supabase CLI 3.x differs from most docs online:** config is `supabase/config.jsonc` (not
  `config.toml`); `env()` values come from **`supabase/.env`** or the shell (the CLI's own
  error text says so; older docs say root `.env`); commands are local by default and need
  `--remote` for the hosted project; type generation is `gen types --lang typescript` (no
  `--local` flag).
- **Never run `supabase config push`**: it copies config.jsonc auth settings (email sign-in
  ON, local URLs) to production. Production auth is configured in the dashboard only.
- **Run npm scripts from PowerShell** (or any shell whose cwd is `D:\`, uppercase). From Git
  Bash with a lowercase `d:\` cwd, Vitest loads twice and every suite fails with "failed to
  find the current suite".
- Hosted changes (`db push --remote`) need `--yes` or an exported `SUPABASE_YES`; preview
  with `-- --dry-run` first.
- Docker Desktop is a per-user install under `%LOCALAPPDATA%\Programs\DockerDesktop\`
  (data on `D:\DockerData`). Check `docker info` before `db:start`; it is often closed.
- `db:types` prints "Generated TypeScript is unformatted" on stderr: ignore it (the file is
  Prettier/ESLint-ignored).
- Dev magic link: open Mailpit and click the link **in the same browser** as the form (the
  PKCE verifier is in that browser's localStorage). Mailpit: http://127.0.0.1:54324.
- `@types/react` 19.3 deprecates `FormEvent`; use `SubmitEvent<HTMLFormElement>`.
- JS bundle: 94 KB gzip after slice 1, 182 KB after slice 2, 196 KB after slice 3, 201 KB
  after slice 4, 205 KB after slice 5, 220 KB after slice 6, 224 KB after slice 7 (one
  chunk); slice 8 split it: **first load 167 KB gzip** (react 82, supabase 56, vendor 18,
  app shell 10.5) + 1–9 KB per page + the 3.9 KB photo worker. Measure what's inside with a
  sourcemap build (`npx vite build --sourcemap --outDir <tmp>`).
- Supabase free projects pause after 7 days idle; free tier: 500 MB DB, 1 GB storage,
  5 GB egress/month.
- **`db push` says "IPv6 is not supported on your current network"**: the direct DB host is
  IPv6-only; the CLI uses the IPv4 pooler only if `supabase link` saved
  `supabase/.temp/pooler-url`. A link made while the project was paused or `COMING_UP`
  doesn't save it: wait for `ACTIVE_HEALTHY` (`npx supabase projects list`), link again.
  CLI 3.8 needs no DB password for push ("Initialising login role…").
- iPhone Safari may not encode WebP from canvas: `canvas.toBlob('image/webp')` silently
  returns a PNG there, so `encodeWithFallback` checks `blob.type` and re-encodes as JPEG.
- Colour detection is best-effort: a small, off-centre garment on a large plain background
  (e.g. a dress on white paper) can come out as the background colour. The user fixes it
  with one tap; background removal is Phase 2.
- Testing Library flushes React updates between `userEvent` keystrokes, so jsdom tests can't
  catch "typing too fast" bugs; check text inputs in a real browser.
- After `user.upload(...)` the photo is still being processed (FileReader is async): wait
  with `findBy…`, not `getBy…`. In bulk add the card heading appears before the form; wait
  for the "Save & next" button (`waitForCard` in `BulkAddPage.test.tsx`).
- `erasableSyntaxOnly` is on: no constructor parameter properties (`constructor(private x)`),
  no enums; declare fields explicitly.
- Puppeteer: a page's Web Workers are in `page.workers()`, not `browser.targets()`.
- Supabase image transformations are paid → thumbnails are made on the client.
- `engine:demo` runs `tsx --tsconfig tsconfig.app.json`: the root tsconfig only has project
  references, so without the flag tsx doesn't see the `@/` path alias.
- **Tailwind: a className can't override a utility for the same property** (`px-3` vs a
  built-in `px-5`, `text-red-700` vs `text-stone-700`): the stylesheet order decides, not the
  order in `class`. Add a prop to the component (`Button size="sm"`, `variant="danger"`).
- jsdom has no `window.scrollTo`: `src/test/setup.ts` stubs it (tests that check scrolling
  replace the stub, see `ScrollToTop.test.tsx`).
- React Router renders navigations in a transition: right after a link click the URL has
  changed but the old page is still on screen. Browser scripts must wait for the new page's
  heading, not for `location.pathname`.
- In `npm run dev` the forecast is requested twice per page load (React StrictMode mounts
  twice; TanStack cancels the first request, shown as `ERR_ABORTED`). Production: once.
- `as const` config objects make values literal types: a boolean switch needs
  `true as boolean`, or ESLint reports "unnecessary conditional" where it's read.
- PowerShell 5.1 splits a native command's argument at embedded double quotes, so
  `git commit -m @'…"Save & next"…'@` fails. Write the message to a file and `git commit -F`.
- **A Tailwind colour class whose token doesn't exist does nothing, silently** (`brand-300`
  before slice 7). Tell-tale: Prettier's class sorting moves unknown classes to the FRONT of
  the list. Brand shades defined: 50, 100, 300, 600, 700, 800, 900 (`src/styles/index.css`).
- Text styled with `uppercase` comes back uppercased from `innerText` in browser scripts
  ("TYPICAL WEATHER"); compare case-insensitively.
- **Windows file names are case-insensitive**: `closetStats.ts` next to `ClosetStats.tsx`
  makes TypeScript resolve `./ClosetStats` to the wrong file. Pure helpers are `*Data.ts`
  (`statsData.ts`, `planData.ts`, `todayData.ts`).
- Lazy routes: a page test that queries right after `renderApp()` relies on
  `src/test/setup.ts` (preloaded pages). New lazy pages must go through `lazyPage()` or
  their tests will see the loading skeleton first.
- `vite preview` serves `dist/` but ignores `_headers` (Cloudflare-only). To test headers
  locally: `npm run build`, then in any folder `npx wrangler@4 pages dev <repo>/dist --port
8788 --ip 127.0.0.1` (set `WRANGLER_SEND_METRICS=false` first; no Cloudflare login needed).
- **vite-plugin-pwa serialises `runtimeCaching` functions with `toString()`**: the config is
  bundled first, so an imported name used inside them is renamed (`URL` → `URL$1`) and the
  copy throws in the service worker. Symptom: photos fine in `npm run dev` and on the first
  visit, then `net::ERR_FAILED` once the worker controls the page. Caught by the CSP check
  (2026-12-31; the earlier production checks only used demo items, which have no photos).
- Offline, TanStack Query PAUSES queries (`networkMode: 'online'`) instead of failing them:
  a page shows its loading skeleton, not its error message, until the connection is back.
- The production build has no dev sign-in. Browser scripts against `npm run preview` create
  a local user with a password (local auth admin API) and put the session in localStorage
  under `sb-127-auth-token`.
- Supabase CLI ≥ 3.8 prints `db:start` status as JSON, including the local keys; don't paste
  that output anywhere public (they are the well-known local demo keys, still).
- `storage.objects` rows can't be deleted with SQL ("Use the Storage API instead", trigger
  `storage.protect_delete`). pgTAP tests that need it: `set local storage.allow_delete_query
= 'true'`. The Storage API deletes the row AND the file.
- The first `db:reset` after a CLI upgrade can take ~10 minutes (new images are pulled
  before the database is recreated); `docker ps -a` shows auth/storage "Exited" meanwhile.
  Wait for it instead of starting another reset.
