import { describe, expect, it } from 'vitest';
import { fakeItem } from '@/test/fakes';
import {
  filterItems,
  filtersFromParams,
  filtersToParams,
  hasActiveFilters,
  NO_FILTERS,
} from './filterItems';

const kurta = fakeItem({ subcategory: 'kurta', colors: ['navy'], fabric: 'cotton' });
const jeans = fakeItem({
  category: 'bottom',
  subcategory: 'jeans',
  colors: ['denim'],
  fabric: 'denim',
  style_family: 'western',
  status: 'in_laundry',
});
const saree = fakeItem({
  category: 'one_piece',
  subcategory: 'saree',
  colors: ['red', 'gold'],
  fabric: 'silk',
  name: 'Didi’s wedding saree',
  status: 'lent',
  lent_to: 'Riya',
});
const all = [kurta, jeans, saree];

const search = (q: string) => filterItems(all, { ...NO_FILTERS, q }).map((item) => item.id);

describe('filterItems', () => {
  it('returns everything without filters', () => {
    expect(filterItems(all, NO_FILTERS)).toEqual(all);
  });

  it('needs every typed word to match somewhere (any order, any case)', () => {
    expect(search('navy kurta')).toEqual([kurta.id]);
    expect(search('KURTA navy')).toEqual([kurta.id]);
    expect(search('navy jeans')).toEqual([]);
  });

  it('finds items by alias, colour, fabric, own name, status and who has it', () => {
    expect(search('panjabi')).toEqual([kurta.id]); // Bengali name for a kurta
    expect(search('gold')).toEqual([saree.id]); // second colour counts too
    expect(search('silk')).toEqual([saree.id]);
    expect(search('wedding')).toEqual([saree.id]);
    expect(search('laundry')).toEqual([jeans.id]);
    expect(search('riya')).toEqual([saree.id]);
  });

  it('combines slot, status, style and colour filters', () => {
    expect(filterItems(all, { ...NO_FILTERS, slot: 'bottom' })).toEqual([jeans]);
    expect(filterItems(all, { ...NO_FILTERS, status: 'clean' })).toEqual([kurta]);
    expect(filterItems(all, { ...NO_FILTERS, style: 'ethnic', color: 'red' })).toEqual([saree]);
    expect(filterItems(all, { ...NO_FILTERS, slot: 'top', status: 'lent' })).toEqual([]);
  });
});

describe('filters in the URL', () => {
  it('round-trips through search params and leaves out empty values', () => {
    const filters = {
      q: 'navy',
      slot: 'top',
      status: 'clean',
      style: null,
      color: 'navy',
    } as const;
    const params = filtersToParams(filters);
    expect(params.toString()).toBe('q=navy&slot=top&status=clean&color=navy');
    expect(filtersFromParams(params)).toEqual(filters);
    expect(hasActiveFilters(filters)).toBe(true);
    expect(hasActiveFilters(NO_FILTERS)).toBe(false);
  });

  it('ignores values it does not know (old or hand-edited links)', () => {
    const filters = filtersFromParams(new URLSearchParams('slot=hat&status=dirty&color=navy'));
    expect(filters).toEqual({ ...NO_FILTERS, color: 'navy' });
  });
});
