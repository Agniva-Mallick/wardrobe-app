import { describe, expect, it } from 'vitest';
import { makeItem } from './testing';
import { outfitCountsWith, wholeCloset } from './unlocks';

const DATE = '2026-12-15';

const countFor = (result: ReturnType<typeof outfitCountsWith>, occasion: string) =>
  result.byOccasion.find((entry) => entry.occasion === occasion)?.count;

describe('outfitCountsWith', () => {
  const closet = () => [
    makeItem('t_shirt', ['white'], { id: 'tee-white' }),
    makeItem('t_shirt', ['black'], { id: 'tee-black' }),
    makeItem('jeans', ['denim'], { id: 'jeans' }),
    makeItem('sneakers', ['white'], { id: 'sneakers' }),
    makeItem('kolhapuri', ['brown'], { id: 'kolhapuri' }),
  ];

  it('counts the outfits an item makes, per occasion where it fits', () => {
    const result = outfitCountsWith('jeans', closet(), DATE);
    expect(countFor(result, 'college')).toBe(4); // 2 tops × 2 shoes
    expect(countFor(result, 'gym')).toBeUndefined(); // jeans aren't gym wear
    expect(countFor(result, 'wedding_ceremony')).toBeUndefined();
    // In the app's occasion order; the same outfit suits several occasions but counts once.
    expect(result.byOccasion[0]?.occasion).toBe('college');
    expect(countFor(result, 'casual')).toBe(4);
    expect(result.total).toBe(4);
  });

  it('counts the whole closet: clothes in the wash or lent count, deleted ones do not', () => {
    const items = closet().map((item) =>
      item.id === 'tee-black'
        ? { ...item, status: 'in_laundry' }
        : item.id === 'kolhapuri'
          ? { ...item, archived: true }
          : item,
    );
    expect(countFor(outfitCountsWith('jeans', items, DATE), 'college')).toBe(2);
    expect(wholeCloset(items).map((item) => item.status)).toEqual([
      'clean',
      'clean',
      'clean',
      'clean',
    ]);
  });

  it('leaves out outfits whose colours clash, or that never go together', () => {
    const items = [
      makeItem('t_shirt', ['red'], { id: 'tee-red' }),
      makeItem('trousers', ['mustard'], { id: 'mustard' }), // red + mustard: a clash
      makeItem('shorts', ['navy'], { id: 'shorts' }),
      makeItem('kurta', ['white'], { id: 'kurta' }),
      makeItem('sneakers', ['white']),
    ];
    const mustard = outfitCountsWith('mustard', items, DATE);
    expect(countFor(mustard, 'college')).toBe(1); // with the kurta only
    const shorts = outfitCountsWith('shorts', items, DATE);
    expect(countFor(shorts, 'college')).toBe(1); // the tee; never kurta + shorts
  });

  it('counts what a layer can go over', () => {
    const items = [
      makeItem('saree', ['blue']),
      makeItem('shirt', ['white']),
      makeItem('trousers', ['grey']),
      makeItem('formal_shoes', ['black']),
      makeItem('blazer', ['navy'], { id: 'blazer' }),
    ];
    expect(countFor(outfitCountsWith('blazer', items, DATE), 'office')).toBe(1);
  });

  it('stops counting at 99, and knows nothing of unknown items', () => {
    const items = [
      makeItem('jeans', ['denim'], { id: 'jeans' }),
      ...Array.from({ length: 12 }, () => makeItem('t_shirt', ['white'])),
      ...Array.from({ length: 10 }, () => makeItem('sneakers', ['black'])),
    ];
    expect(countFor(outfitCountsWith('jeans', items, DATE), 'college')).toBe(99);
    expect(outfitCountsWith('jeans', items, DATE).total).toBe(99);
    expect(outfitCountsWith('nope', items, DATE)).toEqual({ total: 0, byOccasion: [] });
  });
});

describe('outfitCountsWith for accessories', () => {
  it('counts a belt only with outfits it can go on', () => {
    const items = [
      makeItem('belt', ['brown'], { id: 'belt' }),
      makeItem('shirt', ['white']),
      makeItem('trousers', ['grey']),
      makeItem('kurta', ['maroon']),
      makeItem('pyjama', ['white']),
      makeItem('formal_shoes', ['black']),
    ];
    // shirt + trousers only: a kurta covers the waist, a pyjama has a drawstring.
    expect(countFor(outfitCountsWith('belt', items, DATE), 'office')).toBe(1);
  });
});
