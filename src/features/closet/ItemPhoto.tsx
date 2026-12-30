import { useState } from 'react';
import { usePhotoUrl } from './usePhotoUrl';

interface ItemPhotoProps {
  path: string | null;
  /** Shown as diagonal bands when there's no photo, and as the placeholder while one loads. */
  colorHex: readonly string[];
  /** '' for tiles whose name is already written next to the photo. */
  alt: string;
  fit?: 'cover' | 'contain';
  className?: string;
}

/** Hard colour stops, e.g. two colours = two halves. */
function colorBands(colors: readonly string[]): string {
  if (colors.length === 0) return '#e7e5e4';
  if (colors.length === 1) return colors[0] ?? '#e7e5e4';
  const step = 100 / colors.length;
  const stops = colors.map((hex, i) => `${hex} ${i * step}% ${(i + 1) * step}%`);
  return `linear-gradient(135deg, ${stops.join(', ')})`;
}

/** A private closet photo, or a tile in the item's colours when it has no photo (or it fails). */
export function ItemPhoto({ path, colorHex, alt, fit = 'cover', className = '' }: ItemPhotoProps) {
  const url = usePhotoUrl(path);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = url !== null && url !== failedUrl;

  return (
    // The ::after outline sits above the photo: white clothes on a white card stay visible.
    <div
      className={`relative overflow-hidden bg-stone-100 after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:ring-1 after:ring-black/10 after:ring-inset ${className}`}
    >
      {!showImage || loadedUrl !== url ? (
        <div
          aria-hidden
          className={`absolute inset-0 ${showImage ? 'opacity-40' : ''}`}
          style={{ background: colorBands(colorHex) }}
        />
      ) : null}
      {showImage ? (
        <img
          src={url}
          alt={alt}
          // CORS mode: in production the photos come from another origin (supabase.co); a
          // no-cors ("opaque") response couldn't be checked or cached by the service worker.
          crossOrigin="anonymous"
          loading="lazy"
          decoding="async"
          onLoad={() => {
            setLoadedUrl(url);
          }}
          onError={() => {
            setFailedUrl(url);
          }}
          className={`absolute inset-0 size-full ${fit === 'cover' ? 'object-cover' : 'object-contain'}`}
        />
      ) : alt !== '' ? (
        <span role="img" aria-label={alt} className="absolute inset-0" />
      ) : null}
    </div>
  );
}
