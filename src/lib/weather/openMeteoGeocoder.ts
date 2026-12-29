import { z } from 'zod/mini';
import type { Geocoder, Place } from './types';

const ENDPOINT = 'https://geocoding-api.open-meteo.com/v1/search';

// Only the fields we use. Open-Meteo omits `results` entirely when nothing matches, and leaves out
// admin1/country for some places, so those are optional.
const responseSchema = z.object({
  results: z.optional(
    z.array(
      z.object({
        id: z.number(),
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        country_code: z.optional(z.string()),
        country: z.optional(z.string()),
        admin1: z.optional(z.string()),
      }),
    ),
  ),
});

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

export function createOpenMeteoGeocoder(
  fetchFn: FetchFn = (input, init) => fetch(input, init),
): Geocoder {
  return {
    async searchPlaces(query, signal) {
      const name = query.trim();
      if (name.length < 2) return [];

      const url = `${ENDPOINT}?${new URLSearchParams({
        name,
        count: '10',
        language: 'en',
        format: 'json',
      }).toString()}`;

      const response = await fetchFn(url, signal ? { signal } : undefined);
      if (!response.ok) {
        throw new Error(`Place search failed (HTTP ${response.status})`);
      }

      const parsed = responseSchema.parse(await response.json());
      const places = (parsed.results ?? []).map((r): Place => {
        const countryCode = r.country_code ?? '';
        const region = r.admin1 && r.admin1 !== r.name ? r.admin1 : null;
        const country = r.country ?? countryCode;
        // Indian users mostly pick Indian cities, so "Kolkata, West Bengal" reads better than
        // "Kolkata, West Bengal, India". Places abroad keep the country.
        const parts = countryCode === 'IN' ? [r.name, region] : [r.name, region, country];
        return {
          id: r.id,
          name: r.name,
          region,
          country,
          countryCode,
          lat: r.latitude,
          lon: r.longitude,
          label: parts.filter(Boolean).join(', '),
        };
      });

      // India first (stable sort keeps Open-Meteo's population-based order within each group).
      return places.sort((a, b) => Number(b.countryCode === 'IN') - Number(a.countryCode === 'IN'));
    },
  };
}

export const openMeteoGeocoder = createOpenMeteoGeocoder();
