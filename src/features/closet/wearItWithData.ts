import type { OccasionId } from '@/domain/occasions';
import type { OccasionCount } from '@/engine/unlocks';

/**
 * Which occasion "Wear it with" opens on: one the item is tagged for, else the user's usual
 * day, else the occasion with the most outfits (the first, on a tie). Null when the item
 * makes no outfit for any occasion.
 */
export function startingOccasion(
  counts: readonly OccasionCount[],
  tags: readonly string[],
  usual: OccasionId,
): OccasionId | null {
  const fits = new Map<string, OccasionId>(counts.map((c) => [c.occasion, c.occasion]));
  for (const tag of tags) {
    const tagged = fits.get(tag);
    if (tagged) return tagged;
  }
  if (fits.has(usual)) return usual;
  let best: OccasionCount | undefined;
  for (const entry of counts) if (!best || entry.count > best.count) best = entry;
  return best?.occasion ?? null;
}

/** "1 outfit", "14 outfits", "99+ outfits" (counting stops at `max`). */
export function outfitsLabel(count: number, max: number): string {
  if (count >= max) return `${String(max)}+ outfits`;
  return count === 1 ? '1 outfit' : `${String(count)} outfits`;
}
