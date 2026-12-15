import type { Session } from '@supabase/supabase-js';
import type { AuthState } from '@/features/auth/authContext';
import type { Item, Profile } from '@/lib/supabase/types';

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

let itemCounter = 0;

/** A clean, photo-less navy cotton kurta; override fields to make other items. */
export function fakeItem(overrides: Partial<Item> = {}): Item {
  itemCounter += 1;
  return {
    id: `00000000-0000-0000-0000-${String(itemCounter).padStart(12, '0')}`,
    user_id: TEST_USER_ID,
    name: null,
    category: 'top',
    subcategory: 'kurta',
    colors: ['navy'],
    color_hex: ['#1f2a48'],
    pattern: null,
    fabric: 'cotton',
    style_family: 'ethnic',
    formality: 3,
    warmth: 1,
    occasion_tags: [],
    status: 'clean',
    lent_to: null,
    wears_before_wash: 1,
    wears_since_wash: 0,
    wear_count: 0,
    last_worn_on: null,
    favorite: false,
    photo_path: null,
    thumb_path: null,
    is_demo: false,
    archived_at: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

export type QueryCall = { method: string; args: unknown[] };
type QueryResult = { data: unknown; error: null } | { data: null; error: Error };

/**
 * A stand-in for supabase-js's chained query builder (`from().update().eq().select().single()`).
 * Every method returns the builder and records its call; awaiting it gives `result`. Pass a
 * function to choose the result from the calls made (e.g. insert vs select on one table).
 */
export function fakeQuery(result: QueryResult | ((calls: readonly QueryCall[]) => QueryResult)) {
  const calls: QueryCall[] = [];
  const builder: Record<string, unknown> = {};
  const proxy: unknown = new Proxy(builder, {
    get(_target, prop) {
      if (prop === 'then') {
        return (resolve: (value: unknown) => void, reject: (reason: unknown) => void) => {
          Promise.resolve(typeof result === 'function' ? result(calls) : result).then(
            resolve,
            reject,
          );
        };
      }
      return (...args: unknown[]) => {
        calls.push({ method: String(prop), args });
        return proxy;
      };
    },
  });
  return { query: proxy, calls };
}
