import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { openMeteoGeocoder } from '@/lib/weather/openMeteoGeocoder';
import type { Geocoder } from '@/lib/weather/types';

export const MIN_PLACE_QUERY_LENGTH = 2;

export function usePlaceSearch(query: string, geocoder: Geocoder = openMeteoGeocoder) {
  return useQuery({
    queryKey: ['places', query],
    // TanStack passes an AbortSignal, so a stale search is cancelled when the user keeps typing.
    queryFn: ({ signal }) => geocoder.searchPlaces(query, signal),
    enabled: query.length >= MIN_PLACE_QUERY_LENGTH,
    staleTime: Infinity, // place names don't change
    placeholderData: keepPreviousData, // keep old results visible while the next ones load
  });
}
