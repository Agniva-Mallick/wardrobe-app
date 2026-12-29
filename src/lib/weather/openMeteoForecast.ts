import { z } from 'zod/mini';
import type { DayForecast, ForecastHour, WeatherProvider } from './types';

const FORECAST_ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
const ARCHIVE_ENDPOINT = 'https://archive-api.open-meteo.com/v1/archive';

/** At least this much rain in an hour (mm) counts as "it rained" (same as a forecast's chance). */
const RAIN_MM = 0.1;

// Open-Meteo returns parallel arrays, one entry per hour. Any value can be null (a model without
// that variable, rain chance far ahead, the last few days in the archive), so every series
// accepts nulls.
const series = z.array(z.nullable(z.number()));
const hourlySchema = z.object({
  time: z.array(z.string()),
  temperature_2m: series,
  apparent_temperature: z.optional(series),
  relative_humidity_2m: z.optional(series),
  precipitation_probability: z.optional(series),
  precipitation: z.optional(series),
});
const responseSchema = z.object({ hourly: hourlySchema });

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * Coordinates rounded to 2 decimals (~1 km): the profile stores a city centre anyway, and
 * rounding makes every request for the same city identical (one cache entry, nothing more precise
 * than needed leaves the phone).
 */
const round2 = (value: number) => Math.round(value * 100) / 100;

/** Parallel arrays → one DayForecast per date, hours in the place's local time. */
function toDays(hourly: z.infer<typeof hourlySchema>, rainChance: (i: number) => number) {
  const days = new Map<string, ForecastHour[]>();
  hourly.time.forEach((time, i) => {
    const temperatureC = hourly.temperature_2m[i];
    if (temperatureC === null || temperatureC === undefined) return;
    // "2026-12-15T08:00": the date and hour from the text (already local time).
    const date = time.slice(0, 10);
    const hours = days.get(date) ?? [];
    hours.push({
      hour: Number(time.slice(11, 13)),
      temperatureC,
      feelsLikeC: hourly.apparent_temperature?.[i] ?? temperatureC,
      humidity: hourly.relative_humidity_2m?.[i] ?? 0,
      rainChance: rainChance(i),
    });
    days.set(date, hours);
  });
  return [...days].map(([date, hours]): DayForecast => ({ date, hours }));
}

export function createOpenMeteoForecast(
  fetchFn: FetchFn = (input, init) => fetch(input, init),
): WeatherProvider {
  async function get(endpoint: string, params: Record<string, string>, signal?: AbortSignal) {
    const url = `${endpoint}?${new URLSearchParams(params).toString()}`;
    const response = await fetchFn(url, signal ? { signal } : undefined);
    // 400 = a date outside what the API covers (forecast: ~3 months back to 16 days ahead).
    if (response.status === 400) return null;
    if (!response.ok) throw new Error(`Weather request failed (HTTP ${response.status})`);
    return responseSchema.parse(await response.json()).hourly;
  }

  const placeParams = (place: { lat: number; lon: number }) => ({
    latitude: String(round2(place.lat)),
    longitude: String(round2(place.lon)),
    // Hours in the PLACE's local time, so "college hours 9–17" mean 9 am–5 pm there.
    timezone: 'auto',
  });

  return {
    // Required by Open-Meteo's licence (CC BY 4.0) wherever its data is shown.
    attribution: { label: 'Weather data by Open-Meteo.com', url: 'https://open-meteo.com/' },

    async forecastDay(place, date, signal) {
      const hourly = await get(
        FORECAST_ENDPOINT,
        {
          ...placeParams(place),
          hourly:
            'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability',
          start_date: date,
          end_date: date,
        },
        signal,
      );
      if (!hourly) return null;
      const day = toDays(hourly, (i) => hourly.precipitation_probability?.[i] ?? 0).find(
        (d) => d.date === date,
      );
      return day && day.hours.length > 0 ? day : null;
    },

    async pastDays(place, start, end, signal) {
      const hourly = await get(
        ARCHIVE_ENDPOINT,
        {
          ...placeParams(place),
          hourly: 'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation',
          start_date: start,
          end_date: end,
        },
        signal,
      );
      if (!hourly) return [];
      // The archive has rain AMOUNTS, not chances: an hour either had rain (100) or didn't (0).
      return toDays(hourly, (i) => ((hourly.precipitation?.[i] ?? 0) >= RAIN_MM ? 100 : 0));
    },
  };
}

export const openMeteoForecast = createOpenMeteoForecast();
