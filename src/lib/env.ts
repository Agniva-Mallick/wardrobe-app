// zod/mini: the same validation with functions instead of methods, so the bundler drops what
// isn't used (~80 KB of minified code for the classic API vs a few KB here).
import { z } from 'zod/mini';

// Only VITE_* variables reach the browser. Both of these are public by design: the publishable
// key only grants what Row Level Security allows.
const envSchema = z.object({
  VITE_SUPABASE_URL: z.url(),
  VITE_SUPABASE_PUBLISHABLE_KEY: z.string().check(z.minLength(1)),
});

export type Env = z.infer<typeof envSchema>;

/** Validates env vars once at startup so a missing key fails loudly, not as a confusing 401. */
export function parseEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (result.success) return result.data;

  const problems = result.error.issues.map((issue) => issue.path.join('.')).join(', ');
  throw new Error(
    `Missing or invalid environment variables: ${problems}. ` +
      'Local dev: copy .env.example to .env.local and fill it in (see README). ' +
      'Production: set them in Cloudflare Pages → Settings → Environment variables.',
  );
}

export const env = parseEnv(import.meta.env);
