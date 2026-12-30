import type { SlotId } from '@/domain/categories';
import type { OccasionId } from '@/domain/occasions';

/** Calendar day, `YYYY-MM-DD` (same format as the database's `date` columns). */
export type IsoDate = string;

/** What the engine needs to know about one closet item (built by `toEngineItem`). */
export interface EngineItem {
  id: string;
  /** Display name, e.g. "Navy cotton kurta" (used in reasons and notes). */
  name: string;
  slot: SlotId;
  subcategory: string;
  /** Palette colour ids, main colour first. */
  colors: readonly string[];
  pattern: string | null;
  fabric: string | null;
  style: string;
  formality: number;
  warmth: number;
  status: string;
  archived: boolean;
  favorite: boolean;
  occasionTags: readonly string[];
  lastWornOn: IsoDate | null;
  wearCount: number;
  wearsSinceWash: number;
  wearsBeforeWash: number;
}

/** Weather during the occasion's hours (see `summariseWeather`). */
export interface Weather {
  /** Warmest and coolest (feels-like) temperature in the window, °C. */
  maxC: number;
  minC: number;
  /** Average relative humidity, 0–100. */
  humidity: number;
  /** Highest chance of rain in the window, 0–100. */
  rainChance: number;
}

/** One past wear (from `wear_logs` + `wear_log_items`). */
export interface WearRecord {
  itemId: string;
  wornOn: IsoDate;
  occasion: string | null;
}

/** The user's reactions to past suggestions, per item (from `suggestion_events`). */
export interface ItemFeedback {
  likes: number;
  skips: number;
}

export interface SuggestInput {
  occasion: OccasionId;
  /** The day the outfit is for (today, or a planned date). */
  date: IsoDate;
  /** Null when the forecast isn't available: weather rules and scores are skipped. */
  weather: Weather | null;
  items: readonly EngineItem[];
  history?: readonly WearRecord[];
  feedback?: Readonly<Record<string, ItemFeedback>>;
  /** Items saved for a planned event in the next couple of days (soft penalty). */
  reservedItemIds?: readonly string[];
  /** Same seed + same input = same suggestions. Shuffle passes a new seed. */
  seed: number;
  /** Outfit keys already shown (Shuffle never repeats them). */
  excludeKeys?: readonly string[];
  /** How many outfits to return (default from config). */
  count?: number;
  /**
   * Every outfit must include this item (the item page's "Wear it with"). Its slot decides the
   * templates (a kurta: separates only); a layer or accessory is always worn.
   */
  anchorItemId?: string;
}

/** The rules that can be relaxed, in the order they are relaxed (PLAN.md change 15). */
export type RelaxStep = 'repeat' | 'formality' | 'style' | 'weather';

export type ScoreComponent =
  'colour' | 'formality' | 'weather' | 'freshness' | 'preference' | 'occasionColours';

export interface OutfitPiece {
  slot: SlotId;
  item: EngineItem;
}

export interface Suggestion {
  /** Stable id of the outfit's core pieces (used by Shuffle and for logging). */
  key: string;
  pieces: OutfitPiece[];
  /** 0–1. */
  score: number;
  /** Each component 0–1 (absent when it doesn't apply, e.g. no weather). */
  components: Partial<Record<ScoreComponent, number>>;
  /** 2–3 short plain-English reasons, strongest first. */
  reasons: string[];
  /** Flat numbers logged to `suggestion_events.features` (training data for a ranker). */
  features: Record<string, number>;
}

export interface SuggestResult {
  suggestions: Suggestion[];
  /** Rules that had to be relaxed to find anything (empty when none were). */
  relaxed: RelaxStep[];
  /** Shown above the suggestions when rules were relaxed. */
  note: string | null;
  /** Shown instead of suggestions when nothing works, e.g. "No clean footwear for the gym." */
  missing: string | null;
  engineVersion: string;
}
