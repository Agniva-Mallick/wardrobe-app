import { getSubcategory, isWashableSlot } from '@/domain/categories';
import { isOccasionId, type OccasionId } from '@/domain/occasions';
import { summariseWeather } from '@/engine/weather';
import type {
  IsoDate,
  ItemFeedback,
  SuggestResult,
  Suggestion,
  Weather,
  WearRecord,
} from '@/engine/types';
import type { DayForecast } from '@/lib/weather/types';
import type { Json } from '@/lib/supabase/database.types';

/** The occasion Today opens with: the user's usual day, if it's one we know. */
export function defaultOccasion(saved: string | null | undefined): OccasionId {
  return saved && isOccasionId(saved) ? saved : 'college';
}

// ---------------------------------------------------------------------------------------------
// Engine input from database rows
// ---------------------------------------------------------------------------------------------

export interface WearLogRow {
  worn_on: string;
  occasion: string | null;
  wear_log_items: { item_id: string }[];
}

/** One record per item per log (what the engine's repeat and same-occasion rules read). */
export function wearRecordsFromLogs(logs: readonly WearLogRow[]): WearRecord[] {
  return logs.flatMap((log) =>
    log.wear_log_items.map((entry) => ({
      itemId: entry.item_id,
      wornOn: log.worn_on,
      occasion: log.occasion,
    })),
  );
}

export interface ReactionRow {
  item_ids: string[];
  action: string;
}

/** 👍 and Skip counts per item, across every suggestion it was part of. */
export function feedbackFromEvents(rows: readonly ReactionRow[]): Record<string, ItemFeedback> {
  const feedback: Record<string, ItemFeedback> = {};
  for (const row of rows) {
    if (row.action !== 'liked' && row.action !== 'skipped') continue;
    for (const id of row.item_ids) {
      const entry = (feedback[id] ??= { likes: 0, skips: 0 });
      if (row.action === 'liked') entry.likes += 1;
      else entry.skips += 1;
    }
  }
  return feedback;
}

// ---------------------------------------------------------------------------------------------
// Weather
// ---------------------------------------------------------------------------------------------

/**
 * What the engine gets: FEELS-LIKE temperatures during the occasion's hours. In humid Indian
 * summers 33°C can feel like 40°C, and that is what decides whether silk is bearable.
 */
export function engineWeather(
  day: DayForecast | null | undefined,
  window: readonly [number, number],
): Weather | null {
  if (!day) return null;
  return summariseWeather(
    day.hours.map((h) => ({
      hour: h.hour,
      temperatureC: h.feelsLikeC,
      humidity: h.humidity,
      rainChance: h.rainChance,
    })),
    window,
  );
}

export interface WeatherSummary {
  /** Air temperature range, °C (rounded). */
  minC: number;
  maxC: number;
  /** Highest feels-like, shown only when it differs from the air maximum. */
  feelsMaxC: number;
  rainChance: number;
  humidity: number;
}

/** What the weather card shows: the same hours as the engine, air temperature first. */
export function weatherSummary(
  day: DayForecast | null | undefined,
  window: readonly [number, number],
): WeatherSummary | null {
  if (!day) return null;
  const inWindow = day.hours.filter((h) => h.hour >= window[0] && h.hour < window[1]);
  if (inWindow.length === 0) return null;
  const air = inWindow.map((h) => h.temperatureC);
  return {
    minC: Math.round(Math.min(...air)),
    maxC: Math.round(Math.max(...air)),
    feelsMaxC: Math.round(Math.max(...inWindow.map((h) => h.feelsLikeC))),
    rainChance: Math.round(Math.max(...inWindow.map((h) => h.rainChance))),
    humidity: Math.round(inWindow.reduce((sum, h) => sum + h.humidity, 0) / inWindow.length),
  };
}

