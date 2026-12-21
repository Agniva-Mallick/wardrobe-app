import { useState } from 'react';
import type { OccasionId } from '@/domain/occasions';
import { hashString } from '@/domain/random';
import { dayNumber } from '@/engine/dates';
import { rulesFor } from '@/engine/occasionRules';
import { suggestOutfits } from '@/engine/suggest';
import type { IsoDate } from '@/engine/types';
import { useItems } from '@/features/closet/api';
import type { Profile } from '@/lib/supabase/types';
import { useDayWeather, useItemFeedback, useWearHistory } from './api';
import {
  engineItemsFor,
  engineWeather,
  screenSignature,
  type SuggestionScreen,
  type SuggestionSource,
} from './suggestionData';

export interface ScreenRequest {
  occasion: OccasionId;
  /** 0 = first screen; each Shuffle adds 1 (a new seed). */
  round: number;
  /** Outfits already shown for this occasion (Shuffle never repeats them). */
  seenKeys: readonly string[];
}

interface ScreenOptions {
  source: SuggestionSource;
  profile: Profile;
  /** The phone's date today. */
  today: IsoDate;
  /** The day the outfits are for: today on Today, the event's date on Plan. */
  date: IsoDate;
  request: ScreenRequest;
  /**
   * Items saved in plans around `date`: still suggested, but ranked lower (×0.6), so the
   * lehenga for Saturday's sangeet isn't Thursday's first pick. Undefined = still loading.
   */
  reservedItemIds: readonly string[] | undefined;
}

/**
 * Runs the engine and keeps the result as a SNAPSHOT: it is rebuilt only for a new request
 * (date, occasion, Shuffle) or a new visit, not whenever the data changes. Otherwise tapping
 * "Wore it" or "Save" (which update the closet or the plans) would make the outfit you just
 * picked vanish. Exception: an empty result ("add some clothes") follows the closet, so loading
 * a demo closet fills the screen at once.
 */
export function useSuggestionScreen({
  source,
  profile,
  today,
  date,
  request,
  reservedItemIds,
}: ScreenOptions) {
  const items = useItems();
  const history = useWearHistory(today);
  const feedback = useItemFeedback();
  const place =
    profile.lat !== null && profile.lon !== null ? { lat: profile.lat, lon: profile.lon } : null;
  const weather = useDayWeather(place, date, today);

  // Wait for everything, so the screen doesn't change (and get logged twice) as data arrives.
  // `isLoading` is false for failed or offline-paused queries: those go ahead without the data.
  const ready =
    items.isSuccess &&
    !history.isLoading &&
    !feedback.isLoading &&
    !weather.isLoading &&
    reservedItemIds !== undefined;
  const requestKey = `${source}|${date}|${request.occasion}|${String(request.round)}`;

  const [screen, setScreen] = useState<SuggestionScreen | null>(null);
  const outdated =
    screen === null ||
    screen.requestKey !== requestKey ||
    (screen.result.suggestions.length === 0 && screen.itemsVersion !== items.dataUpdatedAt);

  let current = screen;
  if (ready && outdated) {
    const engineInput = engineWeather(weather.data, rulesFor(request.occasion).hours);
    const result = suggestOutfits({
      occasion: request.occasion,
      date,
      weather: engineInput,
      items: engineItemsFor(items.data, dayNumber(date) - dayNumber(today)),
      history: history.data ?? [],
      feedback: feedback.data ?? {},
      reservedItemIds,
      // Same day + occasion + round = same suggestions, so a revisit isn't logged again.
      seed: hashString(`${date}|${request.occasion}`) + request.round,
      excludeKeys: request.seenKeys,
    });
    current = {
      requestKey,
      signature: screenSignature(source, date, request.occasion, result.suggestions),
      source,
      shownOn: today,
      date,
      occasion: request.occasion,
      weather: engineInput,
      weatherKind: weather.data?.kind ?? null,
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
    weather,
  };
}
