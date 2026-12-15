import { describe, expect, it } from 'vitest';
import {
  getSubcategory,
  isSubcategoryId,
  isWashableSlot,
  SLOTS,
  SUBCATEGORIES,
  subcategoriesFor,
  subcategoryLabel,
} from './categories';
import { FORMALITY_LEVELS, isStyleFamilyId, WARMTH_LEVELS } from './itemAttributes';

describe('taxonomy', () => {
  it('has unique ids that fit the database column (≤ 40 chars)', () => {
    const ids = SUBCATEGORIES.map((sub) => sub.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z][a-z_]{0,39}$/);
  });

  it('gives every subcategory defaults inside the database CHECK ranges', () => {
    const formality = new Set<number>(FORMALITY_LEVELS.map((level) => level.value));
    const warmth = new Set<number>(WARMTH_LEVELS.map((level) => level.value));
    for (const sub of SUBCATEGORIES) {
      expect(isStyleFamilyId(sub.style), sub.id).toBe(true);
      expect(formality.has(sub.formality), sub.id).toBe(true);
      expect(warmth.has(sub.warmth), sub.id).toBe(true);
      expect(sub.wearsBeforeWash, sub.id).toBeGreaterThanOrEqual(1);
      expect(sub.wearsBeforeWash, sub.id).toBeLessThanOrEqual(50);
    }
  });

  it('has choices in every slot, including the Indian additions from the plan', () => {
    for (const slot of SLOTS) expect(subcategoriesFor(slot.id).length).toBeGreaterThan(3);
    for (const id of [
      'dupatta',
      'stole',
      'joggers',
      'track_pants',
      'co_ord_set',
      'flats',
      'sports_shoes',
    ]) {
      expect(isSubcategoryId(id), id).toBe(true);
    }
    expect(getSubcategory('track_pants')?.style).toBe('activewear');
  });

  it('uses the brief’s wash defaults (t-shirt 1, shirt 1, jeans 4, jacket 8)', () => {
    expect(getSubcategory('t_shirt')?.wearsBeforeWash).toBe(1);
    expect(getSubcategory('shirt')?.wearsBeforeWash).toBe(1);
    expect(getSubcategory('jeans')?.wearsBeforeWash).toBe(4);
    expect(getSubcategory('jacket')?.wearsBeforeWash).toBe(8);
  });

  it('never asks to wash shoes or accessories', () => {
    expect(isWashableSlot('top')).toBe(true);
    expect(isWashableSlot('footwear')).toBe(false);
    expect(isWashableSlot('accessory')).toBe(false);
  });

  it('labels unknown subcategories readably instead of crashing', () => {
    expect(subcategoryLabel('kurta')).toBe('Kurta');
    expect(subcategoryLabel('nehru_jacket')).toBe('Nehru jacket');
    expect(subcategoryLabel('some_removed_thing')).toBe('some removed thing');
  });
});
