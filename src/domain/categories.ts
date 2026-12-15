import type { Formality, StyleFamilyId, Warmth } from './itemAttributes';

/**
 * Clothing taxonomy. A slot is the engine's outfit position and is stored in `items.category`
 * (CHECKed in SQL); subcategory ids are stored in `items.subcategory` and validated only here, so
 * the list can grow without a migration. Never rename an id: change the label instead.
 *
 * Gender-neutral on purpose: a kurta, a saree and a sherwani are all just items.
 */
export const SLOTS = [
  { id: 'top', label: 'Top', plural: 'Tops', washable: true },
  { id: 'bottom', label: 'Bottom', plural: 'Bottoms', washable: true },
  { id: 'one_piece', label: 'One-piece / set', plural: 'Sets', washable: true },
  { id: 'layer', label: 'Layer', plural: 'Layers', washable: true },
  // Never "due for a wash": the wash prompt (slice 6) skips these slots.
  { id: 'footwear', label: 'Footwear', plural: 'Footwear', washable: false },
  { id: 'accessory', label: 'Accessory', plural: 'Accessories', washable: false },
] as const;
export type SlotId = (typeof SLOTS)[number]['id'];

/** Stored for footwear/accessories, whose wash counter is meaningless (DB CHECK: 1–50). */
export const NOT_WASHED = 50;

export interface SubcategoryDef {
  id: string;
  label: string;
  slot: SlotId;
  /** Defaults the tagging form fills in; the user can change each one. */
  style: StyleFamilyId;
  formality: Formality;
  warmth: Warmth;
  wearsBeforeWash: number;
  /** "Back from wash" sends these to the istriwala first (slice 6). */
  needsIroning: boolean;
  /** Extra search words, e.g. "panjabi" (Bengali) finds kurtas. */
  aliases?: readonly string[];
}

const W = NOT_WASHED;

