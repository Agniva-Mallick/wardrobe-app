# src/engine: outfit engine

Pure TypeScript. `suggestOutfits(input)` takes an occasion, a date, the weather, the user's
items, wear history and feedback, and returns up to 3 outfits with plain-English reasons,
a relaxation note or a "what's missing" text, and the feature values that get logged to
`suggestion_events`.

| File               | What it does                                                              |
| ------------------ | ------------------------------------------------------------------------- |
| `config.ts`        | Every weight and threshold (scores, weather, pairing rules, reasons)      |
| `occasionRules.ts` | Per occasion: dress-code range, style families, templates, colours, hours |
| `filters.ts`       | Hard rules per item (relaxable or never), pairing and layer rules         |
| `score.ts`         | Per-piece scores and the outfit score (weighted mean of components)       |
| `colourHarmony.ts` | Neutrals, accent colours, the artist's colour wheel, bold patterns        |
| `reasons.ts`       | Reasons, relaxation notes, "what's missing" texts                         |
| `suggest.ts`       | The pipeline: relax/re-tighten, combine, diversify, Shuffle               |
| `weather.ts`       | Weather for the occasion's hours, hot/humid/cold/rain flags               |
| `items.ts`         | Database row → `EngineItem`                                               |
| `demo/`            | Demo closets (also loaded by the app) and `npm run engine:demo`           |

Rules (enforced by ESLint `no-restricted-imports`):

- No React, Supabase, TanStack Query, browser APIs, or imports from `app/`, `features/`,
  `components/` or `lib/`. It may import `src/domain/`.
- All weights and thresholds live in `config.ts` / `occasionRules.ts`, never inline.
- Deterministic: randomness comes from the input seed, so tests are repeatable.
- Every rule has a Vitest test next to the code (`*.test.ts`).
