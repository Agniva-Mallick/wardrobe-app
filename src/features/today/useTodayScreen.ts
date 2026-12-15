import { useState } from 'react';
import type { OccasionId } from '@/domain/occasions';
import { hashString } from '@/domain/random';
import { toEngineItem } from '@/engine/items';
import { rulesFor } from '@/engine/occasionRules';
import { suggestOutfits } from '@/engine/suggest';
import type { EngineItem, IsoDate } from '@/engine/types';
import { useItems } from '@/features/closet/api';
import type { Profile } from '@/lib/supabase/types';
import { useForecast, useItemFeedback, useWearHistory } from './api';
import { engineWeather, screenSignature, type TodayScreen } from './todayData';

export interface ScreenRequest {
  occasion: OccasionId;
  /** 0 = first screen; each Shuffle adds 1 (a new seed). */
  round: number;
  /** Outfits already shown for this occasion (Shuffle never repeats them). */
  seenKeys: readonly string[];
}

/**
 * Runs the engine for Today and keeps the result as a SNAPSHOT: it is rebuilt only for a new
 * request (occasion, Shuffle) or a new visit, not whenever the data changes. Otherwise tapping
 * "Wore it" (which updates the closet) would make the outfit you just picked vanish.
 * Exception: an empty result ("add some clothes") follows the closet, so loading a demo closet
 * fills the screen at once.
 */
export function useTodayScreen(profile: Profile, date: IsoDate, request: ScreenRequest) {
  const items = useItems();
  const history = useWearHistory(date);
  const feedback = useItemFeedback();
  const place =
    profile.lat !== null && profile.lon !== null ? { lat: profile.lat, lon: profile.lon } : null;
  const forecast = useForecast(place, date);

  // Wait for everything, so the screen doesn't change (and get logged twice) as data arrives.
  // `isLoading` is false for failed or offline-paused queries: those go ahead without the data.
  const ready = items.isSuccess && !history.isLoading && !feedback.isLoading && !forecast.isLoading;
  const requestKey = `${date}|${request.occasion}|${String(request.round)}`;

  const [screen, setScreen] = useState<TodayScreen | null>(null);
  const outdated =
    screen === null ||
    screen.requestKey !== requestKey ||
    (screen.result.suggestions.length === 0 && screen.itemsVersion !== items.dataUpdatedAt);

  let current = screen;
  if (ready && outdated) {
    const engineItems = items.data.flatMap((row): EngineItem[] => {
      const item = toEngineItem(row);
      return item ? [item] : [];
    });
    const weather = engineWeather(forecast.data, rulesFor(request.occasion).hours);
    const result = suggestOutfits({
      occasion: request.occasion,
      date,
      weather,
      items: engineItems,
      history: history.data ?? [],
      feedback: feedback.data ?? {},
      // Same day + occasion + round = same suggestions, so a revisit isn't logged again.
      seed: hashString(`${date}|${request.occasion}`) + request.round,
      excludeKeys: request.seenKeys,
    });
    current = {
      requestKey,
      signature: screenSignature(date, request.occasion, result.suggestions),
      date,
      occasion: request.occasion,
      weather,
      result,
      itemsVersion: items.dataUpdatedAt,
      demoItemIds: items.data.filter((item) => item.is_demo).map((item) => item.id),
    };
    // Updating state while rendering is React's pattern for "derive state when inputs change":
    // React re-renders straight away, before anything reaches the screen.
    setScreen(current);
  }

  return {
    screen: current?.requestKey === requestKey ? current : null,
    items,
    history,
    forecast,
  };
}
