import { getSubcategory, type SubcategoryId } from '@/domain/categories';
import { getColor, type ColorId } from '@/domain/colors';
import type {
  FabricId,
  Formality,
  ItemStatusId,
  PatternId,
  StyleFamilyId,
  Warmth,
} from '@/domain/itemAttributes';
import { addDays } from '../dates';
import { toEngineItem } from '../items';
import type { EngineItem, IsoDate } from '../types';

/**
 * Two demo closets (PLAN.md change 9) so the engine and the Today screen can be tried without
 * photographing 30 clothes. Items have no photo: the closet shows their colour bands. Wear
 * dates are relative ("worn 3 days ago") and turned into real dates when loaded.
 */
export interface DemoItem {
  subcategory: SubcategoryId;
  colors: readonly ColorId[];
  pattern?: PatternId;
  fabric?: FabricId;
  style?: StyleFamilyId;
  formality?: Formality;
  warmth?: Warmth;
  favorite?: boolean;
  status?: ItemStatusId;
  lentTo?: string;
  wornDaysAgo?: number;
}

// One item per line reads as a list; Prettier would spread each over several lines.
// prettier-ignore
const MENSWEAR: readonly DemoItem[] = [
  // Tops
  { subcategory: 'shirt', colors: ['white'], fabric: 'cotton', wornDaysAgo: 3 },
  { subcategory: 'shirt', colors: ['sky_blue'], fabric: 'cotton', status: 'at_ironing' },
  { subcategory: 'shirt', colors: ['navy', 'white'], pattern: 'checked', fabric: 'cotton', wornDaysAgo: 9 },
  { subcategory: 'polo', colors: ['navy'], fabric: 'cotton', wornDaysAgo: 16 },
  { subcategory: 't_shirt', colors: ['black'], fabric: 'cotton', wornDaysAgo: 1 },
  { subcategory: 't_shirt', colors: ['grey'], fabric: 'cotton', status: 'in_laundry' },
  { subcategory: 't_shirt', colors: ['olive'], pattern: 'graphic', fabric: 'cotton', wornDaysAgo: 5 },
  { subcategory: 'kurta', colors: ['maroon'], fabric: 'cotton', favorite: true, wornDaysAgo: 24 },
  { subcategory: 'kurta', colors: ['cream', 'gold'], pattern: 'embroidered', fabric: 'silk', formality: 4 },
  { subcategory: 'kurta', colors: ['yellow'], fabric: 'khadi' },
  { subcategory: 'kurta', colors: ['white'], fabric: 'cotton', wornDaysAgo: 40 },
  // Bottoms
  { subcategory: 'jeans', colors: ['denim'], fabric: 'denim', wornDaysAgo: 1 },
  { subcategory: 'jeans', colors: ['black'], fabric: 'denim', wornDaysAgo: 6 },
  { subcategory: 'chinos', colors: ['beige'], fabric: 'cotton', wornDaysAgo: 12 },
  { subcategory: 'trousers', colors: ['grey'], fabric: 'polyester' },
  { subcategory: 'pyjama', colors: ['white'], fabric: 'cotton' },
  { subcategory: 'churidar', colors: ['cream'], fabric: 'silk', formality: 4 },
  { subcategory: 'shorts', colors: ['navy'], fabric: 'cotton' },
  { subcategory: 'track_pants', colors: ['black'], fabric: 'polyester' },
  // Sets
  { subcategory: 'sherwani', colors: ['maroon', 'gold'], pattern: 'embroidered', fabric: 'silk' },
  { subcategory: 'kurta_set', colors: ['green'], fabric: 'cotton' },
  // Layers
  { subcategory: 'blazer', colors: ['navy'], fabric: 'wool', favorite: true },
  { subcategory: 'nehru_jacket', colors: ['beige'], fabric: 'silk' },
  { subcategory: 'hoodie', colors: ['grey'], fabric: 'knit' },
  { subcategory: 'sweater', colors: ['maroon'], fabric: 'wool' },
  { subcategory: 'jacket', colors: ['denim'], fabric: 'denim', status: 'lent', lentTo: 'Rohan' },
  // Footwear
  { subcategory: 'sneakers', colors: ['white'] },
  { subcategory: 'formal_shoes', colors: ['black'], fabric: 'leather' },
  { subcategory: 'loafers', colors: ['brown'], fabric: 'suede' },
  { subcategory: 'kolhapuri', colors: ['brown'], fabric: 'leather' },
  { subcategory: 'juttis', colors: ['gold'] },
  { subcategory: 'sports_shoes', colors: ['grey'] },
  // Accessories
  { subcategory: 'watch', colors: ['black'] },
  { subcategory: 'belt', colors: ['brown'], fabric: 'leather' },
];

