import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newPhotoPaths, photoExtension } from './paths';
import { encodeWithFallback } from './processPhoto';
import { createSignedUrlCache } from './signedUrlCache';

describe('createSignedUrlCache', () => {
  let clock = 0;
  const sign = vi.fn((paths: string[]) =>
    Promise.resolve(new Map(paths.map((path) => [path, `https://x/${path}?token=${clock}`]))),
  );
  const make = () =>
    createSignedUrlCache(sign, {
      expiresInSeconds: 3600,
      refreshMarginSeconds: 300,
      now: () => clock,
    });

  beforeEach(() => {
    vi.useFakeTimers();
    clock = 0;
    sign.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('merges requests made together into one signing call', async () => {
    const cache = make();
    const urls = Promise.all([cache.get('u/a.webp'), cache.get('u/b.webp'), cache.get('u/a.webp')]);
    await vi.runAllTimersAsync();
    expect(await urls).toEqual([
      'https://x/u/a.webp?token=0',
      'https://x/u/b.webp?token=0',
      'https://x/u/a.webp?token=0',
    ]);
    expect(sign).toHaveBeenCalledTimes(1);
    expect(sign).toHaveBeenCalledWith(['u/a.webp', 'u/b.webp'], 3600);
  });

  it('reuses a URL until it is close to expiry, then signs a new one', async () => {
    const cache = make();
    const first = cache.get('u/a.webp');
    await vi.runAllTimersAsync();
    await first;

    clock = 50 * 60 * 1000; // 10 min left: still reused (same URL = browser cache hit)
    await expect(cache.get('u/a.webp')).resolves.toBe('https://x/u/a.webp?token=0');
    expect(sign).toHaveBeenCalledTimes(1);

    clock = 56 * 60 * 1000; // under the 5 min margin: re-sign
    const renewed = cache.get('u/a.webp');
    await vi.runAllTimersAsync();
    await expect(renewed).resolves.toBe(`https://x/u/a.webp?token=${56 * 60 * 1000}`);
    expect(sign).toHaveBeenCalledTimes(2);
  });

  it('rejects paths the server did not sign, and forgets everything on clear()', async () => {
    sign.mockResolvedValueOnce(new Map([['u/a.webp', 'https://x/a']]));
    const cache = make();
    const ok = cache.get('u/a.webp');
    const missing = cache.get('u/gone.webp');
    const missingExpectation = expect(missing).rejects.toThrow('u/gone.webp');
    await vi.runAllTimersAsync();
    await expect(ok).resolves.toBe('https://x/a');
    await missingExpectation;

    cache.clear();
    const again = cache.get('u/a.webp');
    await vi.runAllTimersAsync();
    await again;
    expect(sign).toHaveBeenCalledTimes(2);
  });
});

describe('newPhotoPaths', () => {
  it('puts files in the user’s folder with a version, so paths are never reused', () => {
    expect(
      newPhotoPaths('user-1', 'item-9', { full: 'image/webp', thumb: 'image/webp' }, 'v1'),
    ).toEqual({ photoPath: 'user-1/item-9-v1.webp', thumbPath: 'user-1/item-9-v1-thumb.webp' });
    const a = newPhotoPaths('u', 'i', { full: 'image/webp', thumb: 'image/webp' });
    const b = newPhotoPaths('u', 'i', { full: 'image/webp', thumb: 'image/webp' });
    expect(a.photoPath).not.toBe(b.photoPath);
  });

  it('uses .jpg for the JPEG fallback', () => {
    expect(photoExtension('image/jpeg')).toBe('jpg');
    expect(photoExtension('image/webp')).toBe('webp');
  });
});

describe('encodeWithFallback', () => {
  const quality = { webpQuality: 0.75, jpegQuality: 0.8 };

  it('uses WebP when the browser can encode it', async () => {
    const toBlob = vi.fn((type: string) => Promise.resolve(new Blob(['x'], { type })));
    const blob = await encodeWithFallback(toBlob, quality);
    expect(blob.type).toBe('image/webp');
    expect(toBlob).toHaveBeenCalledTimes(1);
    expect(toBlob).toHaveBeenCalledWith('image/webp', 0.75);
  });

  it('falls back to JPEG when it silently gets a PNG back (Safari)', async () => {
    const toBlob = vi.fn((type: string) =>
      Promise.resolve(new Blob(['x'], { type: type === 'image/webp' ? 'image/png' : type })),
    );
    const blob = await encodeWithFallback(toBlob, quality);
    expect(blob.type).toBe('image/jpeg');
    expect(toBlob).toHaveBeenLastCalledWith('image/jpeg', 0.8);
  });
});
