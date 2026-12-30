import type { SlotId, SubcategoryId } from '@/domain/categories';
import type { ColorId } from '@/domain/colors';
import type { FabricId } from '@/domain/itemAttributes';
import type { ScoreComponent } from './types';

/** Western tops and one-pieces (what a blazer or a hoodie can go over). */
const WESTERN_MAIN = [
  'shirt',
  't_shirt',
  'polo',
  'top',
  'blouse',
  'dress',
  'jumpsuit',
  'co_ord_set',
] as const satisfies readonly SubcategoryId[];

/**
 * Every weight and threshold the outfit engine uses. Change behaviour here, not in the code.
 * Scores are 0–1; an outfit's score is the weighted mean of the components that apply.
 */
export const ENGINE_CONFIG = {
  /** Logged with every suggestion, so later training data knows which rules produced it. */
  version: '1.1.0',
  outfitsPerRequest: 3,
  /** Best items kept per slot before combining (8 × 8 × 8 = 512 outfits at most). */
  candidatesPerSlot: 8,
  /** Two suggestions may share at most this many pieces (accessories don't count). */
  maxSharedPieces: 1,
  /** Each suggestion has its own top / one-piece (not the same dress with other shoes). */
  distinctMainPiece: true as boolean,

  weights: {
    colour: 0.3,
    formality: 0.2,
    weather: 0.2,
    freshness: 0.15,
    preference: 0.1,
    occasionColours: 0.15,
  } satisfies Record<ScoreComponent, number>,

  /** Seeded random nudge (±half of this) so Shuffle and near-ties don't always come out the same. */
  jitter: 0.02,
  /** An optional layer or accessory is added only if the outfit score rises by at least this. */
  optionalMinGain: 0.01,
  /** Without a forecast, don't add optional layers warmer than this (no surprise sweaters). */
  noForecastMaxLayerWarmth: 2,
  /** Multiplier for an item allowed in only because a rule was relaxed (prefer rule-abiding). */
  relaxedItemFactor: 0.85,
  /** Multiplier for an outfit using an item saved for an upcoming planned event. */
  reservedFactor: 0.6,
  /** Shuffle: an outfit whose top / one-piece was already shown ranks lower (not excluded). */
  shownMainPieceFactor: 0.9,

  /** "Goes into N outfits" on the item page (`outfitCountsWith`). */
  unlocks: {
    /**
     * Colours must go together at least this well to count: one accent, tonal, analogous,
     * complementary and triadic pairs (0.65+) do; a clash (0.35) or two bold patterns don't.
     */
    minHarmony: 0.6,
    /** Counting stops here; the page shows "99+". */
    maxCount: 99,
  },

  /** Hard repeat rule: days that must pass before an item is suggested again (PLAN change 8). */
  minDaysBetweenWears: {
    top: 2,
    bottom: 1,
    one_piece: 2,
    layer: 1,
    footwear: 0,
    accessory: 0,
  } satisfies Record<SlotId, number>,

  formality: {
    /** Fit = 1 − distance from the occasion's target / span. */
    span: 3,
    /** Accessories matter half as much as clothes. */
    accessoryWeight: 0.5,
    /** Relaxation step 2 widens the occasion's range by this much on each side. */
    relaxBy: 1,
    /** Shoes and accessories suit a wider range: this many levels away still counts as exact. */
    looseSlotTolerance: 1,
    /** A piece outside the occasion's style families (sneakers at haldi) fits this much less. */
    offStyleFactor: 0.6,
  },

  freshness: {
    /** Not worn for this many days = fully fresh. */
    freshAfterDays: 14,
    /** Worn to the same occasion this recently = extra penalty (people remember). */
    sameOccasionDays: 30,
    sameOccasionFactor: 0.4,
    /** Worn as often as its wash count allows but still marked clean. */
    dueForWashFactor: 0.6,
    /** How much each slot counts: nobody notices the same watch twice. */
    slotWeight: {
      top: 1,
      bottom: 0.6,
      one_piece: 1,
      layer: 0.5,
      footwear: 0.2,
      accessory: 0,
    } satisfies Record<SlotId, number>,
  },

  preference: {
    base: 0.5,
    favourite: 0.3,
    perLike: 0.1,
    maxLikes: 0.2,
    perSkip: 0.05,
    maxSkips: 0.2,
    /** The user tagged the item for this occasion. */
    occasionTag: 0.2,
  },

  colour: {
    /** Palette neutrals plus these go with anything (metallics act as neutrals). */
    extraNeutrals: ['gold'] satisfies ColorId[] as readonly string[],
    /** Brown shoes and belts are neutral too; a brown kurta is not. */
    footwearNeutrals: ['brown'] satisfies ColorId[] as readonly string[],
    /**
     * Position on the artist's (red-yellow-blue) colour wheel, in degrees. Stylists'
     * "complementary" means this wheel (red ↔ green, blue ↔ orange, yellow ↔ purple), not
     * CIELAB hue angles, where red and green are only ~100° apart.
     */
    wheel: {
      red: 0,
      maroon: 350,
      pink: 345,
      orange: 60,
      brown: 45,
      mustard: 100,
      yellow: 120,
      olive: 150,
      green: 180,
      teal: 210,
      blue: 240,
      sky_blue: 240,
      purple: 290,
    } as Readonly<Record<string, number>>,
    /** Classic, never wrong (white shirt, grey trousers); one accent colour is still best. */
    allNeutral: 0.95,
    oneAccent: 1,
    /** Same colour, or CIEDE2000 below `tonalDeltaE` (maroon + red). */
    tonal: 0.85,
    tonalDeltaE: 15,
    /** Neighbours on the wheel (up to two 30° steps apart). */
    analogousDegrees: 60,
    analogous: 0.9,
    /** Opposite on the wheel (180° ± tolerance): pink + green, maroon + bottle green. */
    complementaryTolerance: 30,
    complementary: 0.85,
    /** A third of the wheel apart (120° ± tolerance): red + yellow, orange + green. */
    triadicTolerance: 15,
    triadic: 0.65,
    clash: 0.35,
    /** Three or more accent colours: the weakest pair's score × this. */
    busyFactor: 0.8,
    /** Two bold patterns (checks + florals) in one outfit. */
    twoBoldPatternsFactor: 0.25,
  },

  occasionColours: {
    /** The top / one-piece is in a customary colour. */
    primaryMatch: 1,
    /** Only a supporting piece or a secondary colour is (below `reasons.minScore`: no reason). */
    secondaryMatch: 0.7,
    noMatch: 0.4,
    avoided: 0.1,
  },

  weather: {
    /** Hard rule: no warmth-3 items (sweaters, shawls) at or above this. */
    heatExcludeWarmC: 32,
    /** "Hot": warmer items score lower and fabrics matter. */
    hotC: 30,
    /** "Warm" (from here up to hotC): a hoodie is already too much in Indian weather. */
    warmC: 26,
    /** Hot and at least this humid: breathable fabrics are rewarded. */
    humidPercent: 60,
    /** Below this, an outfit needs something warm on top (warmth ≥ 2). */
    coldC: 18,
    coldMinWarmth: 2,
    /** Hard rule when cold: bare legs. A sweater over shorts at 12°C is not an outfit. */
    coldAvoidHard: ['shorts'] satisfies SubcategoryId[] as readonly string[],
    /** Hard rule: no suede at or above this chance of rain. */
    rainHardPercent: 60,
    rainSoftPercent: 40,
    rainAvoidHard: ['suede'] satisfies FabricId[] as readonly string[],
    rainAvoidSoft: [
      'silk',
      'velvet',
      'satin',
      'suede',
      'chiffon',
    ] satisfies FabricId[] as readonly string[],
    rainSoftFactor: 0.5,
    /** Warmth fit when hot, indexed by warmth 1–3. */
    hotWarmth: [1, 0.35, 0],
    /** Warmth fit when cold: clothes and layers separately (a warm layer is what matters). */
    coldWarmth: [0.7, 1, 1],
    coldLayerWarmth: [0.3, 0.85, 1],
    warmWarmth: [1, 0.7, 0.3],
    mildWarmth: [1, 1, 0.7],
    /** Cold, and nothing warm on top (only possible after relaxing the weather rule). */
    noWarmLayerFactor: 0.3,
    /** How well a fabric breathes in humid heat (unknown fabric = `unknownFabric`). */
    breathability: {
      cotton: 1,
      linen: 1,
      khadi: 1,
      chiffon: 0.8,
      rayon: 0.8,
      georgette: 0.7,
      silk: 0.6,
      knit: 0.5,
      denim: 0.5,
      polyester: 0.4,
      satin: 0.4,
      leather: 0.3,
      suede: 0.3,
      wool: 0.1,
      velvet: 0.1,
    } satisfies Record<FabricId, number> as Readonly<Record<string, number>>,
    breathableAtLeast: 1,
    unknownFabric: 0.8,
  },

  reasons: {
    max: 3,
    /** A component must score at least this to be given as a reason. */
    minScore: 0.75,
    /** "Dressed right for …" only for dressy occasions; for college it says nothing. */
    formalityFromTarget: 4,
    /**
     * Reasons are ranked by weight × score × priority. "Right level of dressy" is true of
     * almost every suggestion, so it comes last; occasion colours are the most telling.
     */
    priority: {
      colour: 1,
      formality: 0.5,
      weather: 1,
      freshness: 1,
      preference: 1,
      occasionColours: 1.2,
    } satisfies Record<ScoreComponent, number>,
  },

  pairing: {
    /** Pieces that never go together, whatever the scores say. Never relaxed. */
    clashes: [
      [
        ['kurta', 'kurti'],
        ['shorts', 'track_pants', 'joggers'],
      ],
      [['kurta'], ['skirt']],
      [
        ['shirt', 't_shirt', 'polo', 'top', 'blouse'],
        ['churidar', 'pyjama', 'dhoti'],
      ],
      [
        ['sherwani', 'lehenga_set', 'saree'],
        ['sneakers', 'sports_shoes', 'slippers'],
      ],
      [
        ['shorts', 'track_pants', 'joggers'],
        ['formal_shoes', 'heels'],
      ],
      // Nothing to put a belt on: long tunics, sets, drapes and drawstring bottoms.
      [
        ['belt'],
        [
          'kurta',
          'sherwani',
          'kurta_set',
          'salwar_suit',
          'saree',
          'lehenga_set',
          'pyjama',
          'churidar',
          'dhoti',
          'track_pants',
          'joggers',
        ],
      ],
    ] satisfies [SubcategoryId[], SubcategoryId[]][] as readonly (readonly [
      readonly string[],
      readonly string[],
    ])[],
    /**
     * What each layer can go over (the outfit's top or one-piece). A layer not listed goes over
     * anything. No blazer over a saree, no dupatta with a shirt, nothing over a sherwani.
     */
    layerOver: {
      blazer: WESTERN_MAIN,
      jacket: [...WESTERN_MAIN, 'kurti'],
      hoodie: ['shirt', 't_shirt', 'polo', 'top'],
      sweater: [...WESTERN_MAIN, 'kurta', 'kurti', 'kurta_set', 'salwar_suit'],
      nehru_jacket: ['kurta', 'kurta_set', 'shirt'],
      shawl: [
        ...WESTERN_MAIN,
        'kurta',
        'kurti',
        'kurta_set',
        'salwar_suit',
        'saree',
        'lehenga_set',
      ],
      dupatta: ['kurta', 'kurti', 'salwar_suit'],
      stole: [...WESTERN_MAIN, 'kurta', 'kurti', 'salwar_suit'],
    } satisfies Partial<Record<SubcategoryId, readonly SubcategoryId[]>> as Readonly<
      Record<string, readonly string[] | undefined>
    >,
  },
} as const;

export type EngineConfig = typeof ENGINE_CONFIG;
