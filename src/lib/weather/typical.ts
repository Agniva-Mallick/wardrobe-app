import type { DayForecast, ForecastHour } from './types';

/**
 * "Typical weather" for a day beyond the forecast (PLAN change 14): the same dates in an earlier
 * year. One day of history is noise (it rained that afternoon, or it didn't), so it's the same
 * date ± 3 days: 7 samples per hour.
 */
export const TYPICAL_SPREAD_DAYS = 3;
/** The archive's newest days are still being filled in; keep the samples older than this. */
const ARCHIVE_LAG_DAYS = 7;

const DAY_MS = 86_400_000;

function parse(date: string): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number);
  return [y ?? 1970, m ?? 1, d ?? 1];
}

function format(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** `date` moved `days` days (UTC maths, no timezone drift). */
function plusDays(date: string, days: number): string {
  const [y, m, d] = parse(date);
  return format(Date.UTC(y, m - 1, d) + days * DAY_MS);
}

/** `date` in an earlier year (29 Feb → 1 Mar). */
function yearsBack(date: string, years: number): string {
  const [y, m, d] = parse(date);
  return format(Date.UTC(y - years, m - 1, d));
}

/**
 * The past days to sample for `date`: the same date last year ± 3 days, or further back when
 * that isn't history yet (a date more than ~a year ahead).
 */
export function typicalSampleRange(date: string, today: string): { start: string; end: string } {
  const newest = plusDays(today, -ARCHIVE_LAG_DAYS);
  let years = 1;
  while (plusDays(yearsBack(date, years), TYPICAL_SPREAD_DAYS) > newest) years += 1;
  const centre = yearsBack(date, years);
  return {
    start: plusDays(centre, -TYPICAL_SPREAD_DAYS),
    end: plusDays(centre, TYPICAL_SPREAD_DAYS),
  };
}

/**
 * Averages past days into one day for `date`. Per hour: mean temperatures and humidity; rain
 * chance = the share of sampled days on which it rained in that hour (the same meaning as a
 * forecast's "chance of rain"). Null when there are no samples.
 */
export function typicalDay(date: string, samples: readonly DayForecast[]): DayForecast | null {
  const byHour = new Map<number, ForecastHour[]>();
  for (const sample of samples) {
    for (const hour of sample.hours) {
      byHour.set(hour.hour, [...(byHour.get(hour.hour) ?? []), hour]);
    }
  }
  if (byHour.size === 0) return null;
  const mean = (hours: readonly ForecastHour[], pick: (h: ForecastHour) => number) =>
    hours.reduce((sum, h) => sum + pick(h), 0) / hours.length;
  const hours = [...byHour]
    .sort(([a], [b]) => a - b)
    .map(([hour, list]): ForecastHour => ({
      hour,
      temperatureC: mean(list, (h) => h.temperatureC),
      feelsLikeC: mean(list, (h) => h.feelsLikeC),
      humidity: mean(list, (h) => h.humidity),
      rainChance: mean(list, (h) => h.rainChance),
    }));
  return { date, hours };
}
