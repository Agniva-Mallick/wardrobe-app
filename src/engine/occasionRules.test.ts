import { describe, expect, it } from 'vitest';
import { isSubcategoryId } from '@/domain/categories';
import { isColorId } from '@/domain/colors';
import { isStyleFamilyId } from '@/domain/itemAttributes';
import { OCCASIONS } from '@/domain/occasions';
import { OCCASION_RULES, rulesFor, type OccasionRules } from './occasionRules';

describe('OCCASION_RULES', () => {
  it.each(OCCASIONS.map((o) => o.id))('%s has consistent rules', (id) => {
    const rules: OccasionRules = rulesFor(id);
    const [min, max] = rules.formality;
    expect(min).toBeGreaterThanOrEqual(1);
    expect(max).toBeLessThanOrEqual(5);
    expect(rules.target).toBeGreaterThanOrEqual(min);
    expect(rules.target).toBeLessThanOrEqual(max);
    expect(rules.styles.length).toBeGreaterThan(0);
    for (const style of [...rules.styles, ...rules.widerStyles]) {
      expect(isStyleFamilyId(style)).toBe(true);
    }
    expect(rules.styles.filter((s) => rules.widerStyles.includes(s))).toEqual([]);
    expect(rules.templates.length).toBeGreaterThan(0);
    for (const colour of [...(rules.colours?.prefer ?? []), ...(rules.colours?.avoid ?? [])]) {
      expect(isColorId(colour)).toBe(true);
    }
    for (const sub of rules.only ?? []) expect(isSubcategoryId(sub)).toBe(true);
    const [start, end] = rules.hours;
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeLessThanOrEqual(24);
    expect(start).toBeLessThan(end);
  });

  it('has no rules for occasions that no longer exist', () => {
    expect(Object.keys(OCCASION_RULES).sort()).toEqual(OCCASIONS.map((o) => o.id).sort());
  });
});
