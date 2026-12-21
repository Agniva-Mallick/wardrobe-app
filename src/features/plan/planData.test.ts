import { describe, expect, it } from 'vitest';
import {
  pieceWarning,
  planDateLabel,
  planHeading,
  plansFromRows,
  reservedItemIds,
  type Plan,
} from './planData';

const plan = (id: string, date: string, itemIds: string[]): Plan => ({
  id,
  date,
  occasion: 'sangeet',
  title: null,
  outfitId: `o-${id}`,
  itemIds,
});

describe('plan helpers', () => {
  it('orders plans by date and pieces by slot', () => {
    const plans = plansFromRows([
      {
        id: 'later',
        event_date: '2027-01-10',
        occasion: 'office',
        title: null,
        outfit_id: 'o2',
        outfits: { outfit_items: [] },
      },
      {
        id: 'soon',
        event_date: '2026-12-24',
        occasion: 'sangeet',
        title: 'Riya’s sangeet',
        outfit_id: 'o1',
        outfits: {
          outfit_items: [
            { item_id: 'shoes', role: 'footwear' },
            { item_id: 'kurta', role: 'top' },
            { item_id: 'pyjama', role: 'bottom' },
          ],
        },
      },
    ]);
    expect(plans.map((p) => p.id)).toEqual(['soon', 'later']);
    expect(plans[0]?.itemIds).toEqual(['kurta', 'pyjama', 'shoes']);
  });

  it('heads a plan with its title, or the occasion', () => {
    expect(planHeading({ title: 'Riya’s sangeet', occasion: 'sangeet' })).toBe('Riya’s sangeet');
    expect(planHeading({ title: null, occasion: 'sangeet' })).toBe('Sangeet');
  });

  it('reserves the items of plans in a date range, once each', () => {
    const plans = [
      plan('a', '2026-12-21', ['kurta', 'juttis']),
      plan('b', '2026-12-23', ['saree', 'juttis']),
      plan('c', '2026-12-24', ['lehenga']),
    ];
    expect(reservedItemIds(plans, '2026-12-21', '2026-12-23')).toEqual([
      'kurta',
      'juttis',
      'saree',
    ]);
    expect(reservedItemIds(plans, '2026-12-21', '2026-12-23', 'a')).toEqual(['saree', 'juttis']);
  });

  it('warns about pieces that will not be ready', () => {
    const today = '2026-12-21';
    const clean = { status: 'clean', lent_to: null };
    const washing = { status: 'in_laundry', lent_to: null };
    expect(pieceWarning(clean, '2026-12-22', today)).toBeNull();
    expect(pieceWarning(washing, '2026-12-22', today)).toBe('In laundry');
    // Three days is enough for the wash to come back.
    expect(pieceWarning(washing, '2026-12-24', today)).toBeNull();
    expect(pieceWarning({ status: 'lent', lent_to: 'Arjun' }, '2027-01-30', today)).toBe(
      'Lent to Arjun',
    );
    expect(pieceWarning({ status: 'stored', lent_to: null }, '2026-12-22', today)).toBe(
      'Stored (off-season)',
    );
    expect(pieceWarning(undefined, '2026-12-22', today)).toBe('Deleted from closet');
  });

  it('labels dates relative to today', () => {
    expect(planDateLabel('2026-12-21', '2026-12-21')).toBe('Today');
    expect(planDateLabel('2026-12-22', '2026-12-21')).toBe('Tomorrow');
    expect(planDateLabel('2026-12-27', '2026-12-21')).toMatch(/Sun.*27.*Dec/);
  });
});
