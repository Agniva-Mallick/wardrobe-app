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

**Phase 1, slice 1 of 8 done (2026-11-25).** Scaffold: Vite + React + TS strict, Tailwind
v4, PWA (manifest, icons, app-shell precache, update prompt), ESLint (type-checked + engine
boundary), Prettier, Vitest (3 app-shell tests), 4 placeholder tabs, docs.

**Next: slice 2 (Supabase + sign-in + first deploy).** Start of the session:

1. Confirm with the owner: Docker works (`docker run --rm hello-world`), GitHub repo URL,
   hosted project ref + publishable key, Google Client ID/secret (with both redirect URIs
   from docs/SETUP.md §4.6), DB password at hand for `supabase link`.
2. Add `supabase` as a devDependency; `npx supabase init`; configure `config.toml`
   (`site_url = http://localhost:5173`, redirect URLs, Google provider via
   `env(...)`; verify which env file the CLI reads and whether `skip_nonce_check` is
   needed locally). Add `supabase/.env.example`.
3. Migrations per PLAN.md "Data model refinements": all tables, CHECKs, indexes, RLS,
   storage bucket + policies, profile trigger, `log_wear()`.
4. pgTAP tests in `supabase/tests/` covering RLS on every table + storage
   (`npx supabase test db`).
5. `@supabase/supabase-js` client in `src/lib/supabase/`, env validated with zod, generated
   `database.types.ts`, `db:*` npm scripts.
6. Auth: Google sign-in page, session hook, protected routes; onboarding (display name,
   city via Open-Meteo geocoding behind an interface in `src/lib/weather/`, default
   occasion); Profile tab shows them + sign out.
7. Push to GitHub, `npx supabase link` + `db push`, owner sets up Cloudflare (SETUP.md §5),
   verify sign-in on the phone + two-account RLS check on the deployed app.
8. Update README (workflow, deploy) and this status section.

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
sorting) · Node 24 (`.nvmrc`).
From slice 2: Supabase (Postgres, Auth, Storage, RLS) + Supabase CLI via `npx`.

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

### Dev workflow (agreed; Supabase parts start in slice 2)

1. Start Docker Desktop → `npx supabase start` (local API http://127.0.0.1:54321, Studio
   http://127.0.0.1:54323).
2. Build and test against the **local** stack only. Schema changes: `npx supabase migration
new <name>` → edit SQL → `npx supabase db reset` → `npx supabase test db`.
3. End of slice: `npm run check` → commit → `npx supabase db push` (hosted = production) →
   `git push` → Cloudflare Pages deploys `main`.
4. **Never develop against hosted Supabase.**
5. When done: `npx supabase stop`, quit Docker Desktop.

## Architecture and folder rules

```
src/
  app/          router, providers, layout, bottom nav, brand.ts, update prompt
  features/     one folder per area: today, closet, plan, profile (auth from slice 2)
  components/ui shared presentational components (PageHeader, EmptyState, …)
  domain/       pure TS vocabulary: categories, colours, occasions, statuses, wash rules
  engine/       pure TS outfit engine (slice 5)
  lib/          adapters: supabase/, photo/, weather/ (from slice 2)
  styles/       index.css (Tailwind + design tokens)
supabase/       config.toml, migrations/, tests/ (from slice 2)
docs/           BRIEF.md, PLAN.md, SETUP.md
```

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

## Gotchas

- Local Google OAuth callback: `http://127.0.0.1:54321/auth/v1/callback` (must be in the
  Google client's redirect URIs).
- Supabase free projects pause after 7 days idle; free tier: 500 MB DB, 1 GB storage,
  5 GB egress/month.
- iPhone Safari may not encode WebP from canvas → fall back to JPEG (slice 3).
- Supabase image transformations are paid → thumbnails are made on the client.
