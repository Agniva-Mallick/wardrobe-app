import { describe, expect, it } from 'vitest';
import { hexToRgb, rgbToLab } from './colorScience';
import { COLORS, nearestColor } from './colors';

const nearest = (hex: string) => nearestColor(rgbToLab(hexToRgb(hex)));

describe('named colour palette', () => {
  it('has unique ids and valid hex values', () => {
    const ids = COLORS.map((color) => color.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const color of COLORS) expect(color.hex).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('maps every palette colour to itself (except manual-only gold)', () => {
    for (const color of COLORS) {
      if ('manualOnly' in color) continue;
      expect(nearest(color.hex), color.id).toBe(color.id);
    }
  });

  it.each([
    ['#121212', 'black'],
    ['#fbfbfb', 'white'],
    ['#a9a9a9', 'grey'],
    ['#19223b', 'navy'],
    ['#5a7ca3', 'denim'],
    ['#c8102e', 'red'],
    ['#7b2232', 'maroon'],
    ['#87ceeb', 'sky_blue'],
    ['#556b2f', 'olive'],
    ['#d2b48c', 'beige'],
    ['#ffd23f', 'yellow'],
    ['#ff7f2a', 'orange'],
    ['#ffb6c1', 'pink'],
    ['#7a4aa8', 'purple'],
    ['#228b22', 'green'],
  ])('names %s as %s', (hex, expected) => {
    expect(nearest(hex)).toBe(expected);
  });

  it('never auto-detects gold', () => {
    expect(nearest('#b8923a')).not.toBe('gold');
  });
});
