import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { addDays, dayNumber } from '@/engine/dates';
import type { IsoDate } from '@/engine/types';
import { useSession } from '@/features/auth/authContext';
import { supabase } from '@/lib/supabase/client';
import { openMeteoForecast } from '@/lib/weather/openMeteoForecast';
import { typicalDay, typicalSampleRange } from '@/lib/weather/typical';
import type { Coordinates, WeatherProvider } from '@/lib/weather/types';
import { eventIdsFor, logScreenOnce, type SuggestionAction } from './shownLog';
import {
  feedbackFromEvents,
  suggestionEventRows,
  wearRecordsFromLogs,
  type DayWeather,
  type SuggestionScreen,
} from './suggestionData';

/** Wear history the engine looks at (repeat rule: days; same occasion: 30 days). */
const HISTORY_DAYS = 60;
/** Reactions that count as preferences. Older ones say less about today's taste. */
const FEEDBACK_DAYS = 180;
/** A slow forecast must not hold the suggestions back for long; they work without weather. */
const FORECAST_TIMEOUT_MS = 6000;
/** The archive answers a week of hourly history more slowly than a forecast. */
const ARCHIVE_TIMEOUT_MS = 10_000;
/** Open-Meteo forecasts 16 days: today + 15. Later dates get typical weather. */
export const FORECAST_DAYS_AHEAD = 15;

/** The one place that picks the provider (Open-Meteo is non-commercial only: swap it here). */
export const weatherProvider: WeatherProvider = openMeteoForecast;

export const suggestionKeys = {
  weather: (kind: DayWeather['kind'], lat: number, lon: number, date: IsoDate) =>
    ['weather', kind, lat, lon, date] as const,
  history: (userId: string) => ['wear-history', userId] as const,
  feedback: (userId: string) => ['item-feedback', userId] as const,
};

/** Aborts when the caller aborts OR after `ms` (AbortSignal.any isn't on older iPhones). */
function withTimeout(signal: AbortSignal, ms: number): AbortSignal {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, ms);
  signal.addEventListener('abort', () => {
    controller.abort();
  });
  controller.signal.addEventListener('abort', () => {
    clearTimeout(timer);
  });
  return controller.signal;
}

/** Whether `date` is close enough for a real forecast (else: typical weather). */
export function weatherKindFor(date: IsoDate, today: IsoDate): DayWeather['kind'] {
  const ahead = dayNumber(date) - dayNumber(today);
  return ahead >= 0 && ahead <= FORECAST_DAYS_AHEAD ? 'forecast' : 'typical';
}

async function typicalWeather(
  provider: WeatherProvider,
  place: Coordinates,
  date: IsoDate,
  today: IsoDate,
  signal: AbortSignal,
): Promise<DayWeather | null> {
  const { start, end } = typicalSampleRange(date, today);
  const samples = await provider.pastDays(
    place,
    start,
    end,
    withTimeout(signal, ARCHIVE_TIMEOUT_MS),
  );
  const day = typicalDay(date, samples);
  return day ? { kind: 'typical', day } : null;
}

/**
 * The hourly weather for `date` at the user's city: a forecast up to 15 days ahead, otherwise
 * "typical weather" (PLAN change 14: the same dates in an earlier year). Null data = none.
 */
export function useDayWeather(
  place: Coordinates | null,
  date: IsoDate,
  today: IsoDate,
  provider: WeatherProvider = weatherProvider,
) {
  const kind = weatherKindFor(date, today);
  return useQuery({
    queryKey: suggestionKeys.weather(kind, place?.lat ?? 0, place?.lon ?? 0, date),
    queryFn: async ({ signal }): Promise<DayWeather | null> => {
      if (!place) return null;
      if (kind === 'typical') return typicalWeather(provider, place, date, today, signal);
      const day = await provider.forecastDay(place, date, withTimeout(signal, FORECAST_TIMEOUT_MS));
      if (day) return { kind: 'forecast', day };
      // The last forecast day can be missing; a later date then still gets typical weather.
      // Today never does: "no forecast right now" is more honest than last year's numbers.
      return date > today ? typicalWeather(provider, place, date, today, signal) : null;
    },
    enabled: place !== null,
    // Forecasts change slowly, and every request counts against a free, shared API. Last
    // year's weather never changes at all.
    staleTime: kind === 'typical' ? Infinity : 60 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    retry: 1,
  });
}

/** What the user wore in the last ~2 months (wear_logs + wear_log_items, one request). */
export function useWearHistory(today: IsoDate) {
  const userId = useSession().user.id;
  return useQuery({
    queryKey: suggestionKeys.history(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('wear_logs')
        .select('worn_on, occasion, wear_log_items(item_id)')
        .gte('worn_on', addDays(today, -HISTORY_DAYS))
        .order('worn_on', { ascending: false });
      if (error) throw error;
      return wearRecordsFromLogs(data);
    },
  });
}

/** 👍 / Skip counts per item, from past suggestions. */
export function useItemFeedback() {
  const userId = useSession().user.id;
  return useQuery({
    queryKey: suggestionKeys.feedback(userId),
    queryFn: async () => {
      const since = new Date(Date.now() - FEEDBACK_DAYS * 86_400_000).toISOString();
      const { data, error } = await supabase
        .from('suggestion_events')
        .select('item_ids, action')
        .in('action', ['liked', 'skipped'])
        .gte('created_at', since)
        .order('created_at', { ascending: false })
        .limit(1000);
      if (error) throw error;
      return feedbackFromEvents(data);
    },
  });
}

/**
 * Logs each new screen of suggestions to `suggestion_events` (action `shown`), once. Best
 * effort: if it fails (offline), the suggestions still work, and the next visit tries again.
 */
export function useLogShownSuggestions(screen: SuggestionScreen | null) {
  useEffect(() => {
    if (!screen) return;
    const rows = suggestionEventRows(screen, crypto.randomUUID());
    if (rows.length === 0) return;

    logScreenOnce(screen.shownOn, screen.signature, async () => {
      const { data, error } = await supabase
        .from('suggestion_events')
        .insert(rows)
        .select('id, rank');
      if (error) throw error;
      const eventIds: Record<string, string> = {};
      for (const { id, rank } of data) {
        const suggestion = screen.result.suggestions[rank - 1];
        if (suggestion) eventIds[suggestion.key] = id;
      }
      return eventIds;
    }).catch((error: unknown) => {
      console.warn('Could not log suggestions', error);
    });
  }, [screen]);
}

interface ReactInput {
  screen: SuggestionScreen;
  outfitKey: string;
  action: SuggestionAction;
}

/**
 * Wore it / 👍 / Skip on a suggestion: sets `action` and `acted_at` on its logged row (the only
 * columns clients may update). No row (demo outfit, or the log failed) = nothing to do.
 */
export function useReactToSuggestion() {
  const userId = useSession().user.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ screen, outfitKey, action }: ReactInput) => {
      const ids = await eventIdsFor(screen.shownOn, screen.signature)?.catch(() => null);
      const id = ids?.[outfitKey];
      if (!id) return;
      const { error } = await supabase
        .from('suggestion_events')
        .update({ action, acted_at: action === 'shown' ? null : new Date().toISOString() })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: (_data, { action }) => {
      // Likes and skips feed the next suggestions' preference score.
      if (action !== 'worn') {
        void queryClient.invalidateQueries({ queryKey: suggestionKeys.feedback(userId) });
      }
    },
  });
}
