import { z } from 'zod';
import type { ForecastHour, WeatherProvider } from './types';

const ENDPOINT = 'https://api.open-meteo.com/v1/forecast';

// Open-Meteo returns parallel arrays, one entry per hour. Any value can be null (a model without
// that variable, or rain chance far ahead), so every series accepts nulls.
const series = z.array(z.number().nullable());
const responseSchema = z.object({
  hourly: z.object({
    time: z.array(z.string()),
    temperature_2m: series,
    apparent_temperature: series.optional(),
    relative_humidity_2m: series.optional(),
    precipitation_probability: series.optional(),
  }),
});

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * Coordinates rounded to 2 decimals (~1 km): the profile stores a city centre anyway, and
 * rounding makes every request for the same city identical (one cache entry, nothing more precise
 * than needed leaves the phone).
 */
const round2 = (value: number) => Math.round(value * 100) / 100;

export function createOpenMeteoForecast(
  fetchFn: FetchFn = (input, init) => fetch(input, init),
): WeatherProvider {
  return {
    // Required by Open-Meteo's licence (CC BY 4.0) wherever its data is shown.
    attribution: { label: 'Weather data by Open-Meteo.com', url: 'https://open-meteo.com/' },

    async forecastDay(place, date, signal) {
      const url = `${ENDPOINT}?${new URLSearchParams({
        latitude: String(round2(place.lat)),
        longitude: String(round2(place.lon)),
        hourly:
          'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability',
        // Hours in the PLACE's local time, so "college hours 8–17" mean 8 am–5 pm there.
        timezone: 'auto',
        start_date: date,
        end_date: date,
      }).toString()}`;

      const response = await fetchFn(url, signal ? { signal } : undefined);
      // 400 = date outside the forecast range (about 3 months back to 16 days ahead).
      if (response.status === 400) return null;
      if (!response.ok) throw new Error(`Forecast failed (HTTP ${response.status})`);

      const { hourly } = responseSchema.parse(await response.json());
      const hours: ForecastHour[] = [];
      hourly.time.forEach((time, i) => {
        const temperatureC = hourly.temperature_2m[i];
        // "2026-12-15T08:00": only the requested day, hour from the text (already local time).
        if (!time.startsWith(date) || temperatureC === null || temperatureC === undefined) return;
        hours.push({
          hour: Number(time.slice(11, 13)),
          temperatureC,
          feelsLikeC: hourly.apparent_temperature?.[i] ?? temperatureC,
          humidity: hourly.relative_humidity_2m?.[i] ?? 0,
          rainChance: hourly.precipitation_probability?.[i] ?? 0,
        });
      });
      return hours.length > 0 ? { date, hours } : null;
    },
  };
}

export const openMeteoForecast = createOpenMeteoForecast();
