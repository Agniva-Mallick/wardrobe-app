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
