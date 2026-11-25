# Wardrobe (working name)

A mobile-first PWA that digitises your closet and suggests outfits for real Indian
occasions: college, office, interviews, haldi, mehendi, sangeet, Durga Puja, Diwali and more.
It knows what's in the laundry, at the istriwala or lent to a friend, and avoids repeats.

**Status:** Phase 1 (MVP), slice 1 of 8 done: app shell with four tabs, installable PWA.
See [docs/PLAN.md](docs/PLAN.md) for the roadmap.

Runs entirely on free tiers: React + TypeScript + Vite, Tailwind CSS, TanStack Query,
Supabase (Postgres, Auth, Storage), Cloudflare Pages.

## Prerequisites

- **Node.js 24** (see `.nvmrc`) and npm
- **Git**
- From slice 2: **Docker Desktop** (WSL 2 backend on Windows) for the local Supabase stack.
  The Supabase CLI is a dev dependency, run with `npx supabase …` (no global install).

## Getting started

```sh
git clone <repo-url> wardrobe-app
cd wardrobe-app
npm install
npm run dev
```

Open http://localhost:5173. For the best picture of the mobile layout, use Chrome DevTools'
device toolbar (Ctrl+Shift+M).

Environment variables: copy `.env.example` to `.env.local` (`copy .env.example .env.local`
on Windows, `cp` elsewhere). Nothing in slice 1 reads them yet.

## Scripts

| Script            | What it does                                                   |
| ----------------- | -------------------------------------------------------------- |
| `npm run dev`     | Dev server with hot reload (no service worker)                 |
| `npm run build`   | Typecheck + production build into `dist/`                      |
| `npm run preview` | Serve the production build at http://localhost:4173            |
| `npm run check`   | Typecheck, lint, format check and tests: run before committing |
| `npm test`        | Run the Vitest suite once (`npm run test:watch` to watch)      |
| `npm run lint`    | ESLint                                                         |
| `npm run format`  | Prettier (write)                                               |
| `npm run icons`   | Regenerate PWA icons from `public/icon.svg`                    |

### Testing the PWA locally

The service worker only exists in production builds:

```sh
npm run build
npm run preview
```

Open http://localhost:4173 in Chrome → DevTools → **Application**: _Manifest_ should show
the icons with no errors and _Service workers_ should show `sw.js` activated. Chrome offers
"Install" in the address bar. (Localhost counts as a secure origin; on a phone you need the
HTTPS deploy.)

## Project structure

```
src/
  app/            router, providers, layout, bottom nav, brand (name/colours)
  features/       today, closet, plan, profile
  components/ui/  shared UI pieces
  domain/         pure TS: categories, colours, occasions, wash rules
  engine/         pure TS outfit engine (no React/Supabase; enforced by ESLint)
  lib/            adapters for Supabase, photos, weather
  styles/         Tailwind entry + design tokens
docs/             brief, agreed plan, one-time setup
```

## Deploying

Cloudflare Pages builds `main` on every push (`npm run build` → `dist`). First-time setup of
Supabase, Google OAuth and Cloudflare: [docs/SETUP.md](docs/SETUP.md). The full deploy
workflow (database migrations first, then push) is documented from slice 2.

## Free-tier notes

- Open-Meteo's free API is for non-commercial use only. Switch providers before the app
  earns money.
- A free Supabase project pauses after 7 days without activity. Resume it from the dashboard.
