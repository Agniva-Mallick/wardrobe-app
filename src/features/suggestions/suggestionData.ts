import { isOccasionId, type OccasionId } from '@/domain/occasions';
import { toEngineItem, type ItemRow } from '@/engine/items';
import { summariseWeather } from '@/engine/weather';
import type {
  EngineItem,
  IsoDate,
  ItemFeedback,
  SuggestResult,
  Suggestion,
  Weather,
  WearRecord,
} from '@/engine/types';
import type { Json } from '@/lib/supabase/database.types';
import type { DayForecast } from '@/lib/weather/types';

/** The occasion a screen opens with: the user's usual day, if it's one we know. */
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

/**
 * How many days ahead the laundry and the istriwala count as "back by then". A plan for next
 * week shouldn't skip the kurta that's in today's wash. Lent and stored items never count: we
 * can't know when they come back.
 */
export const LAUNDRY_TURNAROUND_DAYS = 3;
const BACK_IN_TIME = new Set(['in_laundry', 'at_ironing']);

/** Closet rows → engine items for a day `daysAhead` from today. */
export function engineItemsFor(rows: readonly ItemRow[], daysAhead: number): EngineItem[] {
  return rows.flatMap((row): EngineItem[] => {
    const item = toEngineItem(row);
    if (!item) return [];
    if (daysAhead >= LAUNDRY_TURNAROUND_DAYS && BACK_IN_TIME.has(item.status)) {
      return [{ ...item, status: 'clean' }];
    }
    return [item];
  });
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

/** A day's weather and where it came from. */
export interface DayWeather {
  /** `forecast` = a real forecast; `typical` = the same dates in an earlier year. */
  kind: 'forecast' | 'typical';
  day: DayForecast;
}

/**
 * What the engine gets: FEELS-LIKE temperatures during the occasion's hours. In humid Indian
 * summers 33°C can feel like 40°C, and that is what decides whether silk is bearable.
 */
export function engineWeather(
  weather: DayWeather | null | undefined,
  window: readonly [number, number],
): Weather | null {
  if (!weather) return null;
  return summariseWeather(
    weather.day.hours.map((h) => ({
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
  weather: DayWeather | null | undefined,
  window: readonly [number, number],
): WeatherSummary | null {
  if (!weather) return null;
  const inWindow = weather.day.hours.filter((h) => h.hour >= window[0] && h.hour < window[1]);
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
// A screen of suggestions, and its log rows
// ---------------------------------------------------------------------------------------------

export type SuggestionSource = 'today' | 'plan';

export interface SuggestionScreen {
  /** source|date|occasion|round: a new key = a new engine run. */
  requestKey: string;
  /** source|date|occasion|outfit keys: the same outfits seen again = the same screen. */
  signature: string;
  source: SuggestionSource;
  /** The day the screen was shown (the shown-log keeps one day at a time). */
  shownOn: IsoDate;
  /** The day the outfits are for (today, or the planned event's date). */
  date: IsoDate;
  occasion: OccasionId;
  weather: Weather | null;
  weatherKind: DayWeather['kind'] | null;
  result: SuggestResult;
  /** Closet version the screen was built from (an empty result is rebuilt when it changes). */
  itemsVersion: number;
  /** Demo items in the closet when the screen was built (their outfits aren't logged). */
  demoItemIds: readonly string[];
}

export function screenSignature(
  source: SuggestionSource,
  date: IsoDate,
  occasion: OccasionId,
  suggestions: readonly Suggestion[],
): string {
  return [source, date, occasion, ...suggestions.map((s) => s.key)].join('|');
}

/** Item ids in an outfit, in display order. */
export function outfitItemIds(suggestion: Suggestion): string[] {
  return suggestion.pieces.map((piece) => piece.item.id);
}

export interface SuggestionEventRow {
  request_id: string;
  source: SuggestionSource;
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
export function suggestionEventRows(
  screen: SuggestionScreen,
  requestId: string,
): SuggestionEventRow[] {
  const demo = new Set(screen.demoItemIds);
  const weather: Json = screen.weather
    ? {
        maxC: screen.weather.maxC,
        minC: screen.weather.minC,
        humidity: screen.weather.humidity,
        rainChance: screen.weather.rainChance,
        // A ranker should know whether the outfit was chosen for a forecast or a guess.
        kind: screen.weatherKind,
      }
    : null;
  return screen.result.suggestions.flatMap((suggestion, index) => {
    const itemIds = outfitItemIds(suggestion);
    if (itemIds.some((id) => demo.has(id))) return [];
    return [
      {
        request_id: requestId,
        source: screen.source,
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
