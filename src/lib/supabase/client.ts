import { createClient } from '@supabase/supabase-js';
import { env } from '@/lib/env';
import type { Database } from './database.types';

/**
 * The only Supabase client in the app. Uses the publishable key, so everything it can do is
 * limited by Row Level Security.
 *
 * PKCE flow: Google sends back a one-time `?code=` that supabase-js exchanges (with a secret
 * verifier kept in this browser) for a session. Tokens never appear in the URL or browser history,
 * unlike the older implicit flow.
 */
export const supabase = createClient<Database>(
  env.VITE_SUPABASE_URL,
  env.VITE_SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      flowType: 'pkce',
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  },
);
