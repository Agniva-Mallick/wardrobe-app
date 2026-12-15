import { getSubcategory, isSlotId, subcategoryLabel, type SlotId } from '@/domain/categories';
import { colorLabel, isColorId, type ColorId } from '@/domain/colors';
import {
  fabricLabel,
  isItemStatusId,
  isStyleFamilyId,
  patternLabel,
  statusInfo,
  styleFamilyLabel,
  type ItemStatusId,
  type StyleFamilyId,
} from '@/domain/itemAttributes';
import { itemDisplayName } from '@/domain/itemName';
import type { Item } from '@/lib/supabase/types';

/** Closet filters. Kept in the URL (?slot=top&status=clean) so Back from an item keeps them. */
export interface ClosetFilters {
  q: string;
  slot: SlotId | null;
  status: ItemStatusId | null;
  style: StyleFamilyId | null;
  color: ColorId | null;
}

export const NO_FILTERS: ClosetFilters = {
  q: '',
  slot: null,
  status: null,
  style: null,
  color: null,
};

export function filtersFromParams(params: URLSearchParams): ClosetFilters {
  const pick = <T extends string>(key: string, guard: (value: string) => value is T): T | null => {
    const value = params.get(key);
    return value !== null && guard(value) ? value : null;
  };
  return {
    q: params.get('q') ?? '',
    slot: pick('slot', isSlotId),
    status: pick('status', isItemStatusId),
    style: pick('style', isStyleFamilyId),
    color: pick('color', isColorId),
  };
}

export function filtersToParams(filters: ClosetFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.q.trim() !== '') params.set('q', filters.q);
  for (const key of ['slot', 'status', 'style', 'color'] as const) {
    const value = filters[key];
    if (value !== null) params.set(key, value);
  }
  return params;
}

export function hasActiveFilters(filters: ClosetFilters): boolean {
  return filtersToParams(filters).size > 0;
}

/** Everything a search can match: name, type (and aliases like "panjabi"), colours, fabric… */
function searchText(item: Item): string {
  return [
    itemDisplayName(item),
    subcategoryLabel(item.subcategory),
    ...(getSubcategory(item.subcategory)?.aliases ?? []),
    ...item.colors.map(colorLabel),
    item.fabric ? fabricLabel(item.fabric) : '',
    item.pattern ? patternLabel(item.pattern) : '',
    styleFamilyLabel(item.style_family),
    statusInfo(item.status).label,
    item.lent_to ?? '',
  ]
    .join(' ')
    .toLowerCase();
}

/** Every word typed must appear somewhere ("navy kurta", "riya" for lent items). */
export function filterItems(items: readonly Item[], filters: ClosetFilters): Item[] {
  const words = filters.q.toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter(
    (item) =>
      (filters.slot === null || item.category === filters.slot) &&
      (filters.status === null || item.status === filters.status) &&
      (filters.style === null || item.style_family === filters.style) &&
      (filters.color === null || item.colors.includes(filters.color)) &&
      (words.length === 0 || words.every((word) => searchText(item).includes(word))),
  );
}
