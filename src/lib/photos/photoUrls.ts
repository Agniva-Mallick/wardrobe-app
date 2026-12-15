import { PHOTO_CACHE_NAME, PHOTO_CONFIG } from './config';
import { createSignedUrlCache } from './signedUrlCache';
import { supabasePhotoStore } from './supabasePhotoStore';

/** The app's one signed-URL cache for closet photos. */
export const photoUrls = createSignedUrlCache(
  (paths, seconds) => supabasePhotoStore.signUrls(paths, seconds),
  {
    expiresInSeconds: PHOTO_CONFIG.signedUrlSeconds,
    refreshMarginSeconds: PHOTO_CONFIG.signedUrlRefreshMarginSeconds,
  },
);

/**
 * Sign-out on a shared phone: drop signed URLs and the service worker's photo cache, so the
 * next person can't see the previous user's clothes even offline.
 */
export async function forgetCachedPhotos(): Promise<void> {
  photoUrls.clear();
  if (typeof caches !== 'undefined') await caches.delete(PHOTO_CACHE_NAME);
}

/**
 * A deleted photo must not live on in the service worker's cache. Cache keys are the signed
 * URLs with the token stripped (see vite.config.ts), so they end with "/closet/{path}".
 */
export async function forgetPhotoPaths(paths: readonly string[]): Promise<void> {
  if (typeof caches === 'undefined' || paths.length === 0) return;
  if (!(await caches.has(PHOTO_CACHE_NAME))) return;
  const cache = await caches.open(PHOTO_CACHE_NAME);
  const suffixes = paths.map((path) => `/closet/${path}`);
  const requests = await cache.keys();
  await Promise.all(
    requests
      .filter((request) =>
        suffixes.some((suffix) => new URL(request.url).pathname.endsWith(suffix)),
      )
      .map((request) => cache.delete(request)),
  );
}
