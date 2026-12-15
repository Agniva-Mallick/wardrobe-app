import { describe, expect, it } from 'vitest';
import { deltaE2000, hexToRgb, rgbToHex, rgbToLab } from './colorScience';

describe('rgbToLab', () => {
  it('maps white, black and pure red to their known CIELAB values', () => {
    const white = rgbToLab({ r: 255, g: 255, b: 255 });
    expect(white.L).toBeCloseTo(100, 1);
    expect(Math.abs(white.a)).toBeLessThan(0.01);
    expect(Math.abs(white.b)).toBeLessThan(0.01);

    expect(rgbToLab({ r: 0, g: 0, b: 0 }).L).toBeCloseTo(0, 5);

    const red = rgbToLab({ r: 255, g: 0, b: 0 });
    expect(red.L).toBeCloseTo(53.24, 1);
    expect(red.a).toBeCloseTo(80.09, 1);
    expect(red.b).toBeCloseTo(67.2, 1);
  });
});

describe('hex conversion', () => {
  it('round-trips and clamps', () => {
    expect(hexToRgb('#1f2a48')).toEqual({ r: 31, g: 42, b: 72 });
    expect(rgbToHex({ r: 31, g: 42, b: 72 })).toBe('#1f2a48');
    expect(rgbToHex({ r: 300, g: -4, b: 127.6 })).toBe('#ff0080');
    expect(() => hexToRgb('navy')).toThrow();
  });
});

describe('deltaE2000', () => {
  // Reference pairs from Sharma, Wu & Dalal (2005), "The CIEDE2000 color-difference formula".
  const pairs: [number, number, number, number, number, number, number][] = [
    [50, 2.6772, -79.7751, 50, 0, -82.7485, 2.0425],
    [50, 0, 0, 50, -1, 2, 2.3669],
    // Pairs 9, 11 and 15: hue angles on either side of the 0°/360° wrap (the error-prone part).
    [50, 2.49, -0.001, 50, -2.49, 0.0009, 7.1792],
    [50, 2.49, -0.001, 50, -2.49, 0.0011, 7.2195],
    [50, -0.001, 2.49, 50, 0.0011, -2.49, 4.7461],
    [50, 2.5, 0, 73, 25, -18, 27.1492],
    [60.2574, -34.0099, 36.2677, 60.4626, -34.1751, 39.4387, 1.2644],
    [22.7233, 20.0904, -46.694, 23.0331, 14.973, -42.5619, 2.0373],
  ];

  it.each(pairs)('matches the published value for (%f, %f, %f) vs (%f, %f, %f)', (...row) => {
    const [L1, a1, b1, L2, a2, b2, expected] = row;
    expect(deltaE2000({ L: L1, a: a1, b: b1 }, { L: L2, a: a2, b: b2 })).toBeCloseTo(expected, 4);
  });

  it('is symmetric and zero for identical colours', () => {
    const navy = rgbToLab(hexToRgb('#1f2a48'));
    const denim = rgbToLab(hexToRgb('#4b6a8e'));
    expect(deltaE2000(navy, navy)).toBe(0);
    expect(deltaE2000(navy, denim)).toBeCloseTo(deltaE2000(denim, navy), 10);
  });
});