/** [8, 17] → "8 am – 5 pm" (end hour is exclusive in the rules, shown as the end time). */
export function hoursLabel([start, end]: readonly [number, number]): string {
  const label = (hour: number) => {
    const h = hour % 24;
    if (h === 0) return 'midnight';
    if (h === 12) return 'noon';
    return h < 12 ? `${String(h)} am` : `${String(h - 12)} pm`;
  };
  return `${label(start)} – ${label(end)}`;
}

// ---------------------------------------------------------------------------------------------
// The screen of three suggestions, and its log rows
// ---------------------------------------------------------------------------------------------

export interface TodayScreen {
  /** date|occasion|round(|closet version): a new key = a new engine run. */
  requestKey: string;
  /** date|occasion|outfit keys: the same three outfits seen again = the same screen. */
  signature: string;
  date: IsoDate;
  occasion: OccasionId;
  weather: Weather | null;
  result: SuggestResult;
  /** Closet version the screen was built from (an empty result is rebuilt when it changes). */
  itemsVersion: number;
  /** Demo items in the closet when the screen was built (their outfits aren't logged). */
  demoItemIds: readonly string[];
}

export function screenSignature(
  date: IsoDate,
  occasion: OccasionId,
  suggestions: readonly Suggestion[],
): string {
  return [date, occasion, ...suggestions.map((s) => s.key)].join('|');
}

/** Item ids in an outfit, in display order. */
export function outfitItemIds(suggestion: Suggestion): string[] {
  return suggestion.pieces.map((piece) => piece.item.id);
}

export interface SuggestionEventRow {
  request_id: string;
  source: 'today';
  engine_version: string;
  occasion: string;
  target_date: string;
  weather: Json;
  item_ids: string[];
  features: Record<string, number>;
  score: number;
  rank: number;
}

/**
 * Rows for `suggestion_events`, one per outfit, sharing a request id (the "query group" a
 * learning-to-rank model needs). Outfits with a demo item are NOT logged: the training data
 * should describe the user's real clothes and real choices.
 */
export function suggestionEventRows(screen: TodayScreen, requestId: string): SuggestionEventRow[] {
  const demo = new Set(screen.demoItemIds);
  const weather: Json = screen.weather
    ? {
        maxC: screen.weather.maxC,
        minC: screen.weather.minC,
        humidity: screen.weather.humidity,
        rainChance: screen.weather.rainChance,
      }
    : null;
  return screen.result.suggestions.flatMap((suggestion, index) => {
    const itemIds = outfitItemIds(suggestion);
    if (itemIds.some((id) => demo.has(id))) return [];
    return [
      {
        request_id: requestId,
        source: 'today' as const,
        engine_version: screen.result.engineVersion,
        occasion: screen.occasion,
        target_date: screen.date,
        weather,
        item_ids: itemIds,
        features: suggestion.features,
        score: suggestion.score,
        rank: index + 1,
      },
    ];
  });
}

// ---------------------------------------------------------------------------------------------
// Laundry
// ---------------------------------------------------------------------------------------------

interface LaundryItem {
  id: string;
  category: string;
  subcategory: string;
}

/**
 * Items to suggest washing after a wear. Footwear and accessories never go in the wash (their
 * limit is a placeholder 50), so they are left out even if the database says "due".
 */
export function washPromptIds(dueIds: readonly string[], items: readonly LaundryItem[]): string[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  return dueIds.filter((id) => {
    const item = byId.get(id);
    return item !== undefined && isWashableSlot(item.category);
  });
}

/**
 * "Back from the wash" (PLAN change 13): things that need ironing (shirts, kurtas, sarees, …,
 * per subcategory) go to the istriwala, everything else straight back into the closet.
 */
export function backFromWash(items: readonly LaundryItem[]): {
  toIroning: string[];
  toClean: string[];
} {
  const toIroning: string[] = [];
  const toClean: string[] = [];
  for (const item of items) {
    if (getSubcategory(item.subcategory)?.needsIroning) toIroning.push(item.id);
    else toClean.push(item.id);
  }
  return { toIroning, toClean };
}
