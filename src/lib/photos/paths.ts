/**
 * Storage paths: "{userId}/{itemId}-{version}.webp" and "…-{version}-thumb.webp".
 *
 * The first folder must be the user's id (storage RLS policy). The random version makes every
 * path immutable: replacing a photo writes NEW paths and deletes the old files. Because a path's
 * bytes never change, browsers and the service worker can cache photos for a year without ever
 * showing a stale image.
 */
export function photoExtension(type: string): 'webp' | 'jpg' {
  return type === 'image/webp' ? 'webp' : 'jpg';
}

export function newPhotoPaths(
  userId: string,
  itemId: string,
  types: { full: string; thumb: string },
  version: string = crypto.randomUUID().slice(0, 8),
): { photoPath: string; thumbPath: string } {
  const base = `${userId}/${itemId}-${version}`;
  return {
    photoPath: `${base}.${photoExtension(types.full)}`,
    thumbPath: `${base}-thumb.${photoExtension(types.thumb)}`,
  };
}
