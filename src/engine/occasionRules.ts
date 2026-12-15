import type { SubcategoryId } from '@/domain/categories';
import type { ColorId } from '@/domain/colors';
import type { StyleFamilyId } from '@/domain/itemAttributes';
import type { OccasionId } from '@/domain/occasions';

/** `separates` = top + bottom + footwear; `one_piece` = set/saree/dress + footwear. */
export type TemplateId = 'separates' | 'one_piece';

export interface OccasionRules {
  /** Used in sentences: "Right level of dressy for {phrase}". */
  phrase: string;
  /** Allowed formality (1 Lounge … 5 Occasion) and the ideal level. */
  formality: readonly [min: number, max: number];
  target: number;
  styles: readonly StyleFamilyId[];
  /** Added when relaxation step 3 widens the style families. */
  widerStyles: readonly StyleFamilyId[];
  templates: readonly TemplateId[];
  /** Only these subcategories (gym: no jeans). Never relaxed. */
  only?: readonly SubcategoryId[];
  /** Soft colour customs (PLAN change 12): a score, never a filter. */
  colours?: { prefer: readonly ColorId[]; avoid?: readonly ColorId[] };
  /** Local hours whose weather matters (sangeet is in the evening). End is exclusive. */
  hours: readonly [start: number, end: number];
}

const ALL_TEMPLATES = ['separates', 'one_piece'] as const;
const EVERYDAY = ['western', 'fusion', 'ethnic'] as const;
const FESTIVE = ['ethnic', 'fusion'] as const;

/**
 * Engine settings for every occasion in `domain/occasions.ts`. `satisfies Record<OccasionId, …>`
 * makes the build fail if an occasion is added there without rules here.
 */
