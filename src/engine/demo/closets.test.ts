import { describe, expect, it } from 'vitest';
import { getSubcategory } from '@/domain/categories';
import { isColorId } from '@/domain/colors';
import { isFabricId, isItemStatusId, isPatternId } from '@/domain/itemAttributes';
import { OCCASIONS } from '@/domain/occasions';
import { suggestOutfits } from '../suggest';
import { DEMO_CLOSET_IDS, demoEngineItems, demoRows } from './closets';

const TODAY = '2026-12-15';

describe.each(DEMO_CLOSET_IDS)('%s demo closet', (closet) => {
  const rows = demoRows(closet, TODAY);

  it('has about 30 valid items that pass the database CHECKs', () => {
    expect(rows.length).toBeGreaterThanOrEqual(28);
    expect(rows.length).toBeLessThanOrEqual(40);
    for (const row of rows) {
      expect(getSubcategory(row.subcategory)?.slot).toBe(row.category);
      expect(row.colors.length).toBeGreaterThan(0);
      expect(row.colors.every(isColorId)).toBe(true);
      expect(row.color_hex).toHaveLength(row.colors.length);
      if (row.pattern !== null) expect(isPatternId(row.pattern)).toBe(true);
      if (row.fabric !== null) expect(isFabricId(row.fabric)).toBe(true);
      expect(isItemStatusId(row.status)).toBe(true);
      expect(row.formality).toBeGreaterThanOrEqual(1);
      expect(row.formality).toBeLessThanOrEqual(5);
      expect(row.lent_to === null || row.status === 'lent').toBe(true);
      expect(row.is_demo).toBe(true);
    }
  });

  it.each(OCCASIONS.map((o) => o.id))('suggests something for %s', (occasion) => {
    const result = suggestOutfits({
      occasion,
      date: TODAY,
      weather: { maxC: 30, minC: 25, humidity: 60, rainChance: 20 },
      items: demoEngineItems(closet, TODAY),
      seed: 1,
    });
    expect(result.missing).toBeNull();
    expect(result.suggestions.length).toBeGreaterThan(0);
  });
});
