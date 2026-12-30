# Wardrobe (working name)

[![CI](https://github.com/Agniva-Mallick/wardrobe-app/actions/workflows/ci.yml/badge.svg)](https://github.com/Agniva-Mallick/wardrobe-app/actions/workflows/ci.yml)

A mobile-first PWA that digitises your closet and suggests outfits for real Indian
occasions: college, office, interviews, haldi, mehendi, sangeet, Durga Puja, Diwali and more.
It knows what's in the laundry, at the istriwala or lent to a friend, and avoids repeats.

**Status:** Phase 1 (MVP). Done: app shell + installable PWA, database + sign-in + onboarding
(built and tested locally; first deploy pending), the closet (add with photo, automatic
colours, tagging, search and filters, laundry/istriwala/lent status, edit, delete, and "Wear
it with": how many outfits a piece goes into, with ideas per occasion), bulk add
(pick many photos, tag them card by card), the outfit engine (rule-based, with reasons), the
Today screen (pick an occasion, see the weather and three outfits, Wore it / Like / Skip /
Shuffle, Share as a picture (WhatsApp etc.), "Log what I wore", wear history with undo,
wash reminders, laundry → istriwala →
closet) and Plan (pick a
date up to a year ahead and an occasion, get three outfits with the forecast or the typical
weather for those dates, save one; upcoming plans warn about pieces in the wash or lent; a
plan for today shows at the top of Today), closet stats on Profile, a privacy page,
Download my data (one JSON file) and Delete account (photos, closet and history removed
from the server at once). Pages
load on demand (first load ≈ 167 KB gzip) and the app shell works offline. No clothes yet?
"Load demo closet" on Today or Profile, or `npm run engine:demo`. Next: the first deploy
(see Deploying), then Phase 2 (on-phone garment tagging and background removal; models
measured in [tools/ml-spike/](tools/ml-spike/README.md)). See [docs/PLAN.md](docs/PLAN.md)
for the roadmap.

Weather data by [Open-Meteo.com](https://open-meteo.com/) (free for non-commercial use).

Runs entirely on free tiers: React + TypeScript + Vite, Tailwind CSS, TanStack Query,
Supabase (Postgres, Auth, Storage, Row Level Security), Cloudflare Pages.

## Prerequisites

- **Node.js 24** (see `.nvmrc`) and npm
- **Git**
- **Docker Desktop** (WSL 2 backend on Windows) for the local Supabase stack. Install steps:
  [docs/SETUP.md §1](docs/SETUP.md#1-docker-desktop-windows-11-wsl-2-backend).
- Optional for local dev: a **Google OAuth client**
  ([docs/SETUP.md §4](docs/SETUP.md#4-google-cloud-oauth-client)). Without it you sign in
  locally with the dev email form. Its redirect URIs must include
  `http://127.0.0.1:54321/auth/v1/callback` for local dev.

The Supabase CLI is a dev dependency (`npm run db:*` scripts or `npx supabase …`); no global
install.

## Local development

All development runs against a **local** Supabase stack in Docker. The hosted Supabase
project is production only.

```sh
git clone <repo-url> wardrobe-app
cd wardrobe-app
npm install
```

1. **Google sign-in for the local stack (optional):** copy `supabase/.env.example` to
   `supabase/.env` and fill in the Client ID and secret (`copy` on Windows, `cp` elsewhere).
   Without this file, local Google sign-in is off and you use the dev email sign-in (step 4).
2. **Start Docker Desktop**, then the local stack (the first run downloads a few GB):
   ```sh
   npm run db:start
   ```
   Migrations in `supabase/migrations/` are applied automatically.
3. **App environment:** copy `.env.example` to `.env.local`. Run `npm run db:status` and put
   the API URL and the **publishable** key into `.env.local`.
4. **Run the app:**
   ```sh
   npm run dev
   ```
   Open **http://localhost:5173** (use `localhost`, not `127.0.0.1`: sign-in sessions are
   stored per origin). Sign in with Google, or with the **Dev sign-in** box below it: type
   any email (e.g. `asha@test.local`), press _Send magic link_, open the local mail catcher
   at http://127.0.0.1:54324 **in the same browser** and click the link in the email. Then
   complete onboarding. A different email gives you a second test user.
5. Local database UI (Supabase Studio): http://127.0.0.1:54323.
6. When you're done: `npm run db:stop`, then quit Docker Desktop to free memory.

The dev sign-in exists only in `npm run dev`: Vite replaces `import.meta.env.DEV` with
`false` in production builds, so the form is dropped from the bundle, and the hosted project
has email sign-in switched off. Email sign-in is enabled in `supabase/config.jsonc`, which
configures the **local** stack only; never run `supabase config push` (it would copy these
local auth settings to production).

For the mobile layout, use Chrome DevTools' device toolbar (Ctrl+Shift+M).

### Changing the database

```sh
npx supabase migration new <short_name>   # creates supabase/migrations/<timestamp>_<short_name>.sql
# edit the SQL, then:
npm run db:reset    # rebuild the local database from all migrations
npm run db:test     # pgTAP tests in supabase/tests/ (RLS, storage, functions)
npm run db:types    # regenerate src/lib/supabase/database.types.ts
```

Every table needs Row Level Security and policies; `db:test` fails if a table doesn't have
them.

## Scripts

| Script                 | What it does                                                    |
| ---------------------- | --------------------------------------------------------------- |
| `npm run dev`          | Dev server with hot reload (no service worker)                  |
| `npm run build`        | Typecheck + production build into `dist/`                       |
| `npm run preview`      | Serve the production build at http://localhost:4173             |
| `npm run check`        | Typecheck, lint, format check and unit tests: run before commit |
| `npm test`             | Run the Vitest suite once (`npm run test:watch` to watch)       |
| `npm run lint`         | ESLint                                                          |
| `npm run format`       | Prettier (write)                                                |
| `npm run icons`        | Regenerate PWA icons from `public/icon.svg`                     |
| `npm run db:start`     | Start the local Supabase stack (needs Docker running)           |
| `npm run db:stop`      | Stop it                                                         |
| `npm run db:status`    | Local URLs and keys                                             |
| `npm run db:reset`     | Rebuild the local database from migrations                      |
| `npm run db:test`      | Database tests (pgTAP) against the local stack                  |
| `npm run db:types`     | Regenerate TypeScript types from the local schema               |
| `npm run db:push:prod` | Apply new migrations to the **production** project              |
| `npm run engine:demo`  | Print outfit suggestions for the two demo closets               |

### Environment files

| File            | Read by      | Contains                                      | Committed? |
| --------------- | ------------ | --------------------------------------------- | ---------- |
| `.env.local`    | Vite (app)   | `VITE_SUPABASE_URL`, publishable key (public) | No         |
| `supabase/.env` | Supabase CLI | Optional: Google OAuth for the local stack    | No         |
| `*.example`     | humans       | Templates for the two files above             | Yes        |

Never put a secret in a `VITE_*` variable or a root `.env*` file: Vite can bundle those
into the browser code.

### Testing the PWA locally

The service worker only exists in production builds:

```sh
npm run build
npm run preview
```

Open http://localhost:4173 in Chrome → DevTools → **Application**: _Manifest_ should show
the icons with no errors and _Service workers_ should show `sw.js` activated. Chrome offers
"Install" in the address bar. (Localhost counts as a secure origin; on a phone you need the
HTTPS deploy.) Closet photos are cached in _Cache storage_ → `closet-photos` (keys have no
`?token=`); signing out deletes that cache. The dev sign-in form doesn't exist in this build:
sign in on http://localhost:5173 first, or use Google once it's configured.

## Project structure

```
src/
  app/            routes, providers, layout, bottom nav, brand (name/colours)
  features/       auth, today, closet, plan, profile, legal; suggestions/ = what Today and Plan
                  share (screen snapshot, weather hooks, logging, outfit card parts)
  components/ui/  shared UI pieces
  hooks/          shared React hooks
  domain/         pure TS: occasions, clothing categories, colours, item attributes
  engine/         pure TS outfit engine (no React/Supabase; enforced by ESLint); demo closets
  lib/            adapters: env, Supabase client + types, weather (geocoding, forecast,
                  typical weather from the archive), photos
                  (on-device resize/re-encode, colour detection, storage, signed URLs)
  test/           test helpers
  styles/         Tailwind entry + design tokens
supabase/
  config.jsonc    local stack config
  migrations/     schema, RLS policies, storage, functions
  tests/database/ pgTAP tests
docs/             brief, agreed plan, one-time setup
tools/ml-spike/   Phase 2 model measurements (standalone, own package.json, not deployed)
```

## Deploying

First-time setup of Supabase, Google OAuth and Cloudflare Pages:
[docs/SETUP.md](docs/SETUP.md). Once per machine, link the CLI to the production project:

```sh
npx supabase login
npx supabase link --project-ref <your-project-ref>   # asks for the database password
```

Each release, **database first, then code** (so the new app never runs on an old schema):

```sh
npm run check && npm run db:test
npm run db:push:prod -- --dry-run   # list the migrations production doesn't have yet
npm run db:push:prod -- --yes       # apply them (hosted changes need --yes)
git push                            # Cloudflare Pages builds and deploys main
```

Production environment variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`,
`NODE_VERSION=24`) are set in Cloudflare Pages → Settings → Environment variables.

The build writes a **Content-Security-Policy** into `dist/_headers` from `VITE_SUPABASE_URL`
(`src/lib/csp.ts`): the browser only talks to this origin, the Supabase project and
Open-Meteo. **Adding an external service? Add its origin in `src/lib/csp.ts`**, or the
browser blocks it. To try headers locally (`npm run preview` ignores `_headers`):
`npm run build`, then `npx wrangler@4 pages dev dist --port 8788` and open
http://127.0.0.1:8788. Each build also runs `scripts/check-sw.mjs` on the generated service
worker.

After the first deploy, check on a phone: sign-in with Google, install the app, add an item
with the camera, Profile → Delete account works (try it with a throwaway Google account),
`https://<pages>.pages.dev/privacy` opens directly (Cloudflare serves the
SPA for any path because there is no `404.html`), and DevTools → Application shows the
service worker and the `_headers` (Network tab). Before sharing the app with others, set
`contactEmail` in `src/app/brand.ts` (shown on the privacy page).

## Free-tier notes

- Photos are resized on the phone before upload: about 70 KB per item (800px WebP + 256px
  thumbnail), so 100 items use about 7 MB of Supabase's 1 GB storage. Photos are cached by
  the service worker, so the closet grid doesn't re-download them.

- Open-Meteo's free API is for non-commercial use only. Switch providers before the app
  earns money.
- A free Supabase project pauses after 7 days without activity. Resume it from the dashboard.
