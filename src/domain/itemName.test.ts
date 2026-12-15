import { describe, expect, it } from 'vitest';
import { statusChange } from './itemAttributes';
import { itemDisplayName } from './itemName';

const parts = { name: null, subcategory: 'kurta', colors: ['navy'], pattern: null, fabric: null };

describe('itemDisplayName', () => {
  it('prefers the user’s own name', () => {
    expect(itemDisplayName({ ...parts, name: '  Diwali kurta ' })).toBe('Diwali kurta');
  });

  it('builds "Colour pattern fabric thing" when there is no name', () => {
    expect(itemDisplayName(parts)).toBe('Navy kurta');
    expect(
      itemDisplayName({ ...parts, subcategory: 'shirt', pattern: 'checked', fabric: 'cotton' }),
    ).toBe('Navy checked cotton shirt');
    expect(itemDisplayName({ ...parts, colors: ['sky_blue'], subcategory: 't_shirt' })).toBe(
      'Sky blue t-shirt',
    );
  });

  it('does not repeat a word (denim colour, denim fabric, denim jacket)', () => {
    const denim = { ...parts, colors: ['denim'], fabric: 'denim' };
    expect(itemDisplayName({ ...denim, subcategory: 'jeans' })).toBe('Denim jeans');
    expect(itemDisplayName({ ...denim, subcategory: 'denim_jacket' })).toBe('Denim jacket');
  });

  it('leaves out "solid", empty colours and a blank name', () => {
    expect(itemDisplayName({ ...parts, name: '  ', pattern: 'solid', colors: [] })).toBe('Kurta');
  });
});

describe('statusChange', () => {
  it('resets the wear counter when an item goes to the laundry', () => {
    expect(statusChange('in_laundry')).toEqual({
      status: 'in_laundry',
      lent_to: null,
      wears_since_wash: 0,
    });
  });

  it('keeps lent_to only while lent', () => {
    expect(statusChange('lent', '  Riya ')).toEqual({ status: 'lent', lent_to: 'Riya' });
    expect(statusChange('lent', '   ')).toEqual({ status: 'lent', lent_to: null });
    expect(statusChange('clean', 'Riya')).toEqual({ status: 'clean', lent_to: null });
  });
});
