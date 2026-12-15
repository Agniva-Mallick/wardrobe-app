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
its deploy steps are still open (below). Slice 3 (closet) done and verified locally
(2026-12-15). Next: slice 4 (bulk add).**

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

1. Hosted DB: owner runs `npx supabase login` and
   `npx supabase link --project-ref wglleuorlfycunodqoxn` (types the DB password). Then
   `npm run db:push:prod -- --dry-run`, `npm run db:push:prod -- --yes`, and confirm with
   `npx supabase migration list --remote`. (Slice 3 added no migrations.)
2. Google OAuth client (SETUP.md §4) → paste ID/secret into the hosted dashboard (§3.3) and
   into local `supabase/.env` → `db:stop`/`db:start` → test "Continue with Google" locally.
3. Cloudflare Pages (SETUP.md §5): `VITE_SUPABASE_URL=https://wglleuorlfycunodqoxn.supabase.co`,
   publishable key, `NODE_VERSION=24` → then Supabase URL config (§3.4) and Google JS origin.
4. On the phone: install the PWA, sign in, onboarding, add an item with the camera; two-account
   RLS check on the deployed app; check `_headers` and photo caching in DevTools; check that
   the camera photo is upright and the colours are sensible; iPhone: confirm JPEG fallback.

Slice 4 checklist (bulk add, PLAN.md):

1. Multi-pick from the gallery (`<input multiple>`); keep the files in memory, not storage.
2. Process in a Web Worker queue, 2 at a time (`processPhoto` already uses OffscreenCanvas
   when there is no `document`; check `createImageBitmap` orientation support in workers).
3. Card UI: one card per photo with the tagging form; carry forward slot/subcategory/fabric
   from the previous card; "Save & next" saves each item immediately (no lost work on reload).
4. Progress (n of N), skip/remove a photo, resume message if the page is reloaded mid-batch.
5. Tests for the queue (concurrency, order, failure of one photo) + a headless run with ~20
   photos; measure memory and time.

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
sorting) · Node 24 (`.nvmrc`) · supabase-js 2.119 · Supabase CLI 3.4 (devDependency; run
via npm scripts or `npx supabase`). Postgres 17 locally.

## Commands

| Command                           | What it does                                                    |
| --------------------------------- | --------------------------------------------------------------- |
| `npm run dev`                     | Dev server at http://localhost:5173 (no service worker)         |
| `npm run build`                   | Typecheck + production build to `dist/` (generates `sw.js`)     |
| `npm run preview`                 | Serve `dist/` at http://localhost:4173 (test PWA/install here)  |
| `npm run check`                   | typecheck + lint + format check + tests (run before committing) |
| `npm run typecheck` / `lint`      | `tsc -b` / `eslint .`                                           |
| `npm run format` / `format:check` | Prettier write / check                                          |
| `npm test` / `npm run test:watch` | Vitest once / watch                                             |
| `npm run icons`                   | Regenerate PWA icons from `public/icon.svg` (commit the PNGs)   |
| `npm run db:start` / `db:stop`    | Start/stop the local Supabase stack (Docker must be running)    |
| `npm run db:status`               | Local URLs and keys (API, Studio, publishable key)              |
| `npm run db:reset`                | Recreate the LOCAL database from `supabase/migrations/`         |
| `npm run db:test`                 | pgTAP tests in `supabase/tests/` against the LOCAL database     |
| `npm run db:types`                | Regenerate `src/lib/supabase/database.types.ts` from LOCAL      |
| `npm run db:push:prod -- --yes`   | Apply new migrations to the HOSTED (production) project         |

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
  app/          routes, providers, layout, bottom nav, brand.ts, update prompt
  features/     one folder per area: auth, today, closet, plan, profile
                (pages, guards, TanStack Query hooks in api.ts)
  components/ui shared presentational components (Button, PageHeader, EmptyState, …)
  hooks/        shared React hooks (useDebouncedValue)
  domain/       pure TS vocabulary: occasions, categories, colours (+ CIELAB maths), item
                attributes, automatic item names
  engine/       pure TS outfit engine (slice 5)
  lib/          adapters: env.ts, supabase/ (client, generated types), weather/ (geocoder),
                photos/ (processing, colour detection, PhotoStore, signed-URL cache)
  test/         fakes (session, profile, item, query builder), supabaseMock, renderApp
  styles/       index.css (Tailwind + design tokens)
supabase/       config.jsonc, migrations/, tests/database/ (pgTAP), seed.sql (empty)
docs/           BRIEF.md, PLAN.md, SETUP.md
```

- Routes: public (`/sign-in`, `/auth/callback`) → `RequireAuth` (`/onboarding`) →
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
- JS bundle: 94 KB gzip after slice 1, 182 KB after slice 2, **196 KB after slice 3**
  (supabase-js, zod; Vite warns about the 500 KB raw chunk). Slice 8: route-level code splitting, consider
  `zod/mini`; first load matters on Indian mobile data.
- Supabase free projects pause after 7 days idle; free tier: 500 MB DB, 1 GB storage,
  5 GB egress/month.
- iPhone Safari may not encode WebP from canvas: `canvas.toBlob('image/webp')` silently
  returns a PNG there, so `encodeWithFallback` checks `blob.type` and re-encodes as JPEG.
- Colour detection is best-effort: a small, off-centre garment on a large plain background
  (e.g. a dress on white paper) can come out as the background colour. The user fixes it
  with one tap; background removal is Phase 2.
- Testing Library flushes React updates between `userEvent` keystrokes, so jsdom tests can't
  catch "typing too fast" bugs; check text inputs in a real browser.
- After `user.upload(...)` the photo is still being processed (FileReader is async): wait
  with `findBy…`, not `getBy…`.
- Supabase image transformations are paid → thumbnails are made on the client.
