import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeQuery, type QueryCall } from '@/test/fakes';
import { EXPORT_TABLES, exportFileName, exportMyData, PAGE_SIZE } from './exportData';

const mock = await vi.hoisted(async () => {
  const { createSupabaseMock } = await import('@/test/supabaseMock');
  return createSupabaseMock();
});
vi.mock('@/lib/supabase/client', () => ({ supabase: mock.client }));

afterEach(() => {
  mock.from.mockReset();
});

/** Each table has `sizes[table]` rows (default 1); range() decides which come back. */
function fakeTables(sizes: Record<string, number>) {
  const log: { table: string; calls: readonly QueryCall[] }[] = [];
  mock.from.mockImplementation((table: string) => {
    const { query, calls } = fakeQuery((made) => {
      const range = made.find((call) => call.method === 'range')?.args as [number, number];
      const size = sizes[table] ?? 1;
      const rows = Array.from(
        { length: Math.max(0, Math.min(size, range[1] + 1) - range[0]) },
        (_, i) => ({
          id: `${table}-${String(range[0] + i)}`,
        }),
      );
      return { data: rows, error: null };
    });
    log.push({ table, calls });
    return query;
  });
  return log;
}

describe('exportMyData', () => {
  it('puts every table in one JSON file, paging past the API limit in primary-key order', async () => {
    const log = fakeTables({ suggestion_events: PAGE_SIZE + 5, items: PAGE_SIZE });
    const progress: number[] = [];

    const file = await exportMyData('2026-12-31', (done) => progress.push(done));
    const body = JSON.parse(await file.text()) as Record<string, unknown>;

    expect(file.name).toBe('wardrobe-data-2026-12-31.json');
    expect(file.type).toBe('application/json');
    expect(body).toMatchObject({ app: 'Wardrobe', format: 1 });
    for (const { table } of EXPORT_TABLES) expect(Array.isArray(body[table])).toBe(true);
    expect(body.suggestion_events).toHaveLength(PAGE_SIZE + 5);
    expect(body.items).toHaveLength(PAGE_SIZE);
    expect(body.profiles).toHaveLength(1);
    expect(progress).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);

    // 1000 rows exactly: one more (empty) page to be sure; 1005: two pages.
    expect(log.filter((entry) => entry.table === 'items')).toHaveLength(2);
    expect(log.filter((entry) => entry.table === 'suggestion_events')).toHaveLength(2);
    const pairs = log.find((entry) => entry.table === 'wear_log_items')?.calls;
    expect(pairs?.filter((call) => call.method === 'order').map((call) => call.args[0])).toEqual([
      'wear_log_id',
      'item_id',
    ]);
  });

  it('fails as a whole when a table cannot be read (no half export)', async () => {
    mock.from.mockImplementation(
      (table: string) =>
        fakeQuery(
          table === 'outfits'
            ? { data: null, error: new Error('offline') }
            : { data: [], error: null },
        ).query,
    );
    await expect(exportMyData('2026-12-31')).rejects.toThrow('offline');
  });

  it('names the file after the app and the day', () => {
    expect(exportFileName('2027-01-05')).toBe('wardrobe-data-2027-01-05.json');
  });
});
