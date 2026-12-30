import { brand } from '@/app/brand';
import { supabase } from '@/lib/supabase/client';
import type { Database } from '@/lib/supabase/database.types';

type TableName = keyof Database['public']['Tables'];

/**
 * Every table with the user's data, each ordered by its primary key so paging is stable
 * (a row can't be skipped or repeated between pages).
 */
export const EXPORT_TABLES: readonly { table: TableName; orderBy: readonly string[] }[] = [
  { table: 'profiles', orderBy: ['id'] },
  { table: 'items', orderBy: ['id'] },
  { table: 'wear_logs', orderBy: ['id'] },
  { table: 'wear_log_items', orderBy: ['wear_log_id', 'item_id'] },
  { table: 'outfits', orderBy: ['id'] },
  { table: 'outfit_items', orderBy: ['outfit_id', 'item_id'] },
  { table: 'planned_events', orderBy: ['id'] },
  { table: 'suggestion_events', orderBy: ['id'] },
];

/** The API returns at most this many rows per request (`max_rows`; hosted default too). */
export const PAGE_SIZE = 1000;

/** All of one table's rows the user can see (RLS: only their own), page by page. */
async function allRows(table: TableName, orderBy: readonly string[]): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    let query = supabase.from(table).select('*');
    for (const column of orderBy) query = query.order(column);
    const { data, error } = await query.range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...(data as unknown[]));
    if (data.length < PAGE_SIZE) return rows;
  }
}

/** `wardrobe-data-2026-12-31.json` (the app's name comes from brand.ts). */
export function exportFileName(date: string): string {
  return `${brand.shortName.toLowerCase()}-data-${date}.json`;
}

/**
 * Everything the app stores about the user, as one JSON file: the profile, every item (deleted
 * ones too, with when), wear history, outfits, plans and the suggestions shown. Photos aren't
 * inside: the items name their storage paths, and the photos stay viewable in the app.
 */
export async function exportMyData(
  date: string,
  onProgress?: (done: number, total: number) => void,
): Promise<File> {
  const tables: Record<string, unknown[]> = {};
  for (const [index, { table, orderBy }] of EXPORT_TABLES.entries()) {
    tables[table] = await allRows(table, orderBy);
    onProgress?.(index + 1, EXPORT_TABLES.length);
  }
  const body = {
    app: brand.name,
    format: 1,
    exported_at: new Date().toISOString(),
    note: 'Photos are not included; items name their storage paths (photo_path, thumb_path).',
    ...tables,
  };
  return new File([JSON.stringify(body, null, 2)], exportFileName(date), {
    type: 'application/json',
  });
}
