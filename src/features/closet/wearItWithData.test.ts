import { describe, expect, it } from 'vitest';
import { outfitsLabel, startingOccasion } from './wearItWithData';

const counts = [
  { occasion: 'college', count: 4 },
  { occasion: 'casual', count: 9 },
  { occasion: 'diwali', count: 2 },
] as const;

describe('startingOccasion', () => {
  it("prefers the item's own occasion tags, then the usual day, then the most outfits", () => {
    expect(startingOccasion(counts, ['gym', 'diwali'], 'college')).toBe('diwali');
    expect(startingOccasion(counts, [], 'college')).toBe('college');
    expect(startingOccasion(counts, [], 'office')).toBe('casual');
    expect(startingOccasion([], ['college'], 'college')).toBeNull();
  });
});

describe('outfitsLabel', () => {
  it('counts, with a ceiling', () => {
    expect(outfitsLabel(1, 99)).toBe('1 outfit');
    expect(outfitsLabel(14, 99)).toBe('14 outfits');
    expect(outfitsLabel(99, 99)).toBe('99+ outfits');
  });
});
