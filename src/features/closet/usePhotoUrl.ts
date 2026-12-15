import { useQuery } from '@tanstack/react-query';
import { PHOTO_CONFIG } from '@/lib/photos/config';
import { photoUrls } from '@/lib/photos/photoUrls';

/**
 * A signed URL for a private closet photo. Tiles that mount together are signed in ONE request
 * (photoUrls batches them), and a URL is reused until it's close to expiry. When it's renewed
 * the token changes but the path doesn't, so the service worker still serves the cached bytes.
 */
export function usePhotoUrl(path: string | null) {
  const freshMs =
    (PHOTO_CONFIG.signedUrlSeconds - PHOTO_CONFIG.signedUrlRefreshMarginSeconds) * 1000;
  const { data } = useQuery({
    queryKey: ['photo-url', path],
    queryFn: () => photoUrls.get(path ?? ''),
    enabled: path !== null,
    staleTime: freshMs,
    gcTime: freshMs,
    retry: 1,
  });
  return path === null ? null : (data ?? null);
}