export const OCCASION_RULES = {
  college: {
    phrase: 'college',
    formality: [1, 3],
    target: 2,
    styles: EVERYDAY,
    widerStyles: ['activewear'],
    templates: ALL_TEMPLATES,
    hours: [9, 17],
  },
  office: {
    phrase: 'the office',
    formality: [2, 4],
    target: 3,
    styles: EVERYDAY,
    widerStyles: [],
    templates: ALL_TEMPLATES,
    hours: [9, 19],
  },
  interview: {
    phrase: 'an interview',
    // Not 5: that's wedding wear (sherwani, lehenga). Western formals first (campus and
    // corporate interviews); a saree or kurta only when no western formal outfit exists.
    formality: [3, 4],
    target: 4,
    styles: ['western'],
    widerStyles: ['ethnic', 'fusion'],
    templates: ALL_TEMPLATES,
    colours: {
      prefer: ['navy', 'grey', 'white', 'sky_blue', 'black'],
      avoid: ['red', 'pink', 'yellow', 'orange', 'mustard', 'purple'],
    },
    hours: [9, 14],
  },
  gym: {
    phrase: 'the gym',
    formality: [1, 2],
    target: 1,
    styles: ['activewear', 'western'],
    widerStyles: [],
    templates: ['separates'],
    only: [
      't_shirt',
      'polo',
      'top',
      'joggers',
      'track_pants',
      'shorts',
      'hoodie',
      'jacket',
      'sports_shoes',
      'sneakers',
      'cap',
      'watch',
      'bag',
    ],
    hours: [6, 10],
  },
  travel: {
    phrase: 'travel',
    formality: [1, 3],
    target: 2,
    styles: EVERYDAY,
    widerStyles: ['activewear'],
    templates: ALL_TEMPLATES,
    hours: [6, 20],
  },
  casual: {
    phrase: 'a casual hangout',
    formality: [1, 3],
    target: 2,
    styles: EVERYDAY,
    widerStyles: ['activewear'],
    templates: ALL_TEMPLATES,
    hours: [12, 20],
  },
  date: {
    phrase: 'a date',
    formality: [2, 4],
    target: 3,
    styles: EVERYDAY,
    widerStyles: [],
    templates: ALL_TEMPLATES,
    hours: [18, 23],
  },
  party: {
    phrase: 'a party',
    formality: [2, 4],
    target: 3,
    styles: ['western', 'fusion'],
    widerStyles: ['ethnic'],
    templates: ALL_TEMPLATES,
    hours: [19, 24],
  },
  college_fest: {
    phrase: 'a college fest',
    formality: [1, 4],
    target: 2,
    styles: EVERYDAY,
    widerStyles: ['activewear'],
    templates: ALL_TEMPLATES,
    hours: [10, 22],
  },
  family_function: {
    phrase: 'a family function',
    formality: [2, 4],
    target: 3,
    styles: FESTIVE,
    widerStyles: ['western'],
    templates: ALL_TEMPLATES,
    hours: [9, 21],
  },
  haldi: {
    phrase: 'haldi',
    formality: [2, 4],
    target: 3,
    styles: FESTIVE,
    widerStyles: ['western'],
    templates: ALL_TEMPLATES,
    colours: { prefer: ['yellow', 'mustard', 'orange'], avoid: ['black'] },
    hours: [9, 14],
  },
  mehendi: {
    phrase: 'mehendi',
    formality: [2, 4],
    target: 3,
    styles: FESTIVE,
    widerStyles: ['western'],
    templates: ALL_TEMPLATES,
    colours: { prefer: ['green', 'olive', 'teal'] },
    hours: [12, 20],
  },
  sangeet: {
    phrase: 'sangeet',
    formality: [3, 5],
    target: 4,
    styles: FESTIVE,
    widerStyles: ['western'],
    templates: ALL_TEMPLATES,
    hours: [18, 24],
  },
  wedding_ceremony: {
    phrase: 'a wedding',
    formality: [4, 5],
    target: 5,
    styles: ['ethnic'],
    widerStyles: ['fusion'],
    templates: ALL_TEMPLATES,
    hours: [17, 24],
  },
  reception: {
    phrase: 'a reception',
    formality: [4, 5],
    target: 4,
    styles: ['ethnic', 'fusion', 'western'],
    widerStyles: [],
    templates: ALL_TEMPLATES,
    hours: [19, 24],
  },
  durga_puja: {
    phrase: 'Durga Puja',
    formality: [2, 5],
    target: 3,
    styles: FESTIVE,
    widerStyles: ['western'],
    templates: ALL_TEMPLATES,
    // Lal-paar sada: red and white (Ashtami).
    colours: { prefer: ['red', 'white', 'cream', 'maroon'] },
    hours: [17, 24],
  },
  diwali: {
    phrase: 'Diwali',
    formality: [3, 5],
    target: 4,
    styles: FESTIVE,
    widerStyles: ['western'],
    templates: ALL_TEMPLATES,
    hours: [18, 24],
  },
  eid: {
    phrase: 'Eid',
    formality: [2, 5],
    target: 3,
    styles: FESTIVE,
    widerStyles: ['western'],
    templates: ALL_TEMPLATES,
    hours: [8, 20],
  },
  holi: {
    phrase: 'Holi',
    formality: [1, 2],
    target: 1,
    styles: EVERYDAY,
    widerStyles: ['activewear'],
    templates: ALL_TEMPLATES,
    colours: { prefer: ['white', 'cream'] },
    hours: [9, 14],
  },
  christmas: {
    phrase: 'Christmas',
    formality: [2, 4],
    target: 3,
    styles: ['western', 'fusion'],
    widerStyles: ['ethnic'],
    templates: ALL_TEMPLATES,
    hours: [18, 24],
  },
  festival_other: {
    phrase: 'the festival',
    formality: [2, 5],
    target: 3,
    styles: FESTIVE,
    widerStyles: ['western'],
    templates: ALL_TEMPLATES,
    hours: [9, 21],
  },
} as const satisfies Record<OccasionId, OccasionRules>;

export function rulesFor(occasion: OccasionId): OccasionRules {
  return OCCASION_RULES[occasion];
}
