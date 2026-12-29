import { SLOTS } from '@/domain/categories';
import { dayNumber } from '@/engine/dates';
import type { IsoDate } from '@/engine/types';

interface StatItem {
  id: string;
  category: string;
  status: string;
  lent_to: string | null;
  wear_count: number;
  last_worn_on: string | null;
  created_at: string;
}

/** Not worn for this long (or never, once it's been in the closet this long) = forgotten. */
export const FORGOTTEN_DAYS = 60;
const RECENT_DAYS = 30;
const LIST_LENGTH = 3;

export interface ClosetStats<T extends StatItem> {
  total: number;
  /** Items per slot, in slot order, empty slots left out. */
  bySlot: { slot: string; label: string; count: number }[];
  /** Different items worn in the last 30 days. */
  wornRecently: number;
  /** Most worn first (only items worn at least once). */
  mostWorn: T[];
  /** Longest unworn first: the ones to give a chance (or give away). */
  forgotten: T[];
  forgottenCount: number;
  lent: T[];
}

/**
 * Numbers for the Profile page, from the closet already in the cache (no extra request).
 * Counters come from the items themselves (`wear_count`, `last_worn_on`), kept by log_wear().
 */
export function closetStats<T extends StatItem>(
  items: readonly T[],
  today: IsoDate,
): ClosetStats<T> {
  const todayNumber = dayNumber(today);
  const daysSince = (date: string) => todayNumber - dayNumber(date.slice(0, 10));

  const bySlot = SLOTS.map((slot) => ({
    slot: slot.id,
    label: slot.plural,
    count: items.filter((item) => item.category === slot.id).length,
  })).filter((entry) => entry.count > 0);

  const mostWorn = items
    .filter((item) => item.wear_count > 0)
    .sort((a, b) => b.wear_count - a.wear_count)
    .slice(0, LIST_LENGTH);

  // Unworn since: the last wear, or the day it was added (a new item isn't "forgotten").
  const unwornSince = (item: T) => item.last_worn_on ?? item.created_at.slice(0, 10);
  const forgottenAll = items
    .filter((item) => daysSince(unwornSince(item)) >= FORGOTTEN_DAYS)
    .sort((a, b) => (unwornSince(a) < unwornSince(b) ? -1 : 1));

  return {
    total: items.length,
    bySlot,
    wornRecently: items.filter(
      (item) => item.last_worn_on !== null && daysSince(item.last_worn_on) < RECENT_DAYS,
    ).length,
    mostWorn,
    forgotten: forgottenAll.slice(0, LIST_LENGTH),
    forgottenCount: forgottenAll.length,
    lent: items.filter((item) => item.status === 'lent'),
  };
}
