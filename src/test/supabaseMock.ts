import { vi } from 'vitest';

/**
 * Pieces of a fake supabase client for tests that render closet pages. Use inside
 * `vi.hoisted(() => createSupabaseMock())` and return `mock.client` from `vi.mock(...)`.
 */
export function createSupabaseMock() {
  const bucket = {
    upload: vi.fn(() => Promise.resolve({ data: {}, error: null })),
    remove: vi.fn(() => Promise.resolve({ data: [], error: null })),
    createSignedUrls: vi.fn((paths: string[]) =>
      Promise.resolve({
        data: paths.map((path) => ({
          path,
          signedUrl: `https://storage.test/${path}?token=t`,
          error: null,
        })),
        error: null,
      }),
    ),
  };
  const from = vi.fn();
  const rpc = vi.fn();
  const client = {
    auth: { signInWithOAuth: vi.fn(), signOut: vi.fn() },
    from,
    rpc,
    storage: { from: vi.fn(() => bucket) },
  };
  return { client, from, rpc, bucket };
}
