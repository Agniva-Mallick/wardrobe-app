# src/domain: shared vocabulary

Pure TypeScript constants and types used by both the UI and the engine: categories and
subcategories, the named colour palette, occasions, item statuses and wash rules.

This is the lowest layer. It imports nothing from the rest of `src/` (enforced by
ESLint), so the UI, the engine and tests all agree on the same lists.
