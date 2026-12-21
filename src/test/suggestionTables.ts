import type { Item } from '@/lib/supabase/types';
import { fakeItem, fakeQuery, type QueryCall } from './fakes';
import type { createSupabaseMock } from './supabaseMock';

type SupabaseMock = ReturnType<typeof createSupabaseMock>;

interface Tables {
  wearLogs?: unknown[];
  plans?: unknown[];
}

/**
 * For pages that show suggestions (Today, Plan): every `from(table)` call gets its own fake
 * query, whose result depends on what was called. `suggestion_events` inserts return one id per
 * row (`ev-<rank>`), as `.select('id, rank')` would.
 */
export function routeTables(mock: SupabaseMock, { wearLogs = [], plans = [] }: Tables = {}) {
  const queries: Record<string, QueryCall[][]> = {};
  mock.from.mockImplementation((table: string) => {
    const { query, calls } = fakeQuery((made) => {
      const first = made[0]?.method;
      if (table === 'suggestion_events' && first === 'insert') {
        const rows = made[0]?.args[0] as { rank: number }[];
        return {
          data: rows.map((row) => ({ id: `ev-${String(row.rank)}`, rank: row.rank })),
          error: null,
        };
      }
      if (table === 'wear_logs') return { data: wearLogs, error: null };
      if (table === 'planned_events') return { data: plans, error: null };
      return { data: first === 'select' || first === 'update' ? [] : null, error: null };
    });
    (queries[table] ??= []).push(calls);
    return query;
  });
  return {
    callsTo: (table: string, method: string) =>
      (queries[table] ?? []).filter((calls) => calls[0]?.method === method),
  };
}

export const western = (overrides: Partial<Item>) =>
  fakeItem({ style_family: 'western', formality: 2, ...overrides });

/** Enough for three different college outfits. */
export function collegeCloset(): Item[] {
  return [
    western({ category: 'top', subcategory: 'shirt', colors: ['white'], formality: 3 }),
    western({ category: 'top', subcategory: 'polo', colors: ['navy'] }),
    western({ category: 'top', subcategory: 't_shirt', colors: ['grey'] }),
    western({ category: 'bottom', subcategory: 'jeans', colors: ['denim'], fabric: 'denim' }),
    western({ category: 'bottom', subcategory: 'chinos', colors: ['beige'], formality: 3 }),
    western({ category: 'bottom', subcategory: 'trousers', colors: ['black'], formality: 3 }),
    western({ category: 'footwear', subcategory: 'sneakers', colors: ['white'], fabric: null }),
    western({ category: 'footwear', subcategory: 'loafers', colors: ['brown'], fabric: 'leather' }),
    western({ category: 'footwear', subcategory: 'sandals', colors: ['black'], fabric: null }),
  ];
}

/** A `planned_events` row as `usePlans` selects it. */
export function planRow(
  id: string,
  eventDate: string,
  items: readonly Item[],
  overrides: { occasion?: string; title?: string | null } = {},
) {
  return {
    id,
    event_date: eventDate,
    occasion: overrides.occasion ?? 'party',
    title: overrides.title ?? null,
    outfit_id: `outfit-${id}`,
    outfits: { outfit_items: items.map((item) => ({ item_id: item.id, role: item.category })) },
  };
}