// One row per subcategory reads as a table; Prettier would spread each over 12 lines.
// prettier-ignore
export const SUBCATEGORIES = [
  // Tops
  { id: 'shirt', label: 'Shirt', slot: 'top', style: 'western', formality: 3, warmth: 1, wearsBeforeWash: 1, needsIroning: true },
  { id: 't_shirt', label: 'T-shirt', slot: 'top', style: 'western', formality: 2, warmth: 1, wearsBeforeWash: 1, needsIroning: false, aliases: ['tee', 'tshirt'] },
  { id: 'polo', label: 'Polo', slot: 'top', style: 'western', formality: 2, warmth: 1, wearsBeforeWash: 1, needsIroning: false },
  { id: 'top', label: 'Top', slot: 'top', style: 'western', formality: 2, warmth: 1, wearsBeforeWash: 1, needsIroning: false },
  { id: 'blouse', label: 'Blouse', slot: 'top', style: 'western', formality: 3, warmth: 1, wearsBeforeWash: 1, needsIroning: true },
  { id: 'kurta', label: 'Kurta', slot: 'top', style: 'ethnic', formality: 3, warmth: 1, wearsBeforeWash: 1, needsIroning: true, aliases: ['panjabi', 'punjabi'] },
  { id: 'kurti', label: 'Kurti', slot: 'top', style: 'ethnic', formality: 2, warmth: 1, wearsBeforeWash: 1, needsIroning: true, aliases: ['tunic'] },
  // Bottoms
  { id: 'jeans', label: 'Jeans', slot: 'bottom', style: 'western', formality: 2, warmth: 1, wearsBeforeWash: 4, needsIroning: false },
  { id: 'trousers', label: 'Trousers', slot: 'bottom', style: 'western', formality: 3, warmth: 1, wearsBeforeWash: 2, needsIroning: true, aliases: ['pants', 'formals'] },
  { id: 'chinos', label: 'Chinos', slot: 'bottom', style: 'western', formality: 3, warmth: 1, wearsBeforeWash: 3, needsIroning: true },
  { id: 'shorts', label: 'Shorts', slot: 'bottom', style: 'western', formality: 1, warmth: 1, wearsBeforeWash: 2, needsIroning: false },
  { id: 'skirt', label: 'Skirt', slot: 'bottom', style: 'western', formality: 2, warmth: 1, wearsBeforeWash: 2, needsIroning: false },
  { id: 'palazzo', label: 'Palazzo', slot: 'bottom', style: 'fusion', formality: 2, warmth: 1, wearsBeforeWash: 2, needsIroning: false },
  { id: 'churidar', label: 'Churidar', slot: 'bottom', style: 'ethnic', formality: 3, warmth: 1, wearsBeforeWash: 2, needsIroning: false },
  { id: 'pyjama', label: 'Pyjama', slot: 'bottom', style: 'ethnic', formality: 2, warmth: 1, wearsBeforeWash: 2, needsIroning: false, aliases: ['pajama'] },
  { id: 'dhoti', label: 'Dhoti', slot: 'bottom', style: 'ethnic', formality: 3, warmth: 1, wearsBeforeWash: 1, needsIroning: true, aliases: ['veshti', 'mundu'] },
  { id: 'joggers', label: 'Joggers', slot: 'bottom', style: 'activewear', formality: 1, warmth: 1, wearsBeforeWash: 2, needsIroning: false },
  { id: 'track_pants', label: 'Track pants', slot: 'bottom', style: 'activewear', formality: 1, warmth: 1, wearsBeforeWash: 2, needsIroning: false, aliases: ['trackpants'] },
  // One-pieces and sets
  { id: 'dress', label: 'Dress', slot: 'one_piece', style: 'western', formality: 3, warmth: 1, wearsBeforeWash: 1, needsIroning: false },
  { id: 'jumpsuit', label: 'Jumpsuit', slot: 'one_piece', style: 'western', formality: 3, warmth: 1, wearsBeforeWash: 1, needsIroning: false },
  { id: 'co_ord_set', label: 'Co-ord set', slot: 'one_piece', style: 'western', formality: 3, warmth: 1, wearsBeforeWash: 1, needsIroning: false, aliases: ['coord', 'matching set'] },
  { id: 'saree', label: 'Saree', slot: 'one_piece', style: 'ethnic', formality: 4, warmth: 1, wearsBeforeWash: 1, needsIroning: true, aliases: ['sari'] },
  { id: 'salwar_suit', label: 'Salwar suit', slot: 'one_piece', style: 'ethnic', formality: 3, warmth: 1, wearsBeforeWash: 1, needsIroning: true, aliases: ['salwar kameez', 'anarkali'] },
  { id: 'kurta_set', label: 'Kurta set', slot: 'one_piece', style: 'ethnic', formality: 3, warmth: 1, wearsBeforeWash: 1, needsIroning: true, aliases: ['panjabi set', 'kurta pyjama'] },
  { id: 'lehenga_set', label: 'Lehenga set', slot: 'one_piece', style: 'ethnic', formality: 5, warmth: 2, wearsBeforeWash: 3, needsIroning: false, aliases: ['lehenga', 'ghagra', 'chaniya choli'] },
  { id: 'sherwani', label: 'Sherwani', slot: 'one_piece', style: 'ethnic', formality: 5, warmth: 2, wearsBeforeWash: 3, needsIroning: false, aliases: ['achkan'] },
  // Layers
  { id: 'jacket', label: 'Jacket', slot: 'layer', style: 'western', formality: 2, warmth: 2, wearsBeforeWash: 8, needsIroning: false },
  { id: 'blazer', label: 'Blazer', slot: 'layer', style: 'western', formality: 4, warmth: 2, wearsBeforeWash: 6, needsIroning: false, aliases: ['suit jacket', 'coat'] },
  { id: 'hoodie', label: 'Hoodie', slot: 'layer', style: 'western', formality: 1, warmth: 2, wearsBeforeWash: 4, needsIroning: false, aliases: ['sweatshirt'] },
  { id: 'sweater', label: 'Sweater', slot: 'layer', style: 'western', formality: 2, warmth: 3, wearsBeforeWash: 4, needsIroning: false, aliases: ['cardigan', 'pullover', 'jumper'] },
  { id: 'nehru_jacket', label: 'Nehru jacket', slot: 'layer', style: 'ethnic', formality: 4, warmth: 2, wearsBeforeWash: 6, needsIroning: false, aliases: ['modi jacket', 'bandhgala'] },
  { id: 'shawl', label: 'Shawl', slot: 'layer', style: 'ethnic', formality: 3, warmth: 3, wearsBeforeWash: 8, needsIroning: false },
  { id: 'dupatta', label: 'Dupatta', slot: 'layer', style: 'ethnic', formality: 3, warmth: 1, wearsBeforeWash: 3, needsIroning: true, aliases: ['chunni', 'odhni'] },
  { id: 'stole', label: 'Stole', slot: 'layer', style: 'fusion', formality: 2, warmth: 1, wearsBeforeWash: 4, needsIroning: false, aliases: ['scarf'] },
  // Footwear
  { id: 'sneakers', label: 'Sneakers', slot: 'footwear', style: 'western', formality: 2, warmth: 1, wearsBeforeWash: W, needsIroning: false, aliases: ['shoes', 'trainers'] },
  { id: 'sports_shoes', label: 'Sports shoes', slot: 'footwear', style: 'activewear', formality: 1, warmth: 1, wearsBeforeWash: W, needsIroning: false, aliases: ['running shoes'] },
  { id: 'formal_shoes', label: 'Formal shoes', slot: 'footwear', style: 'western', formality: 4, warmth: 1, wearsBeforeWash: W, needsIroning: false, aliases: ['oxfords', 'derby', 'brogues'] },
  { id: 'loafers', label: 'Loafers', slot: 'footwear', style: 'western', formality: 3, warmth: 1, wearsBeforeWash: W, needsIroning: false },
  { id: 'sandals', label: 'Sandals', slot: 'footwear', style: 'western', formality: 2, warmth: 1, wearsBeforeWash: W, needsIroning: false, aliases: ['floaters'] },
  { id: 'kolhapuri', label: 'Kolhapuri', slot: 'footwear', style: 'ethnic', formality: 2, warmth: 1, wearsBeforeWash: W, needsIroning: false, aliases: ['chappal'] },
  { id: 'juttis', label: 'Juttis', slot: 'footwear', style: 'ethnic', formality: 3, warmth: 1, wearsBeforeWash: W, needsIroning: false, aliases: ['jutti', 'mojari'] },
  { id: 'heels', label: 'Heels', slot: 'footwear', style: 'western', formality: 4, warmth: 1, wearsBeforeWash: W, needsIroning: false, aliases: ['pumps', 'wedges'] },
  { id: 'flats', label: 'Flats', slot: 'footwear', style: 'western', formality: 2, warmth: 1, wearsBeforeWash: W, needsIroning: false, aliases: ['bellies', 'ballerinas'] },
  { id: 'slippers', label: 'Slippers', slot: 'footwear', style: 'western', formality: 1, warmth: 1, wearsBeforeWash: W, needsIroning: false, aliases: ['flip flops', 'chappal'] },
  // Accessories
  { id: 'watch', label: 'Watch', slot: 'accessory', style: 'western', formality: 3, warmth: 1, wearsBeforeWash: W, needsIroning: false },
  { id: 'belt', label: 'Belt', slot: 'accessory', style: 'western', formality: 3, warmth: 1, wearsBeforeWash: W, needsIroning: false },
  { id: 'bag', label: 'Bag', slot: 'accessory', style: 'western', formality: 2, warmth: 1, wearsBeforeWash: W, needsIroning: false, aliases: ['handbag', 'backpack', 'clutch', 'potli'] },
  { id: 'cap', label: 'Cap', slot: 'accessory', style: 'western', formality: 1, warmth: 1, wearsBeforeWash: W, needsIroning: false, aliases: ['hat'] },
  { id: 'sunglasses', label: 'Sunglasses', slot: 'accessory', style: 'western', formality: 2, warmth: 1, wearsBeforeWash: W, needsIroning: false, aliases: ['shades'] },
  { id: 'jewellery', label: 'Jewellery', slot: 'accessory', style: 'ethnic', formality: 4, warmth: 1, wearsBeforeWash: W, needsIroning: false, aliases: ['jewelry', 'earrings', 'necklace', 'bangles', 'jhumka'] },
] as const satisfies readonly SubcategoryDef[];

export type SubcategoryId = (typeof SUBCATEGORIES)[number]['id'];
/** A subcategory whose id is known to be one of ours (for typed pickers). */
export type Subcategory = SubcategoryDef & { id: SubcategoryId };

const slotById = new Map<string, (typeof SLOTS)[number]>(SLOTS.map((slot) => [slot.id, slot]));
const subById = new Map<string, SubcategoryDef>(SUBCATEGORIES.map((sub) => [sub.id, sub]));

export const isSlotId = (id: string): id is SlotId => slotById.has(id);
export const isSubcategoryId = (id: string): id is SubcategoryId => subById.has(id);

export function getSubcategory(id: string): SubcategoryDef | undefined {
  return subById.get(id);
}

export function subcategoriesFor(slot: SlotId): Subcategory[] {
  return SUBCATEGORIES.filter((sub) => sub.slot === slot);
}

export function slotLabel(id: string): string {
  return slotById.get(id)?.label ?? id;
}

export function isWashableSlot(id: string): boolean {
  return slotById.get(id)?.washable ?? true;
}

/** Label for a stored subcategory id; unknown ids (removed later) fall back to the raw id. */
export function subcategoryLabel(id: string): string {
  return subById.get(id)?.label ?? id.replaceAll('_', ' ');
}
