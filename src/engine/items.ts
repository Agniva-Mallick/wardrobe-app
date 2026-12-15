import { isSlotId } from '@/domain/categories';
import { itemDisplayName } from '@/domain/itemName';
import type { EngineItem } from './types';

/**
 * The `items` columns the engine reads. Declared here (not imported from the generated
 * Supabase types) so the engine stays independent of the database layer; a real row matches
 * it structurally.
 */
export interface ItemRow {
  id: string;
  name: string | null;
  category: string;
  subcategory: string;
  colors: string[];
  pattern: string | null;
  fabric: string | null;
  style_family: string;
  formality: number;
  warmth: number;
  status: string;
  archived_at: string | null;
  favorite: boolean;
  occasion_tags: string[];
  last_worn_on: string | null;
  wear_count: number;
  wears_since_wash: number;
  wears_before_wash: number;
}

/** Null for a row whose category the engine doesn't know (can't happen with the DB CHECK). */
export function toEngineItem(row: ItemRow): EngineItem | null {
  if (!isSlotId(row.category)) return null;
  return {
    id: row.id,
    name: itemDisplayName(row),
    slot: row.category,
    subcategory: row.subcategory,
    colors: row.colors,
    pattern: row.pattern,
    fabric: row.fabric,
    style: row.style_family,
    formality: row.formality,
    warmth: row.warmth,
    status: row.status,
    archived: row.archived_at !== null,
    favorite: row.favorite,
    occasionTags: row.occasion_tags,
    lastWornOn: row.last_worn_on,
    wearCount: row.wear_count,
    wearsSinceWash: row.wears_since_wash,
    wearsBeforeWash: row.wears_before_wash,
  };
}
