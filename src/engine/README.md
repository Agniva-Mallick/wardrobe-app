# src/engine: outfit engine (slice 5)

Pure TypeScript. Takes an occasion, a date, the weather, the user's items, wear history
and preferences; returns the top 3 outfits with human-readable reasons and the feature
values that get logged to `suggestion_events`.

Rules (enforced by ESLint `no-restricted-imports`):

- No React, Supabase, TanStack Query, browser APIs, or imports from `app/`, `features/`,
  `components/` or `lib/`. It may import `src/domain/`.
- All weights and thresholds live in `config.ts`, never inline.
- Deterministic: randomness comes from a seeded RNG passed in, so tests are repeatable.
- Every rule has a Vitest test in `__tests__/`.
