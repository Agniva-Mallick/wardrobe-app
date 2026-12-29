import { describe, expect, it } from 'vitest';
import { closetStats } from './statsData';

const today = '2026-12-29';
let n = 0;
function item(overrides: Partial<Parameters<typeof closetStats>[0][number]> = {}) {
  n += 1;
  return {
    id: `i${String(n)}`,
    category: 'top',
    status: 'clean',
    lent_to: null,
    wear_count: 0,
    last_worn_on: null,
    created_at: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

describe('closetStats', () => {
  it('counts items per slot in slot order, leaving empty slots out', () => {
    const stats = closetStats(
      [item({ category: 'footwear' }), item(), item({ category: 'bottom' }), item()],
      today,
    );
    expect(stats.total).toBe(4);
    expect(stats.bySlot.map((s) => [s.label, s.count])).toEqual([
      ['Tops', 2],
      ['Bottoms', 1],
      ['Footwear', 1],
    ]);
  });

  it('lists the most worn and counts what was worn in the last 30 days', () => {
    const a = item({ wear_count: 3, last_worn_on: '2026-12-28' });
    const b = item({ wear_count: 9, last_worn_on: '2026-11-01' });
    const c = item({ wear_count: 5, last_worn_on: '2026-11-30' });
    const stats = closetStats([a, b, c, item(), item({ wear_count: 1 })], today);
    expect(stats.mostWorn.map((i) => i.id)).toEqual([b.id, c.id, a.id]);
    expect(stats.wornRecently).toBe(2); // 1 and 29 days ago; 58 days ago is not recent
  });

  it('finds forgotten clothes: unworn for 60 days, or never worn since added 60+ days ago', () => {
    const old = item({ wear_count: 2, last_worn_on: '2026-09-01' });
    const neverWornOld = item({ created_at: '2026-08-15T00:00:00Z' });
    const neverWornNew = item({ created_at: '2026-12-20T00:00:00Z' });
    const recent = item({ wear_count: 1, last_worn_on: '2026-12-01' });
    const stats = closetStats([old, neverWornNew, recent, neverWornOld], today);
    expect(stats.forgotten.map((i) => i.id)).toEqual([neverWornOld.id, old.id]);
    expect(stats.forgottenCount).toBe(2);
  });

  it('lists lent items', () => {
    const lent = item({ status: 'lent', lent_to: 'Arjun' });
    expect(closetStats([item(), lent], today).lent).toEqual([lent]);
  });
});
