import { getSubcategory } from '@/domain/categories';
import { itemDisplayName } from '@/domain/itemName';
import type { EngineItem, Weather } from './types';

let counter = 0;

/**
 * An engine item for tests and demo data: type defaults come from the taxonomy (a kurta is
 * ethnic, formality 3, …), everything else is "clean, never worn". Override what matters.
 */
export function makeItem(
  subcategory: string,
  colors: readonly string[],
  overrides: Partial<EngineItem> = {},
): EngineItem {
  const def = getSubcategory(subcategory);
  if (!def) throw new Error(`Unknown subcategory: ${subcategory}`);
  counter += 1;
  const base = {
    id: overrides.id ?? `${subcategory}-${colors.join('-')}-${String(counter)}`,
    slot: def.slot,
    subcategory,
    colors,
    pattern: null,
    fabric: null,
    style: def.style,
    formality: def.formality,
    warmth: def.warmth,
    status: 'clean',
    archived: false,
    favorite: false,
    occasionTags: [],
    lastWornOn: null,
    wearCount: 0,
    wearsSinceWash: 0,
    wearsBeforeWash: def.wearsBeforeWash,
    ...overrides,
  };
  return { ...base, name: overrides.name ?? itemDisplayName({ ...base, name: null }) };
}

export const MILD: Weather = { maxC: 27, minC: 22, humidity: 50, rainChance: 10 };
export const HOT_HUMID: Weather = { maxC: 35, minC: 29, humidity: 75, rainChance: 10 };
export const COLD: Weather = { maxC: 16, minC: 11, humidity: 40, rainChance: 0 };
export const RAINY: Weather = { maxC: 28, minC: 25, humidity: 85, rainChance: 80 };
