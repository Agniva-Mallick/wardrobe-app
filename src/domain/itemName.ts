import { subcategoryLabel } from './categories';
import { colorLabel } from './colors';
import { fabricLabel, patternLabel } from './itemAttributes';

/** The fields a display name is built from (structurally matches an `items` row). */
export interface NameParts {
  name: string | null;
  subcategory: string;
  colors: readonly string[];
  pattern: string | null;
  fabric: string | null;
}

/**
 * What to call an item: the user's own name if they gave one, else e.g. "Navy checked cotton
 * shirt". Derived on display (not stored), so fixing a colour also fixes the name.
 */
export function itemDisplayName(item: NameParts): string {
  const own = item.name?.trim();
  if (own) return own;

  const type = subcategoryLabel(item.subcategory);
  const used = new Set(type.toLowerCase().split(' '));
  // Skip a word the name already has: colour "denim" + fabric "denim" + "jeans" → "Denim jeans".
  const words = [
    item.colors[0] ? colorLabel(item.colors[0]) : null,
    item.pattern && item.pattern !== 'solid' ? patternLabel(item.pattern) : null,
    item.fabric ? fabricLabel(item.fabric) : null,
  ].filter((word): word is string => {
    if (word === null || used.has(word.toLowerCase())) return false;
    used.add(word.toLowerCase());
    return true;
  });

  const text = [...words, type].join(' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
