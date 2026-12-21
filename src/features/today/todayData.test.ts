import { describe, expect, it } from 'vitest';
import { backFromWash, washPromptIds } from './todayData';

describe('Today laundry helpers', () => {
  it('only prompts to wash washable items', () => {
    const items = [
      { id: 'kurta', category: 'top', subcategory: 'kurta' },
      { id: 'shoes', category: 'footwear', subcategory: 'sneakers' },
    ];
    expect(washPromptIds(['kurta', 'shoes', 'gone'], items)).toEqual(['kurta']);
  });

  it('sends clothes that need ironing to the istriwala when back from the wash', () => {
    expect(
      backFromWash([
        { id: 'shirt', category: 'top', subcategory: 'shirt' },
        { id: 'tee', category: 'top', subcategory: 't_shirt' },
        { id: 'saree', category: 'one_piece', subcategory: 'saree' },
        { id: 'jeans', category: 'bottom', subcategory: 'jeans' },
      ]),
    ).toEqual({ toIroning: ['shirt', 'saree'], toClean: ['tee', 'jeans'] });
  });
});
