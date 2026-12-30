import type { SlotId } from '@/domain/categories';
import { OCCASIONS, type OccasionId } from '@/domain/occasions';
import { colourHarmony } from './colourHarmony';
import { ENGINE_CONFIG } from './config';
import { candidatesBySlot, layerFits, piecesClash, type Candidate } from './filters';
import { rulesFor, type TemplateId } from './occasionRules';
import { heroItem } from './score';
import type { EngineItem, IsoDate } from './types';

const U = ENGINE_CONFIG.unlocks;

const TEMPLATE_SLOTS: Record<TemplateId, readonly SlotId[]> = {
  separates: ['top', 'bottom', 'footwear'],
  one_piece: ['one_piece', 'footwear'],
};

export interface OccasionCount {
  occasion: OccasionId;
  /** Different outfits with the item, at most `ENGINE_CONFIG.unlocks.maxCount`. */
  count: number;
}

export interface OutfitCounts {
  /** Different outfits over all occasions (one outfit can suit college AND a hangout). */
  total: number;
  byOccasion: OccasionCount[];
}

/**
 * The closet as it could be, not as it is today: everything not deleted counts as clean and
 * not worn lately (the wash and the istriwala give clothes back; lent things come home).
 */
export function wholeCloset(items: readonly EngineItem[]): EngineItem[] {
  return items
    .filter((item) => !item.archived)
    .map((item) => ({ ...item, status: 'clean', lastWornOn: null }));
}

/**
 * How many different outfits the closet can make with this item, per occasion: the core
 * pieces (top + bottom + shoes, or a set or saree + shoes) that pass the occasion's rules
 * WITHOUT relaxing any, never clash, and whose colours go together at least "fairly"
 * (`unlocks.minHarmony`). Weather is left out: this is "how useful is this piece", not
 * "what to wear today". A layer or accessory counts the outfits it can go with.
 *
 * Occasions where the item doesn't fit (or makes nothing) are left out; the rest come in the
 * app's occasion order. Counts stop at `unlocks.maxCount` (a layer in a big closet would
 * otherwise mean enumerating thousands of outfits on a phone, for a number nobody needs).
 */
export function outfitCountsWith(
  anchorId: string,
  items: readonly EngineItem[],
  date: IsoDate,
): OutfitCounts {
  const closet = wholeCloset(items);
  const anchor = closet.find((item) => item.id === anchorId);
  const byOccasion: OccasionCount[] = [];
  const all = new Set<string>();
  if (!anchor) return { total: 0, byOccasion };

  for (const { id: occasion } of OCCASIONS) {
    const rules = rulesFor(occasion);
    const bySlot = candidatesBySlot(closet, { rules, date, weather: null }, new Set());
    const fits = (bySlot.get(anchor.slot) ?? []).some((c) => c.item.id === anchorId);
    if (!fits) continue;
    const count = countFor(anchor, bySlot, rules.templates, all);
    if (count > 0) byOccasion.push({ occasion, count });
  }
  return { total: Math.min(all.size, U.maxCount), byOccasion };
}

function countFor(
  anchor: EngineItem,
  bySlot: ReadonlyMap<SlotId, readonly Candidate[]>,
  templates: readonly TemplateId[],
  all: Set<string>,
): number {
  const extra = anchor.slot === 'layer' || anchor.slot === 'accessory' ? anchor : null;
  let count = 0;
  for (const template of templates) {
    const slots = TEMPLATE_SLOTS[template];
    if (!extra && !slots.includes(anchor.slot)) continue;
    const lists = slots.map((slot) =>
      slot === anchor.slot ? [anchor] : (bySlot.get(slot) ?? []).map((c) => c.item),
    );
    for (const core of combinations(lists)) {
      if (extra?.slot === 'layer' && !layerFits(extra, heroItem(core))) continue;
      const pieces = extra ? [...core, extra] : core;
      if (piecesClash(pieces)) continue;
      if (colourHarmony(pieces).score < U.minHarmony) continue;
      count += 1;
      all.add(
        core
          .map((item) => item.id)
          .sort()
          .join('+'),
      );
      if (count >= U.maxCount) return count;
    }
  }
  return count;
}

/** Every combination, one entry per list, generated lazily (counting can stop early). */
function* combinations<T>(lists: readonly (readonly T[])[]): Generator<T[]> {
  const [first, ...rest] = lists;
  if (first === undefined) {
    yield [];
    return;
  }
  for (const entry of first) {
    for (const tail of combinations(rest)) yield [entry, ...tail];
  }
}
