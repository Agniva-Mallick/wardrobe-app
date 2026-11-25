import type { Session } from '@supabase/supabase-js';
import type { AuthState } from '@/features/auth/authContext';
import type { Profile } from '@/lib/supabase/types';

export const TEST_USER_ID = '11111111-1111-1111-1111-111111111111';

export function fakeSession(): Session {
  return {
    access_token: 'test-access-token',
    refresh_token: 'test-refresh-token',
    expires_in: 3600,
    expires_at: 4102444800,
    token_type: 'bearer',
    user: {
      id: TEST_USER_ID,
      aud: 'authenticated',
      email: 'asha@example.com',
      app_metadata: { provider: 'google' },
      user_metadata: { full_name: 'Asha Roy' },
      created_at: '2026-11-25T00:00:00Z',
    },
  };
}

export const authStates = {
  loading: { status: 'loading', session: null },
  signedOut: { status: 'signed_out', session: null },
  signedIn: () => ({ status: 'signed_in', session: fakeSession() }),
} satisfies Record<string, AuthState | (() => AuthState)>;

/** A fully onboarded profile; override fields to test other states. */
export function fakeProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    id: TEST_USER_ID,
    display_name: 'Asha Roy',
    city: 'Kolkata, West Bengal',
    lat: 22.57,
    lon: 88.36,
    default_occasion: 'college',
    style_prefs: {},
    created_at: '2026-11-25T00:00:00Z',
    updated_at: '2026-11-25T00:00:00Z',
    ...overrides,
  };
}
