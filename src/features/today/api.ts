import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { addDays } from '@/engine/dates';
import type { IsoDate } from '@/engine/types';
import { useSession } from '@/features/auth/authContext';
import { itemKeys } from '@/features/closet/api';
import { supabase } from '@/lib/supabase/client';
import type { Item } from '@/lib/supabase/types';
import { openMeteoForecast } from '@/lib/weather/openMeteoForecast';
import type { Coordinates, WeatherProvider } from '@/lib/weather/types';
import { eventIdsFor, logScreenOnce, type SuggestionAction } from './shownLog';
import {
  feedbackFromEvents,
  suggestionEventRows,
  wearRecordsFromLogs,
  type TodayScreen,
} from './todayData';

/** Wear history the engine looks at (repeat rule: days; same occasion: 30 days). */
const HISTORY_DAYS = 60;
/** Reactions that count as preferences. Older ones say less about today's taste. */
const FEEDBACK_DAYS = 180;
/** A slow forecast must not hold the suggestions back for long; they work without weather. */
const FORECAST_TIMEOUT_MS = 6000;

/** The one place that picks the provider (Open-Meteo is non-commercial only: swap it here). */
export const weatherProvider: WeatherProvider = openMeteoForecast;

export const todayKeys = {
  forecast: (lat: number, lon: number, date: IsoDate) => ['forecast', lat, lon, date] as const,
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

/** The day's hourly forecast at the user's city; null data = no forecast for that day. */
export function useForecast(
  place: Coordinates | null,
  date: IsoDate,
  provider: WeatherProvider = weatherProvider,
) {
  return useQuery({
    queryKey: todayKeys.forecast(place?.lat ?? 0, place?.lon ?? 0, date),
    queryFn: ({ signal }) =>
      place ? provider.forecastDay(place, date, withTimeout(signal, FORECAST_TIMEOUT_MS)) : null,
    enabled: place !== null,
    // Forecasts change slowly, and every request counts against a free, shared API.
    staleTime: 60 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    retry: 1,
  });
}

/** What the user wore in the last ~2 months (wear_logs + wear_log_items, one request). */
export function useWearHistory(today: IsoDate) {
  const userId = useSession().user.id;
  return useQuery({
    queryKey: todayKeys.history(userId),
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
    queryKey: todayKeys.feedback(userId),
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

interface LogWearInput {
  itemIds: readonly string[];
  wornOn: IsoDate;
  occasion: string | null;
}

/**
 * "Wore it" / "Log what I wore" → the `log_wear()` function (one transaction: the log, its items
 * and each item's counters; at most once per item per day). Optimistic: the closet shows the new
 * "last worn" at once. Returns the items now due for a wash.
 */
export function useLogWear() {
  const userId = useSession().user.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ itemIds, wornOn, occasion }: LogWearInput) => {
      const { data, error } = await supabase.rpc('log_wear', {
        p_item_ids: [...itemIds],
        p_worn_on: wornOn,
        ...(occasion ? { p_occasion: occasion } : {}),
      });
      if (error) throw error;
      const row = data[0];
      return {
        // Null when every item was already logged for that day (a double tap is harmless).
        wearLogId: (row?.wear_log_id as string | null | undefined) ?? null,
        dueForWash: row?.due_for_wash ?? [],
      };
    },
    onMutate: async ({ itemIds, wornOn }) => {
      await queryClient.cancelQueries({ queryKey: itemKeys.all(userId) });
      const worn = new Set(itemIds);
      queryClient.setQueryData<Item[]>(itemKeys.all(userId), (items) =>
        items?.map((item) => {
          // Same rule as the database: an item counts once per day.
          if (!worn.has(item.id) || item.last_worn_on === wornOn) return item;
          return {
            ...item,
            wear_count: item.wear_count + 1,
            wears_since_wash: item.wears_since_wash + 1,
            last_worn_on:
              item.last_worn_on && item.last_worn_on > wornOn ? item.last_worn_on : wornOn,
          };
        }),
      );
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: itemKeys.all(userId) });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: todayKeys.history(userId) });
    },
  });
}

/**
 * Logs each new screen of suggestions to `suggestion_events` (action `shown`), once. Best
 * effort: if it fails (offline), the suggestions still work, and the next visit tries again.
 */
export function useLogShownSuggestions(screen: TodayScreen | null) {
  useEffect(() => {
    if (!screen) return;
    const rows = suggestionEventRows(screen, crypto.randomUUID());
    if (rows.length === 0) return;

    logScreenOnce(screen.date, screen.signature, async () => {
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
  screen: TodayScreen;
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
      const ids = await eventIdsFor(screen.date, screen.signature)?.catch(() => null);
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
        void queryClient.invalidateQueries({ queryKey: todayKeys.feedback(userId) });
      }
    },
  });
}
