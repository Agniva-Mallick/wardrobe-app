import { describe, expect, it } from 'vitest';
import { toEngineItem, type ItemRow } from './items';
import { listJoin, missingText, agoText } from './reasons';
import { rulesFor } from './occasionRules';

const row: ItemRow = {
  id: 'a1',
  name: null,
  category: 'top',
  subcategory: 'kurta',
  colors: ['navy'],
  pattern: 'solid',
  fabric: 'cotton',
  style_family: 'ethnic',
  formality: 3,
  warmth: 1,
  status: 'clean',
  archived_at: null,
  favorite: true,
  occasion_tags: ['durga_puja'],
  last_worn_on: '2026-12-01',
  wear_count: 4,
  wears_since_wash: 0,
  wears_before_wash: 1,
};

describe('toEngineItem', () => {
  it('maps a database row and derives the display name', () => {
    expect(toEngineItem(row)).toMatchObject({
      id: 'a1',
      name: 'Navy cotton kurta',
      slot: 'top',
      style: 'ethnic',
      archived: false,
      favorite: true,
      occasionTags: ['durga_puja'],
      lastWornOn: '2026-12-01',
    });
    expect(toEngineItem({ ...row, archived_at: '2026-12-02T00:00:00Z' })?.archived).toBe(true);
    expect(toEngineItem({ ...row, category: 'hat' })).toBeNull();
  });
});

describe('reason helpers', () => {
  it('joins lists in plain English', () => {
    expect(listJoin(['white'])).toBe('white');
    expect(listJoin(['white', 'navy'])).toBe('white and navy');
    expect(listJoin(['tops', 'sets', 'bottoms'], 'or')).toBe('tops, sets or bottoms');
    expect(agoText(0)).toBe('today');
    expect(agoText(1)).toBe('yesterday');
    expect(agoText(3)).toBe('3 days ago');
  });

  it('names what is missing: a slot every template needs, else the first gap of each', () => {
    const haldi = rulesFor('haldi');
    expect(missingText([['footwear'], ['footwear']], haldi, false)).toBe(
      'No clean footwear for haldi.',
    );
    expect(missingText([['top', 'bottom'], ['one_piece']], haldi, false)).toBe(
      'No clean tops or sets for haldi.',
    );
  });
});
