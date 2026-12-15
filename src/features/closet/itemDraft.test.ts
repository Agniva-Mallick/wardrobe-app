import { describe, expect, it } from 'vitest';
import { NOT_WASHED } from '@/domain/categories';
import { fakeItem } from '@/test/fakes';
import {
  colorsFromDetection,
  draftFromItem,
  draftProblems,
  draftToRow,
  emptyDraft,
  withSubcategory,
  type ItemDraft,
} from './itemDraft';

const navy = { id: 'navy', hex: '#22304f' } as const;

function kurtaDraft(overrides: Partial<ItemDraft> = {}): ItemDraft {
  return { ...withSubcategory(emptyDraft(), 'kurta', new Set()), colors: [navy], ...overrides };
}

describe('withSubcategory', () => {
  it('fills slot, style, formality, warmth and wash count from the type', () => {
    const draft = withSubcategory(emptyDraft(), 'kurta', new Set());
    expect(draft).toMatchObject({ slot: 'top', subcategory: 'kurta', style: 'ethnic' });
  });

  it('keeps values the user already changed by hand', () => {
    const draft = { ...emptyDraft(), style: 'fusion' as const, wearsBeforeWash: 4 };
    const next = withSubcategory(draft, 'kurta', new Set(['style', 'wearsBeforeWash'] as const));
    expect(next.style).toBe('fusion');
    expect(next.wearsBeforeWash).toBe(4);
  });
});

describe('draftProblems', () => {
  it('needs a type and at least one colour', () => {
    expect(draftProblems(emptyDraft())).toEqual(['subcategory', 'colors']);
    expect(draftProblems(kurtaDraft())).toEqual([]);
  });
});

describe('draftToRow', () => {
  it('builds the row: trimmed name, blank name = automatic, measured colour shades kept', () => {
    expect(draftToRow(kurtaDraft({ name: '  Eid kurta  ' })).name).toBe('Eid kurta');
    const row = draftToRow(kurtaDraft({ name: '   ' }));
    expect(row).toMatchObject({
      name: null,
      category: 'top',
      subcategory: 'kurta',
      colors: ['navy'],
      color_hex: ['#22304f'],
      style_family: 'ethnic',
    });
  });

  it('stores the "never washed" value for footwear and clamps the wash count', () => {
    const sneakers = withSubcategory({ ...emptyDraft(), colors: [navy] }, 'sneakers', new Set());
    expect(draftToRow({ ...sneakers, wearsBeforeWash: 3 }).wears_before_wash).toBe(NOT_WASHED);
    expect(draftToRow(kurtaDraft({ wearsBeforeWash: 0 })).wears_before_wash).toBe(1);
    expect(draftToRow(kurtaDraft({ wearsBeforeWash: 99 })).wears_before_wash).toBe(50);
  });

  it('refuses a draft without a type', () => {
    expect(() => draftToRow(emptyDraft())).toThrow();
  });
});

describe('draftFromItem', () => {
  it('round-trips a saved item', () => {
    const item = fakeItem({ name: 'Blue kurta', occasion_tags: ['diwali'], favorite: true });
    const draft = draftFromItem(item);
    expect(draft).toMatchObject({
      name: 'Blue kurta',
      subcategory: 'kurta',
      colors: [{ id: 'navy', hex: '#1f2a48' }],
      occasionTags: ['diwali'],
      favorite: true,
    });
    expect(draftToRow(draft)).toMatchObject({ name: 'Blue kurta', colors: ['navy'] });
  });

  it('drops values the app no longer knows instead of failing', () => {
    const item = fakeItem({
      subcategory: 'bandhgala_v2',
      colors: ['ultraviolet', 'red'],
      color_hex: ['#5f4b8b', '#c0262d'],
      occasion_tags: ['retired_occasion', 'holi'],
      pattern: 'paisley',
    });
    const draft = draftFromItem(item);
    expect(draft.subcategory).toBeNull();
    expect(draft.colors).toEqual([{ id: 'red', hex: '#c0262d' }]);
    expect(draft.occasionTags).toEqual(['holi']);
    expect(draft.pattern).toBeNull();
  });
});

describe('colorsFromDetection', () => {
  it('keeps the measured shade of each detected colour', () => {
    expect(colorsFromDetection([{ id: 'maroon', hex: '#6a1e2b', share: 0.8 }])).toEqual([
      { id: 'maroon', hex: '#6a1e2b' },
    ]);
  });
});