// prettier-ignore
const WOMENSWEAR: readonly DemoItem[] = [
  // Tops
  { subcategory: 'shirt', colors: ['white'], fabric: 'cotton', wornDaysAgo: 4 },
  { subcategory: 'top', colors: ['black'], fabric: 'rayon', wornDaysAgo: 1 },
  { subcategory: 'top', colors: ['pink'], pattern: 'floral', fabric: 'georgette' },
  { subcategory: 't_shirt', colors: ['grey'], fabric: 'cotton' },
  { subcategory: 'blouse', colors: ['sky_blue'], fabric: 'polyester', wornDaysAgo: 18 },
  { subcategory: 'kurti', colors: ['yellow'], pattern: 'ethnic_print', fabric: 'cotton' },
  { subcategory: 'kurti', colors: ['teal'], fabric: 'cotton', favorite: true, wornDaysAgo: 8 },
  { subcategory: 'kurti', colors: ['white', 'blue'], pattern: 'ethnic_print', fabric: 'cotton', status: 'in_laundry' },
  // Bottoms
  { subcategory: 'jeans', colors: ['denim'], fabric: 'denim', wornDaysAgo: 1 },
  { subcategory: 'trousers', colors: ['black'], fabric: 'polyester' },
  { subcategory: 'palazzo', colors: ['white'], fabric: 'rayon' },
  { subcategory: 'churidar', colors: ['white'], fabric: 'cotton' },
  { subcategory: 'skirt', colors: ['navy'], fabric: 'cotton' },
  { subcategory: 'joggers', colors: ['black'], fabric: 'knit' },
  // Sets
  { subcategory: 'saree', colors: ['white', 'red'], fabric: 'cotton' },
  { subcategory: 'saree', colors: ['green', 'gold'], fabric: 'silk', favorite: true },
  { subcategory: 'saree', colors: ['blue'], fabric: 'chiffon', wornDaysAgo: 30 },
  { subcategory: 'lehenga_set', colors: ['maroon', 'gold'], pattern: 'embroidered', fabric: 'silk' },
  { subcategory: 'salwar_suit', colors: ['pink'], fabric: 'cotton', wornDaysAgo: 12 },
  { subcategory: 'salwar_suit', colors: ['mustard'], fabric: 'cotton', status: 'at_ironing' },
  { subcategory: 'dress', colors: ['black'], fabric: 'polyester' },
  { subcategory: 'dress', colors: ['sky_blue'], pattern: 'floral', fabric: 'cotton', formality: 2 },
  // Layers
  { subcategory: 'blazer', colors: ['black'], fabric: 'polyester' },
  { subcategory: 'sweater', colors: ['beige'], fabric: 'wool' },
  { subcategory: 'jacket', colors: ['denim'], fabric: 'denim' },
  { subcategory: 'dupatta', colors: ['cream', 'gold'], fabric: 'chiffon' },
  { subcategory: 'shawl', colors: ['maroon'], fabric: 'wool', status: 'stored' },
  // Footwear
  { subcategory: 'sneakers', colors: ['white'] },
  { subcategory: 'flats', colors: ['beige'] },
  { subcategory: 'heels', colors: ['black'] },
  { subcategory: 'juttis', colors: ['gold'], favorite: true },
  { subcategory: 'sports_shoes', colors: ['grey'] },
  // Accessories
  { subcategory: 'jewellery', colors: ['gold'] },
  { subcategory: 'bag', colors: ['brown'], fabric: 'leather' },
];

export const DEMO_CLOSETS = {
  menswear: { label: 'Menswear-leaning', items: MENSWEAR },
  womenswear: { label: 'Womenswear-leaning', items: WOMENSWEAR },
} as const;

export type DemoClosetId = keyof typeof DEMO_CLOSETS;
export const DEMO_CLOSET_IDS = Object.keys(DEMO_CLOSETS) as DemoClosetId[];

/** An `items` row to insert (the database fills in id, user_id and timestamps). */
export interface DemoRow {
  name: null;
  category: string;
  subcategory: string;
  colors: string[];
  color_hex: string[];
  pattern: string | null;
  fabric: string | null;
  style_family: string;
  formality: number;
  warmth: number;
  status: string;
  lent_to: string | null;
  favorite: boolean;
  wears_before_wash: number;
  wears_since_wash: number;
  wear_count: number;
  last_worn_on: string | null;
  occasion_tags: string[];
  is_demo: true;
}

export function demoRows(closet: DemoClosetId, today: IsoDate): DemoRow[] {
  return DEMO_CLOSETS[closet].items.map((item) => {
    const def = getSubcategory(item.subcategory);
    if (!def) throw new Error(`Unknown demo subcategory ${item.subcategory}`);
    const worn = item.wornDaysAgo;
    return {
      name: null,
      category: def.slot,
      subcategory: item.subcategory,
      colors: [...item.colors],
      color_hex: item.colors.map((id) => getColor(id)?.hex ?? '#888888'),
      pattern: item.pattern ?? null,
      fabric: item.fabric ?? null,
      style_family: item.style ?? def.style,
      formality: item.formality ?? def.formality,
      warmth: item.warmth ?? def.warmth,
      status: item.status ?? 'clean',
      lent_to: item.status === 'lent' ? (item.lentTo ?? null) : null,
      favorite: item.favorite ?? false,
      wears_before_wash: def.wearsBeforeWash,
      wears_since_wash: 0,
      // Rough history so "not worn in 3 weeks" has something to say.
      wear_count: worn === undefined ? 0 : 3,
      last_worn_on: worn === undefined ? null : addDays(today, -worn),
      occasion_tags: [],
      is_demo: true,
    };
  });
}

/** The demo closet as engine items (for `npm run engine:demo` and tests). */
export function demoEngineItems(closet: DemoClosetId, today: IsoDate): EngineItem[] {
  return demoRows(closet, today).flatMap((row, index) => {
    const item = toEngineItem({ ...row, id: `${closet}-${String(index)}`, archived_at: null });
    return item ? [item] : [];
  });
}
