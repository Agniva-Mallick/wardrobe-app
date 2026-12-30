import { addDays } from '@/engine/dates';
import type { IsoDate } from '@/engine/types';

export interface DayGroup<T> {
  date: IsoDate;
  logs: T[];
}

/** Logs that arrive newest first, grouped by day in the same order. */
export function groupByDay<T extends { wornOn: IsoDate }>(logs: readonly T[]): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];
  for (const log of logs) {
    const last = groups.at(-1);
    if (last?.date === log.wornOn) last.logs.push(log);
    else groups.push({ date: log.wornOn, logs: [log] });
  }
  return groups;
}

const DAY_FORMAT: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' };

/**
 * "Today", "Yesterday", else "Mon, 29 Dec" ("Mon, 29 Dec, 2025" in another year). Built from
 * the date's parts: `new Date('2026-12-29')` is midnight UTC, still the 28th in some zones.
 */
export function dayLabel(date: IsoDate, today: IsoDate): string {
  if (date === today) return 'Today';
  if (date === addDays(today, -1)) return 'Yesterday';
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  const options =
    date.slice(0, 4) === today.slice(0, 4)
      ? DAY_FORMAT
      : { ...DAY_FORMAT, year: 'numeric' as const };
  return new Date(year, month - 1, day).toLocaleDateString('en-IN', options);
}
