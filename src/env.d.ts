// Types for the VITE_* variables we use (see .env.example). Validated at runtime in src/lib/env.ts.
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}
