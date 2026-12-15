/**
 * Signed URLs for private photos, batched and reused (PLAN.md change 5).
 *
 * Every grid tile asks for its own URL, but the requests made in the same few milliseconds are
 * merged into ONE createSignedUrls call (the "DataLoader" pattern). Each URL is then reused until
 * it's close to expiry. Reuse matters for data, not just requests: a new URL has a new token,
 * which the browser's HTTP cache treats as a different file and downloads again.
 */
export interface SignedUrlCache {
  get(path: string): Promise<string>;
  /** Forget everything (sign-out). */
  clear(): void;
}

interface Options {
  expiresInSeconds: number;
  refreshMarginSeconds: number;
  batchWindowMs?: number;
  now?: () => number;
}

interface Waiter {
  resolve: (url: string) => void;
  reject: (error: unknown) => void;
}

export function createSignedUrlCache(
  sign: (paths: string[], expiresInSeconds: number) => Promise<Map<string, string>>,
  { expiresInSeconds, refreshMarginSeconds, batchWindowMs = 10, now = Date.now }: Options,
): SignedUrlCache {
  let cached = new Map<string, { url: string; expiresAt: number }>();
  let inFlight = new Map<string, Promise<string>>();
  let queue = new Map<string, Waiter[]>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  async function flush() {
    timer = null;
    const batch = queue;
    queue = new Map();
    const paths = [...batch.keys()];
    const signedAt = now();
    try {
      const urls = await sign(paths, expiresInSeconds);
      for (const [path, waiters] of batch) {
        const url = urls.get(path);
        if (url) {
          cached.set(path, { url, expiresAt: signedAt + expiresInSeconds * 1000 });
          for (const waiter of waiters) waiter.resolve(url);
        } else {
          const error = new Error(`No signed URL for ${path}`);
          for (const waiter of waiters) waiter.reject(error);
        }
      }
    } catch (error) {
      for (const waiters of batch.values()) for (const waiter of waiters) waiter.reject(error);
    } finally {
      for (const path of paths) inFlight.delete(path);
    }
  }

  return {
    get(path) {
      const hit = cached.get(path);
      if (hit && hit.expiresAt - now() > refreshMarginSeconds * 1000) {
        return Promise.resolve(hit.url);
      }
      const pending = inFlight.get(path);
      if (pending) return pending;

      const promise = new Promise<string>((resolve, reject) => {
        const waiters = queue.get(path) ?? [];
        waiters.push({ resolve, reject });
        queue.set(path, waiters);
      });
      inFlight.set(path, promise);
      timer ??= setTimeout(() => void flush(), batchWindowMs);
      return promise;
    },

    clear() {
      cached = new Map();
      inFlight = new Map();
      // Requests already waiting still get an answer; only the cache is forgotten.
    },
  };
}
