import {
  getSubcategory,
  isSlotId,
  isSubcategoryId,
  isWashableSlot,
  NOT_WASHED,
  type SlotId,
  type SubcategoryId,
} from '@/domain/categories';
import { getColor, isColorId, type ColorId } from '@/domain/colors';
import {
  isFabricId,
  isPatternId,
  isStyleFamilyId,
  type FabricId,
  type Formality,
  type PatternId,
  type StyleFamilyId,
  type Warmth,
} from '@/domain/itemAttributes';
import { isOccasionId, type OccasionId } from '@/domain/occasions';
import type { DetectedColor } from '@/lib/photos/detectColors';
import type { Item, ItemInsert } from '@/lib/supabase/types';

/** What the tagging form edits. Becomes an `items` row via draftToRow(). */
export interface ItemDraft {
  /** '' means "use the automatic name" (e.g. "Navy cotton kurta"). */
  name: string;
  slot: SlotId | null;
  subcategory: SubcategoryId | null;
  /** Named colour + the measured hex from the photo (or the palette hex when picked by hand). */
  colors: { id: ColorId; hex: string }[];
  pattern: PatternId | null;
  fabric: FabricId | null;
  style: StyleFamilyId;
  formality: Formality;
  warmth: Warmth;
  wearsBeforeWash: number;
  occasionTags: OccasionId[];
  favorite: boolean;
}

/** Fields a subcategory pre-fills (until the user changes them). */
export const DEFAULTED_FIELDS = ['style', 'formality', 'warmth', 'wearsBeforeWash'] as const;
export type DefaultedField = (typeof DEFAULTED_FIELDS)[number];

export const MAX_COLORS = 5; // DB CHECK on items.colors

export function emptyDraft(): ItemDraft {
  return {
    name: '',
    slot: null,
    subcategory: null,
    colors: [],
    pattern: null,
    fabric: null,
    style: 'western',
    formality: 2,
    warmth: 1,
    wearsBeforeWash: 1,
    occasionTags: [],
    favorite: false,
  };
}

export function colorsFromDetection(detected: readonly DetectedColor[]): ItemDraft['colors'] {
  return detected.slice(0, MAX_COLORS).map((color) => ({ id: color.id, hex: color.hex }));
}

/** Pick a subcategory: fill the defaults the user hasn't touched yet. */
export function withSubcategory(
  draft: ItemDraft,
  id: SubcategoryId,
  touched: ReadonlySet<DefaultedField>,
): ItemDraft {
  const sub = getSubcategory(id);
  if (!sub) return draft;
  return {
    ...draft,
    slot: sub.slot,
    subcategory: id,
    style: touched.has('style') ? draft.style : sub.style,
    formality: touched.has('formality') ? draft.formality : sub.formality,
    warmth: touched.has('warmth') ? draft.warmth : sub.warmth,
    wearsBeforeWash: touched.has('wearsBeforeWash') ? draft.wearsBeforeWash : sub.wearsBeforeWash,
  };
}

/**
 * Bulk add: the next card starts with the previous item's type and fine-tune values (people
 * photograph a pile of shirts, then a pile of jeans). Colours, pattern, fabric, name, favourite
 * and occasions describe one particular item, so they start empty.
 */
export function carryForward(previous: ItemDraft): ItemDraft {
  return {
    ...emptyDraft(),
    slot: previous.slot,
    subcategory: previous.subcategory,
    style: previous.style,
    formality: previous.formality,
    warmth: previous.warmth,
    wearsBeforeWash: previous.wearsBeforeWash,
  };
}

const clampInt = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.round(value)));

/** An existing row back into the form. Values the app no longer knows are dropped, not kept. */
export function draftFromItem(item: Item): ItemDraft {
  const colors = item.colors.flatMap((id, i) =>
    isColorId(id) ? [{ id, hex: item.color_hex[i] ?? getColor(id)?.hex ?? '#888888' }] : [],
  );
  return {
    name: item.name ?? '',
    slot: isSlotId(item.category) ? item.category : null,
    subcategory: isSubcategoryId(item.subcategory) ? item.subcategory : null,
    colors,
    pattern: item.pattern && isPatternId(item.pattern) ? item.pattern : null,
    fabric: item.fabric && isFabricId(item.fabric) ? item.fabric : null,
    style: isStyleFamilyId(item.style_family) ? item.style_family : 'western',
    formality: clampInt(item.formality, 1, 5) as Formality,
    warmth: clampInt(item.warmth, 1, 3) as Warmth,
    wearsBeforeWash: item.wears_before_wash,
    occasionTags: item.occasion_tags.filter(isOccasionId),
    favorite: item.favorite,
  };
}

export type DraftProblem = 'subcategory' | 'colors';

export function draftProblems(draft: ItemDraft): DraftProblem[] {
  const problems: DraftProblem[] = [];
  if (draft.subcategory === null) problems.push('subcategory');
  if (draft.colors.length === 0) problems.push('colors');
  return problems;
}

/** Columns the form owns. Photos, status and wear counters are written elsewhere. */
export type DraftRow = Pick<
  ItemInsert,
  | 'name'
  | 'category'
  | 'subcategory'
  | 'colors'
  | 'color_hex'
  | 'pattern'
  | 'fabric'
  | 'style_family'
  | 'formality'
  | 'warmth'
  | 'wears_before_wash'
  | 'occasion_tags'
  | 'favorite'
>;

export function draftToRow(draft: ItemDraft): DraftRow {
  const sub = draft.subcategory ? getSubcategory(draft.subcategory) : undefined;
  if (!sub) throw new Error('draftToRow: pick a subcategory first');
  const name = draft.name.trim().slice(0, 80);
  return {
    name: name === '' ? null : name,
    category: sub.slot,
    subcategory: sub.id,
    colors: draft.colors.slice(0, MAX_COLORS).map((color) => color.id),
    color_hex: draft.colors.slice(0, MAX_COLORS).map((color) => color.hex),
    pattern: draft.pattern,
    fabric: draft.fabric,
    style_family: draft.style,
    formality: draft.formality,
    warmth: draft.warmth,
    wears_before_wash: isWashableSlot(sub.slot)
      ? clampInt(draft.wearsBeforeWash, 1, 50)
      : NOT_WASHED,
    occasion_tags: draft.occasionTags,
    favorite: draft.favorite,
  };
}
