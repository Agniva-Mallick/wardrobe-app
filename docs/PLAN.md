# Agreed plan (Phase 1)

Everything agreed after the [brief](BRIEF.md). **Where they differ, this file wins.**
Status of each slice is tracked in [CLAUDE.md](../CLAUDE.md#current-status).

## Changes to the brief (all approved 2026-11-25)

1. **Deploy from slice 2**, not slice 8. Phone testing needs HTTPS (service worker, install
   prompt, OAuth from a non-localhost origin); Cloudflare gives every push a preview URL.
2. **Local Supabase in Docker for all development.** Hosted Supabase is production only and
   is never used for development. RLS has pgTAP tests (`npx supabase test db`); the final
   check is still two real Google accounts on the deployed app. Google sign-in also works
   locally (provider configured in `supabase/config.toml` via `env(...)`, secrets in a
   gitignored env file).
3. **Stay on Supabase Storage.** Cloudflare R2 asks for a payment method even on its free
   tier (re-verify if ever needed) and would need a Worker to sign URLs. Keep the
   `PhotoStore` interface anyway.
4. **Smaller images** (owner's call, real closets are 80–100 items): full image **800px**
   on the longest side, **WebP quality ~0.75**; thumbnail **256px**. JPEG fallback where the
   browser can't encode WebP (Safari). **After slice 3, report the average bytes per item.**
   Measured after slice 3 (2026-12-15): **~70 KB per item** (full ≈ 57 KB + thumb ≈ 10.5 KB).
5. **Signed URLs vs caching:** batch-sign thumbnails, reuse URLs until near expiry (TanStack
   Query), and let the service worker cache images by path with the token stripped, so the
   5 GB/month egress isn't wasted on re-downloads.
6. **Colour detection is best-effort until background removal (Phase 2):** estimate the
   background from border pixels, weight the centre, match in CIELAB space; colour chips are
   one-tap editable; the add screen suggests a plain contrasting background.
7. **"Log what I wore"**: a manual multi-select of closet items, so wear history and wash
   counts stay right on days the user doesn't wear a suggestion.
8. **Repeat avoidance is a hard rule** plus a score penalty: config
   `min_days_between_wears` per category (tops 2, bottoms 1, footwear/accessories 0).
9. **Demo closet = in-app "Load demo closet" button**, not a service-role script. Two presets
   (~30 items each, menswear-leaning and womenswear-leaning), generated colour tiles instead
   of photos, `is_demo` flag and a "Clear demo items" button.
10. **Item delete = archive** (`archived_at`) so wear history and `suggestion_events` stay
    consistent; the photo files are deleted immediately.
11. **Taxonomy additions:** dupatta, stole (layers); joggers/track pants (bottoms); co-ord set
    (sets); flats, sports shoes (footwear); style family **`activewear`** (so gym doesn't
    suggest jeans); "panjabi" as a search alias for kurta.
12. **Occasion config extras:** soft colour customs (haldi → yellow, mehendi → green,
    Ashtami → red/white, Holi → white, interview → navy/grey/white) and a time window for
    weather (sangeet/reception use evening hours).
13. **Laundry return flow:** "back from wash" sends items that need ironing (shirts, kurtas,
    sarees, …; per-subcategory config) to `at_ironing`, others straight to `clean`.
14. **Weather beyond the 16-day forecast:** same dates last year from Open-Meteo's historical
    API, labelled "typical weather". Show Open-Meteo attribution on the weather card.
15. **Empty results → relax rules in a fixed order** (owner's call), and say why in the UI,
    e.g. _"Only 1 clean top, so here's one you wore 2 days ago."_ Engine test required.
    Order (owner's decision, 2026-11-25; wrong weather is worse than slightly wrong
    formality):
    1. repeat rule (`min_days_between_wears`)
    2. formality range widened by ±1
    3. allowed style families widened (e.g. fusion for an ethnic occasion)
    4. weather rules, last (heat/rain exclusions; required layer becomes optional)

    **Never relaxed:** any status other than `clean` (laundry, ironing, lent, stored) and
    archived items. If nothing is left after all steps, show what's missing (e.g. "No clean
    footwear").

16. **App name:** "Wardrobe" placeholder (`src/app/brand.ts` + `index.html` + Google consent
    screen).
17. **Test devices:** Android/Chrome first, iPhone best-effort.
18. **Google consent screen** will read "continue to `<ref>.supabase.co`"; a custom auth
    domain is a paid add-on. Accepted for the MVP.

## Data model refinements (implemented in slice 2)

- **Text + CHECK constraints, not Postgres enums.** Enums are painful to alter; the taxonomy
  lives in `src/domain/` and will change.
- `profiles`: + `default_occasion`; row auto-created by a trigger on `auth.users` insert.
- `items`: + `archived_at`, `is_demo`; `name` optional (auto e.g. "Navy cotton kurta");
  CHECKs on status, style_family (`western | ethnic | fusion | activewear`), formality 1–5,
  warmth 1–3.
- `outfits`: + `source` (`suggested | manual | planned`).
- `suggestion_events`: + `request_id` (groups the outfits shown together = the `group`/qid
  for an XGBoost ranker), `engine_version`, `source` (`today | plan`), `acted_at`. Insert
  with action `shown`; update on tap.
- `log_wear()` Postgres function (security invoker, so RLS applies): inserts the wear log and
  its items and bumps `wear_count`, `wears_since_wash`, `last_worn_on` in one transaction;
  returns the items now due for a wash.
- Storage: private bucket `closet` (1 MiB/file, WebP or JPEG), created in a migration;
  policies allow only paths starting with `auth.uid()`.
- RLS on every table (`user_id = auth.uid()`); child tables carry `user_id` with composite
  foreign keys to their parents, so cross-user links are impossible at the database level.
- As built in slice 2: `last_worn_at` became **`last_worn_on date`** (calendar day, no
  timezone drift); `items.lent_to` (free text) added; `planned_events.date` is `event_date`;
  `suggestion_events` also stores `target_date`, and clients may only update
  `action`/`acted_at`.

## Outfit engine design (slice 5)

1. Hard filters (status, archived, occasion formality/style family, weather, repeat rule).
2. Score items individually; keep the best ~8 per slot (bounds the combinations).
3. Build template combinations; score each outfit: colour harmony, formality fit,
   weather/fabric fit, freshness, preference, occasion colour customs. Weights in
   `src/engine/config.ts`.
4. Greedily pick 3 outfits sharing at most 1 item.
5. Reasons = the 2–3 strongest score components, in plain English.
6. If step 1 leaves no valid outfit, relax rules in the order above and attach a note.

Seeded RNG: tests are deterministic; Shuffle = new seed, excluding outfits already shown.
Items reserved for a planned event in the next 2 days get a soft penalty on Today.

As built (slice 5, 2026-12-15), additions found by reviewing the demo output:

- **Pairing rules** (hard, never relaxed): pieces that never go together (kurta + shorts,
  saree + sports shoes) and what each layer may go over (no blazer over a saree).
- **Re-tightening** after relaxation: an earlier step that turns out not to be needed is
  restored, so every note is true for every suggestion.
- **Diversity**: besides sharing ≤ 1 piece, each suggestion has its own top/one-piece.
- **Interview** = western formals first (range 3–4); ethnic only via relaxation.
- Colour harmony uses the artist's (RYB) colour wheel for complementary/analogous pairs.

As built (slice 6, 2026-12-15):

- **No shorts when it's cold** (feels-like below 18°C): a weather rule, relaxed last.
- The engine reads **feels-like** temperatures for the occasion's hours; the card shows air
  temperature and "feels like" when it's hotter.
- Suggestions containing a **demo item are not logged** to `suggestion_events`.
- A Today screen is logged once per day (same date + occasion + outfits = same screen).
- "Log what I wore" can log today or yesterday.

As built (slice 7, 2026-12-21):

- **Typical weather** = the same date in the latest full year **± 3 days** (7 samples per
  hour), from Open-Meteo's archive API. Rain chance = share of those days with ≥ 0.1 mm in
  that hour. Forecast up to today + 15; a missing forecast for a later day also falls back.
- **Saving a plan** = `save_plan()` (one transaction: outfit `planned` + pieces with
  role = slot + event). `delete_plan()` keeps an outfit a wear log points at.
- **Laundry counts as back** for a plan 3 or more days ahead (wash, istriwala); lent and
  stored items never do.
- **Reserved items:** Today penalises pieces of plans from today to today + 2; a new plan
  penalises pieces of other plans within ± 2 days of its date.
- Plan screens are logged with `source = 'plan'`, `target_date` = event date and
  `weather.kind` (`forecast`/`typical`); saving sets the action to `liked`.

As built (slice 8, 2026-12-29): lazy route pages + named library chunks (first load 167 KB
gzip), `zod/mini`, error boundary with Reload, privacy page (`/privacy`, public), closet
stats on Profile, robots.txt, Lighthouse mobile 100 in all four categories on every page.
Not done yet: Content-Security-Policy (needs the deployed site to test), real-phone install
checks (need the deploy).

As built after Phase 1 (2026-12-31): **delete account** as a SQL function instead of the
Edge Function sketched in slice 8: the app deletes the photo files through the Storage API,
then `delete_account()` (SECURITY DEFINER, deletes only `auth.uid()`; all tables cascade)
removes the user. It refuses while photos remain, so no file is ever orphaned. **Wear history**
(`/today/history`) with **undo** (`unlog_wear()`: counters −1, `last_worn_on` rebuilt from the
remaining logs, the matching "worn" suggestion back to "shown"). **CI** on GitHub Actions (app
checks + migrations/pgTAP from scratch).

## Slices

| #   | Slice                                                                                                                                                                                                       |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Scaffold: Vite + React + TS, Tailwind, PWA, ESLint/Prettier, Vitest, 4 empty tabs, docs, git                                                                                                                |
| 2   | Supabase (local Docker stack): schema, RLS, pgTAP tests, storage, trigger, `log_wear`; Google sign-in (local + hosted); protected routes; onboarding (name, city geocoding, default occasion); first deploy |
| 3   | Closet: single add, photo pipeline, auto colours, tagging form, grid + filters, detail/edit/archive, one-tap status. Report avg bytes/item                                                                  |
| 4   | Bulk add: multi-pick, background worker queue (2 at a time), card UI, carry-forward defaults, save on Next                                                                                                  |
| 5   | Engine + Vitest suite (incl. relaxation test) + demo closets + `npm run engine:demo`                                                                                                                        |
| 6   | Today: occasion picker, weather, suggestions, Wore it / 👍 / Skip / Shuffle, logging, wash prompt, "Log what I wore", laundry → ironing → clean                                                             |
| 7   | Plan: date + occasion → suggestions → save; upcoming list; reserved-item penalty                                                                                                                            |
| 8   | Hardening: PWA install (Android, iOS check), privacy page, closet stats, Lighthouse, README deploy; stretch: delete account (Edge Function)                                                                 |

## Phase 2 plan (draft, 2026-12-31)

**Draft: needs the owner's OK before building.** Goal: the user takes a photo and the app
proposes the clothing type and reads the colours from the garment alone (not the bed under
it). The user confirms with a tap. Photos never leave the phone.

### Constraints

- **On the phone only**, open-source models whose licence allows commercial use (the app may
  earn money later).
- **₹0.** Models are fetched from the Hugging Face CDN (free, CORS, pinned to a commit).
  Cloudflare Pages caps a file at 25 MiB, so the model files (50–90 MB) can't be hosted there
  anyway.
- **Mid-range Android phones**, many without WebGPU: plan for WASM on the CPU, treat WebGPU as
  a bonus.
- **Mobile data:** a 90 MB download must be opt-in, happen once, and say "Wi-Fi recommended".

### Spike (2026-12-31, `tools/ml-spike/`)

**How it was measured.**

- transformers.js 4.4 and onnxruntime-web 1.31 on the WASM backend, in headless Chrome on the
  dev laptop (i5-12450HX).
- 32 openly licensed Wikimedia Commons photos covering 15 of the 50 types, labels checked by
  eye.
- Zero-shot over all 50 types, with 3 prompt templates per type.
- **Treat the accuracy as indicative only:** the set is small, and most photos show people
  wearing the clothes rather than clothes laid flat.
- Times are per photo after warm-up. Columns: 4 threads / 1 thread / 1 thread with the CPU
  throttled 4× (a rough phone stand-in).
- With 4 threads, timings varied up to 2× between runs on the laptop (performance vs
  efficiency cores, heat), so those cells give the range seen. Single-thread numbers were
  steadier. Marqo's 4-thread time repeated at 323–343 ms.

| Tagging model                        | Licence    | Vision file          | Top-1 | Top-3 | Slot  | ms per photo     |
| ------------------------------------ | ---------- | -------------------- | ----- | ----- | ----- | ---------------- |
| OpenAI CLIP ViT-B/32 (Xenova export) | MIT        | 85 MB int8           | 16/32 | 24/32 | 27/32 | 124 / – / –      |
| **Marqo-FashionSigLIP** (ViT-B/16)   | Apache-2.0 | **90 MB int8**       | 26/32 | 30/32 | 30/32 | 343 / 564 / 1529 |
| Marqo-FashionSigLIP, 4-bit           | Apache-2.0 | 58 MB q4, 53 MB bnb4 | 26/32 | 29/32 | 30/32 | 723 (q4), 732    |

| Background model | Licence    | File            | ms per photo          | On the 32 photos                                                           |
| ---------------- | ---------- | --------------- | --------------------- | -------------------------------------------------------------------------- |
| **U²-Netp**      | Apache-2.0 | **4.4 MB**      | 440–990 / 1136 / 3033 | clean on flat-lay, hangers, shoes; failed on a shirt still in plastic      |
| MODNet           | Apache-2.0 | 25 MB (6 MB q8) | 700–1030 / 1310 / –   | a portrait model: holes in kurtas and sherwanis, loses or mangles footwear |

**Runtime size.** onnxruntime-web's WASM file is 14.2 MB (3.6 MB gzip, 2.3 MB brotli), plus
16 KB of JS. The WebGPU build's file is 28 MB, over the Pages limit.

**Excluded:**

- RMBG-1.4: non-commercial licence.
- MobileCLIP: Apple research licence.
- `@imgly/background-removal`: AGPL.
- ISNet ONNX copies: their licence labels disagree (MIT vs AGPL); 42 MB int8.
- BiRefNet-lite and BEN2: MIT, but 109–209 MB.
- FashionCLIP: only a 577 MB ONNX file.
- Clothes-segmentation SegFormers: licence unclear.

### Decisions (proposed)

1. **Marqo-FashionSigLIP for the type.** It got 10 more of 32 right than CLIP, and it's
   Apache-2.0.
   - The int8 vision file is twice as fast on WASM as the 4-bit ones, with the same accuracy.
   - 4-bit stays the fallback if the 90 MB download proves too much; decide after the phone
     measurement.
2. **Only the vision half ships.**
   - The label embeddings (50 types; patterns and fabrics later) are computed at build time
     by a Node script and committed: about 150 KB as float32, about 40 KB as int8.
   - The 106 MB text model never reaches a phone.
3. **Raw onnxruntime-web in the app, not transformers.js.**
   - With the labels precomputed, the work is resize to 224 → normalise → run → cosine
     against the label vectors.
   - transformers.js would add 150 KB gzip of code we'd barely use.
4. **U²-Netp first for colour detection only.**
   - The mask replaces the border-pixel guess. The stored photo stays as taken.
   - If the mask looks wrong (less than 5% or more than 95% of the photo kept), fall back to
     today's heuristic.
   - Saving a cut-out photo can come later; it needs an image format with transparency and
     bigger files.
5. **Opt-in download.**
   - Profile → "Smart tagging (≈ 95 MB, once, Wi-Fi recommended)", with progress, kept in
     Cache Storage (ask for `navigator.storage.persist()`), and removable.
   - Without it the app works exactly as it does today.
6. **Runs in the existing photo Web Workers** (bulk add's pool), so the main thread never
   blocks.
   - Results pre-fill the type and colours but never overwrite a field the user changed (the
     same rule as the tagging defaults).
   - The UI shows "Looks like: Kurta" plus the top 3 as one-tap chips. It pre-selects only
     when the model is confident; the threshold gets tuned on the owner's own photos.
7. **WASM first, WebGPU only if the phone needs it.** The WebGPU runtime would have to come
   from a CDN.
8. **Threads need cross-origin isolation** (COOP + COEP headers). They gave 1.7× for Marqo
   (564 → about 330 ms) and 1.1–2.6× for U²-Netp (1136 → 440–990 ms).
   - Supabase photos already load with CORS, and Google sign-in is a redirect, not a popup,
     so the headers should fit.
   - Test on the deploy, together with the CSP.
9. **Later, personal tagging.** Keep each item's image embedding (768 numbers, about 1.5 KB
   as float16).
   - Nearest neighbours among the user's own tagged items should beat zero-shot on their
     photos and their room.
   - The same vectors give "you already own something like this" in bulk add (duplicates)
     and Phase 3's "do I own something similar?".
10. **Privacy page:** add that the model files come from Hugging Face, which sees the IP
    address like any CDN. Photos still never leave the phone.

**Phone estimate.** A mid-range Android phone is about 3–4× slower per core than the laptop.

- On 1 thread: about 2 s per photo for the type and about 4 s for the mask.
- With threads: about half that.
- Bulk add stays usable because cards are processed ahead while the user tags (a card takes
  a person 5–10 s).
- **This is an estimate. Measure on the owner's phone first** (`tools/ml-spike/README.md`).

### Slices (proposed)

| #    | Slice                                                                                                                                                                                                                                                                                        |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P2-1 | Phone measurement (spike page through USB port forwarding), then `lib/ml/`: a `ModelStore` (download with progress, pinned revision, Cache Storage, delete), the onnxruntime-web WASM runtime from our own origin, Profile opt-in. Decide int8 vs 4-bit and COOP/COEP from the phone numbers |
| P2-2 | Type suggestion: build-time label embeddings script, `suggestType(image)` in the photo worker, top-3 chips in single add and bulk add, confidence threshold tuned on the owner's photos; count how often the suggestion is accepted (a local counter first)                                  |
| P2-3 | Garment mask for colours: U²-Netp in the worker, colour detection from garment pixels with the old heuristic as fallback; re-check the slice 3 failure (a dress on white paper)                                                                                                              |
| P2-4 | Optional: patterns and fabrics (needs a labelled set of the owner's clothes to measure first), item embeddings for duplicate detection                                                                                                                                                       |

## Phase 3 notes: gap analysis (research, 2026-12-31; nothing built)

The brief's Phase 3 headline is "a white sneaker unlocks 9 new outfits". The item page's
"Wear it with" now has the counting part (`outfitCountsWith` in `src/engine/unlocks.ts`: strict
rules, no weather, colours at least "fair", distinct outfits, stops at 99), so a first
prototype is short. Add one made-up item to the closet and count the outfits it goes into.
Repeat that for every type × basic colour and rank the results.

**Measured** on the two demo closets (a scratch script, not committed). Candidates were every
type × 5–7 basic colours, minus pieces already owned: 245 for menswear, 250 for womenswear.

- **Speed:** 0.4–0.6 ms per candidate, 100–150 ms for the whole list on the laptop. On a phone
  that is about 0.5–1 s, so run it in the background or a worker, not on every render.
- **Layers and accessories swamp a raw ranking.** A stole or shawl goes over everything, so it
  hits the 99 cap and tops the list. Rank per slot, or count a layer only where it's needed
  (cold, or an occasion that expects one).
- **The taxonomy is gender-neutral, so the ranking needs a style signal.** "Denim palazzo" was
  the best bottom for the menswear closet. Restricting to types the person already wears
  gives sensible picks:
  - menswear: jeans (+66), sneakers (+64), kurta (+36);
  - womenswear: jeans (+40), juttis (+43), kurti (+25).
- **Neutrals tie.** Navy, grey and beige jeans all count +66, because "goes with anything" makes
  them interchangeable, and "beige jeans" isn't a real basic. Gap analysis needs:
  - a curated list of common basics (white sneakers, black formal shoes, navy chinos, white
    shirt, blue jeans, black kurta, …), or popularity priors;
  - a "new look vs near-duplicate" measure. Black sneakers next to white ones mostly repeat
    looks the person can already make.

**Open questions for the owner** (decide before building):

1. Candidate list: hand-curated basics, or every type × colour filtered by what they wear?
2. What counts as "new": any new combination, or only looks they can't already make with a
   similar piece?
3. Where it lives: a Profile card ("The one piece that adds the most outfits"), Closet, or
   only inside the Phase 3 shopping flow (with affiliate links)?
4. One suggestion or a short list, and per occasion ("for office") or overall?
