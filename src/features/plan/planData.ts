import { SLOTS } from '@/domain/categories';
import { statusInfo } from '@/domain/itemAttributes';
import { occasionLabel } from '@/domain/occasions';
import { dayNumber } from '@/engine/dates';
import type { IsoDate } from '@/engine/types';
import { LAUNDRY_TURNAROUND_DAYS } from '@/features/suggestions/suggestionData';

/** A `planned_events` row with its outfit's pieces (one request, PostgREST embedding). */
export interface PlanRow {
  id: string;
  event_date: string;
  occasion: string;
  title: string | null;
  outfit_id: string | null;
  outfits: { outfit_items: { item_id: string; role: string }[] } | null;
}

export interface Plan {
  id: string;
  date: IsoDate;
  occasion: string;
  title: string | null;
  outfitId: string | null;
  /** In outfit order: top, bottom, one-piece, layer, footwear, accessories. */
  itemIds: string[];
}

const slotOrder = new Map<string, number>(SLOTS.map((slot, index) => [slot.id, index]));

export function plansFromRows(rows: readonly PlanRow[]): Plan[] {
  return rows
    .map((row) => ({
      id: row.id,
      date: row.event_date,
      occasion: row.occasion,
      title: row.title,
      outfitId: row.outfit_id,
      itemIds: [...(row.outfits?.outfit_items ?? [])]
        .sort((a, b) => (slotOrder.get(a.role) ?? 99) - (slotOrder.get(b.role) ?? 99))
        .map((piece) => piece.item_id),
    }))
    .sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? -1 : 1));
}

/** "Sangeet" (the title the user typed) or the occasion's name. */
export function planHeading(plan: Pick<Plan, 'title' | 'occasion'>): string {
  return plan.title ?? occasionLabel(plan.occasion);
}

/**
 * Items saved in plans from `from` to `to` (inclusive). The engine still suggests them, but
 * ranks them lower: wearing Saturday's sangeet kurta to college on Thursday is a bad idea.
 */
export function reservedItemIds(
  plans: readonly Plan[],
  from: IsoDate,
  to: IsoDate,
  exceptPlanId?: string,
): string[] {
  const ids = plans
    .filter((plan) => plan.id !== exceptPlanId && plan.date >= from && plan.date <= to)
    .flatMap((plan) => plan.itemIds);
  return [...new Set(ids)];
}

interface PieceState {
  status: string;
  lent_to: string | null;
}

/**
 * Why a planned piece may not be ready on the day, or null if it's fine. The wash and the
 * istriwala only matter when the event is less than 3 days away (same rule as the engine).
 */
export function pieceWarning(
  item: PieceState | undefined,
  eventDate: IsoDate,
  today: IsoDate,
): string | null {
  if (!item) return 'Deleted from closet';
  const ahead = dayNumber(eventDate) - dayNumber(today);
  switch (item.status) {
    case 'clean':
      return null;
    case 'in_laundry':
    case 'at_ironing':
      return ahead >= LAUNDRY_TURNAROUND_DAYS ? null : statusInfo(item.status).label;
    case 'lent':
      return item.lent_to ? `Lent to ${item.lent_to}` : 'Lent out';
    default:
      return statusInfo(item.status).label;
  }
}

const dayFormat = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

/** "Today", "Tomorrow", or "Sat, 27 Dec". */
export function planDateLabel(date: IsoDate, today: IsoDate): string {
  const ahead = dayNumber(date) - dayNumber(today);
  if (ahead === 0) return 'Today';
  if (ahead === 1) return 'Tomorrow';
  return dayFormat.format(new Date(dayNumber(date) * 86_400_000));
}
