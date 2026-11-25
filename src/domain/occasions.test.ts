import { describe, expect, it } from 'vitest';
import { DEFAULT_OCCASION_CHOICES, OCCASIONS, isOccasionId, occasionLabel } from './occasions';

describe('occasions', () => {
  it('has unique ids', () => {
    const ids = OCCASIONS.map((o) => o.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps ids within the database limit (40 chars, lowercase snake_case)', () => {
    for (const { id } of OCCASIONS) {
      expect(id).toMatch(/^[a-z][a-z_]{0,39}$/);
    }
  });

  it('covers the Indian occasions from the brief', () => {
    for (const id of ['haldi', 'mehendi', 'sangeet', 'durga_puja', 'diwali', 'college_fest']) {
      expect(isOccasionId(id)).toBe(true);
    }
  });

  it('only offers known occasions as defaults', () => {
    expect(DEFAULT_OCCASION_CHOICES.every((id) => isOccasionId(id))).toBe(true);
  });

  it('labels known ids and falls back to the raw id', () => {
    expect(occasionLabel('durga_puja')).toBe('Durga Puja');
    expect(occasionLabel('retired_occasion')).toBe('retired_occasion');
  });
});
