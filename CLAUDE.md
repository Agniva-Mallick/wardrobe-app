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

**Phase 1: slice 1 done (2026-11-25). Slice 2 IN PROGRESS: code committed; waiting on the
owner for Docker, `supabase/.env`, the GitHub URL and the project ref.**

Slice 2 done so far (all passing `npm run check`, 25 Vitest tests):

- Supabase CLI 3.4 (`supabase/config.jsonc`, Google provider via `env()`, unused services off).
- Migrations in `supabase/migrations/`: schema + CHECKs + composite FKs, RLS on every table,
  private `closet` bucket + storage policies, sign-up trigger + backfill, `log_wear()`.
- pgTAP tests in `supabase/tests/database/` (01 schema security, 02 RLS isolation, 03
  log_wear, 04 storage; 54 assertions). **Pre-checked without Docker** on PGlite (real
  Postgres in WASM) with stubbed `auth`/`storage` schemas: all migrations apply, 54/54 pass,
  and a deliberately leaky policy makes them fail. Still must run on the real local stack
  (real storage schema may differ: triggers/columns on `storage.objects`).
- `public/_headers` for Cloudflare: security headers, 1-year immutable cache for `/assets/*`,
  `no-cache` for `/sw.js`. Not verifiable until deployed (check response headers in DevTools).
- Frontend: env validation, Supabase client (PKCE), auth context/provider, sign-in page,
  OAuth callback page, `RequireAuth` / `RequireProfile` guards, onboarding + profile edit
  (name, city search via Open-Meteo geocoder, usual day), sign out.
- `src/lib/supabase/database.types.ts` is **hand-written** in the generator's format (no
  Docker yet). Replace it with `npm run db:types` output and fix any type errors.

Blockers found at the start of slice 2 (2026-11-25):

- **WSL and Docker Desktop are not installed on this PC** (`wsl -l -v` shows the not-installed
  stub; no `docker` anywhere). Owner to follow docs/SETUP.md §1.
- **No `supabase/.env`** with the Google Client ID/secret (owner said `.env`; none exists).
- Owner's message had literal placeholders for the GitHub URL and project ref; ask for the
  real values.

Remaining slice 2 steps, in order:

1. Confirm `docker run --rm hello-world` works and `supabase/.env` exists (check variable
   NAMES only, never print values).
2. `npm run db:start` → `npm run db:reset` → `npm run db:test`; fix SQL/tests until green.
3. `npm run db:types`, diff against the hand-written file, fix type errors, `npm run check`.
4. Copy the publishable key from `npm run db:status` into `.env.local`; `npm run dev`; owner
   signs in with Google locally, completes onboarding, edits profile, signs out.
5. Commit any fixes; `git remote add origin <real URL>`; `git push -u origin main`.
6. Owner runs `npx supabase login` and `npx supabase link --project-ref <ref>` (types DB
   password), then `npm run db:push:prod`.
7. Owner sets up Cloudflare Pages (SETUP.md §5), then Supabase URL config (SETUP.md §3.4) and
   Google JS origin. Verify on the phone + two-account RLS check on the deployed app.
8. Update README/this section; next is slice 3 (closet).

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
| `npm run db:push:prod`            | Apply new migrations to the HOSTED (production) project         |

### Dev workflow (agreed)

1. Start Docker Desktop → `npm run db:start` (API http://127.0.0.1:54321, Studio
   http://127.0.0.1:54323). Open the app at **http://localhost:5173** (not 127.0.0.1).
2. Build and test against the **local** stack only. Schema change: `npx supabase migration
new <name>` → edit SQL → `npm run db:reset` → `npm run db:test` → `npm run db:types`.
3. End of slice: `npm run check` + `npm run db:test` → commit → `npm run db:push:prod` →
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
  domain/       pure TS vocabulary: occasions (more in slices 3/5)
  engine/       pure TS outfit engine (slice 5)
  lib/          adapters: env.ts, supabase/ (client, generated types), weather/ (geocoder)
  test/         test helpers: fakes (session, profile), renderApp (routes + fake auth)
  styles/       index.css (Tailwind + design tokens)
supabase/       config.jsonc, migrations/, tests/database/ (pgTAP), seed.sql (empty)
docs/           BRIEF.md, PLAN.md, SETUP.md
```

- Routes: public (`/sign-in`, `/auth/callback`) → `RequireAuth` (`/onboarding`) →
  `RequireProfile` (the four tabs). Onboarding is complete when the profile has a name and a
  city.
- Tests that render routes use `renderApp()` from `src/test/` and must
  `vi.mock('@/lib/supabase/client', …)`; no test talks to a network.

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
- **Local stack trimmed** (realtime, mail, S3, vector, edge runtime, analytics off) to fit in
  WSL's memory cap. The CLI suggested an experimental "lighter stack"; not adopted (stable
  over experimental).

## Gotchas

- Local Google OAuth callback: `http://127.0.0.1:54321/auth/v1/callback` (must be in the
  Google client's redirect URIs). Local Google sign-in needs `skip_nonce_check: true` (set).
- **Supabase CLI 3.x differs from most docs online:** config is `supabase/config.jsonc` (not
  `config.toml`); `env()` values come from **`supabase/.env`** or the shell (the CLI's own
  error text says so; older docs say root `.env`); commands are local by default and need
  `--remote` for the hosted project; type generation is `gen types --lang typescript` (no
  `--local` flag).
- `@types/react` 19.3 deprecates `FormEvent`; use `SubmitEvent<HTMLFormElement>`.
- JS bundle: 94 KB gzip after slice 1, **175 KB gzip after slice 2** (supabase-js, zod; Vite
  warns about the 500 KB raw chunk). Slice 8: route-level code splitting, consider
  `zod/mini`; first load matters on Indian mobile data.
- Supabase free projects pause after 7 days idle; free tier: 500 MB DB, 1 GB storage,
  5 GB egress/month.
- iPhone Safari may not encode WebP from canvas → fall back to JPEG (slice 3).
- Supabase image transformations are paid → thumbnails are made on the client.
