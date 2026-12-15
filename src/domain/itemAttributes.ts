/**
 * Item attributes other than category and colour. IDs are stored in the database, so never
 * rename an id; change the label instead. Statuses and style families are also CHECKed in SQL
 * (supabase/migrations/…_core_schema.sql); patterns and fabrics are validated only here.
 */

export const STYLE_FAMILIES = [
  { id: 'western', label: 'Western' },
  { id: 'ethnic', label: 'Ethnic' },
  { id: 'fusion', label: 'Fusion' },
  // So "gym" never suggests jeans (PLAN.md change 11).
  { id: 'activewear', label: 'Activewear' },
] as const;
export type StyleFamilyId = (typeof STYLE_FAMILIES)[number]['id'];

/** 1–5, matched against each occasion's formality range by the engine (slice 5). */
export const FORMALITY_LEVELS = [
  { value: 1, label: 'Lounge' },
  { value: 2, label: 'Casual' },
  { value: 3, label: 'Smart' },
  { value: 4, label: 'Formal' },
  { value: 5, label: 'Occasion' },
] as const;
export type Formality = (typeof FORMALITY_LEVELS)[number]['value'];

/** 1–3: how warm the item is to wear (heat and cold rules in slice 5). */
export const WARMTH_LEVELS = [
  { value: 1, label: 'Light' },
  { value: 2, label: 'Medium' },
  { value: 3, label: 'Warm' },
] as const;
export type Warmth = (typeof WARMTH_LEVELS)[number]['value'];

/** Where the item is in real life. Only `clean` items are ever suggested. */
export const ITEM_STATUSES = [
  { id: 'clean', label: 'Clean', short: 'Clean' },
  { id: 'in_laundry', label: 'In laundry', short: 'Laundry' },
  { id: 'at_ironing', label: 'At istriwala', short: 'Istri' },
  { id: 'lent', label: 'Lent', short: 'Lent' },
  { id: 'stored', label: 'Stored (off-season)', short: 'Stored' },
] as const;
export type ItemStatusId = (typeof ITEM_STATUSES)[number]['id'];

/** `bold` patterns count against "at most one bold pattern per outfit" (slice 5). */
export const PATTERNS = [
  { id: 'solid', label: 'Solid', bold: false },
  { id: 'striped', label: 'Striped', bold: false },
  { id: 'checked', label: 'Checked', bold: true },
  { id: 'printed', label: 'Printed', bold: true },
  { id: 'floral', label: 'Floral', bold: true },
  { id: 'ethnic_print', label: 'Block print', bold: true },
  { id: 'embroidered', label: 'Embroidered', bold: false },
  { id: 'graphic', label: 'Graphic', bold: true },
] as const;
export type PatternId = (typeof PATTERNS)[number]['id'];

export const FABRICS = [
  { id: 'cotton', label: 'Cotton' },
  { id: 'linen', label: 'Linen' },
  { id: 'khadi', label: 'Khadi' },
  { id: 'denim', label: 'Denim' },
  { id: 'silk', label: 'Silk' },
  { id: 'chiffon', label: 'Chiffon' },
  { id: 'georgette', label: 'Georgette' },
  { id: 'rayon', label: 'Rayon' },
  { id: 'polyester', label: 'Polyester' },
  { id: 'knit', label: 'Knit' },
  { id: 'wool', label: 'Wool' },
  { id: 'velvet', label: 'Velvet' },
  { id: 'satin', label: 'Satin' },
  { id: 'leather', label: 'Leather' },
  { id: 'suede', label: 'Suede' },
] as const;
export type FabricId = (typeof FABRICS)[number]['id'];

function lookup<T extends { id: string }>(list: readonly T[]) {
  const map = new Map<string, T>(list.map((entry) => [entry.id, entry]));
  return {
    has: (id: string): boolean => map.has(id),
    get: (id: string): T | undefined => map.get(id),
  };
}

const styles = lookup(STYLE_FAMILIES);
const statuses = lookup(ITEM_STATUSES);
const patterns = lookup(PATTERNS);
const fabrics = lookup(FABRICS);

export const isStyleFamilyId = (id: string): id is StyleFamilyId => styles.has(id);
export const isItemStatusId = (id: string): id is ItemStatusId => statuses.has(id);
export const isPatternId = (id: string): id is PatternId => patterns.has(id);
export const isFabricId = (id: string): id is FabricId => fabrics.has(id);

export const styleFamilyLabel = (id: string): string => styles.get(id)?.label ?? id;
export const statusInfo = (id: string) => statuses.get(id) ?? { id, label: id, short: id };
export const patternLabel = (id: string): string => patterns.get(id)?.label ?? id;
export const fabricLabel = (id: string): string => fabrics.get(id)?.label ?? id;

export function formalityLabel(value: number): string {
  return FORMALITY_LEVELS.find((level) => level.value === value)?.label ?? String(value);
}

export function warmthLabel(value: number): string {
  return WARMTH_LEVELS.find((level) => level.value === value)?.label ?? String(value);
}

/**
 * Fields to change together with a status. Sending an item to the laundry resets its wear
 * counter (it's about to be washed); `lent_to` only means something while the item is lent.
 */
export function statusChange(
  status: ItemStatusId,
  lentTo: string | null = null,
): { status: ItemStatusId; lent_to: string | null; wears_since_wash?: 0 } {
  const name = lentTo?.trim() ?? '';
  return {
    status,
    lent_to: status === 'lent' && name !== '' ? name.slice(0, 60) : null,
    ...(status === 'in_laundry' ? { wears_since_wash: 0 as const } : {}),
  };
}
