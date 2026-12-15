/**
 * Photo pipeline settings (PLAN.md change 4: real closets are 80–100 items, so keep files small).
 * No imports: vite.config.ts reads PHOTO_CACHE_NAME from here for the service worker.
 */
export const PHOTO_CONFIG = {
  /** Longest side in px. Big enough for a phone screen, ~50–150 KB as WebP. */
  full: { maxSide: 800, webpQuality: 0.75, jpegQuality: 0.8 },
  /** Grid tiles: 3 columns on a phone are ~120 CSS px, so 256 px stays sharp at 2× density. */
  thumb: { maxSide: 256, webpQuality: 0.75, jpegQuality: 0.8 },
  /** Colour detection runs on a tiny copy: 64 px is plenty for "what colours", and fast. */
  colorSampleMaxSide: 64,
  /** Refuse obviously wrong picks (videos, RAW files) before decoding them. */
  maxInputBytes: 40 * 1024 * 1024,
  /** Signed URLs for the private bucket: re-signed when less than the margin is left. */
  signedUrlSeconds: 60 * 60,
  signedUrlRefreshMarginSeconds: 5 * 60,
  /** Photo paths are never reused (see paths.ts), so a file can be cached for a year. */
  cacheControlSeconds: 365 * 24 * 60 * 60,
} as const;

/** Service-worker cache for closet photos (vite.config.ts); cleared on sign-out. */
export const PHOTO_CACHE_NAME = 'closet-photos';
