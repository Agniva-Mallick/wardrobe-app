import { describe, expect, it } from 'vitest';
import { hexToRgb } from '@/domain/colorScience';
import { detectColors } from './detectColors';
import { fitWithin } from './imageMath';

const W = 48;
const H = 64;

/** Builds a W×H RGBA image; `paint(x, y)` returns a hex colour or null (transparent). */
function image(paint: (x: number, y: number) => string | null): Uint8ClampedArray {
  const data = new Uint8ClampedArray(W * H * 4);
  let seed = 1;
  const noise = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed % 9) - 4; // ±4 per channel, like sensor noise
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const hex = paint(x, y);
      if (hex === null) continue; // alpha stays 0
      const { r, g, b } = hexToRgb(hex);
      data.set([r + noise(), g + noise(), b + noise(), 255], i);
    }
  }
  return data;
}

const inBox = (x: number, y: number, x0: number, y0: number, x1: number, y1: number) =>
  x >= W * x0 && x < W * x1 && y >= H * y0 && y < H * y1;

const ids = (rgba: Uint8ClampedArray) => detectColors(rgba, W, H).map((color) => color.id);

describe('detectColors', () => {
  it('finds a navy shirt on a white bedsheet and ignores the sheet', () => {
    const photo = image((x, y) => (inBox(x, y, 0.25, 0.2, 0.75, 0.85) ? '#1d2745' : '#f2f2f0'));
    expect(ids(photo)).toEqual(['navy']);
  });

  it('reports both colours of a two-tone garment, biggest first', () => {
    const photo = image((x, y) => {
      if (!inBox(x, y, 0.2, 0.15, 0.8, 0.9)) return '#9a9a98'; // grey wall
      return y < H * 0.6 ? '#c32a30' : '#f5f5f3'; // red yoke, white body
    });
    const result = detectColors(photo, W, H);
    expect(result.map((color) => color.id)).toEqual(['red', 'white']);
    expect(result[0]?.share).toBeGreaterThan(result[1]?.share ?? 1);
  });

  it('handles a close-up where the garment fills the whole frame', () => {
    expect(ids(image(() => '#6d1c2b'))).toEqual(['maroon']);
  });

  it('removes a two-tone background (wall above, floor below)', () => {
    const photo = image((x, y) => {
      if (inBox(x, y, 0.3, 0.25, 0.7, 0.8)) return '#2e8a4b'; // green kurta
      return y < H / 2 ? '#d8c6a3' : '#6a4630'; // beige wall, brown floor
    });
    expect(ids(photo)).toEqual(['green']);
  });

  it('falls back to the centre when the garment covers most of the border', () => {
    // Jeans photographed close: denim reaches the left and right borders.
    const photo = image((_x, y) => (y > H * 0.15 && y < H * 0.85 ? '#4c6b90' : '#f3f3f1'));
    expect(ids(photo)).toEqual(['denim']);
  });

  it('does not mistake a garment touching the edges for background', () => {
    // Maroon kurta wider than the frame, mustard embroidery panel in the middle, grey wall
    // above and below. Maroon is a third of the border, but it also fills the centre, so it
    // must stay the main colour (without that rule only "mustard" would be left).
    const photo = image((x, y) => {
      if (inBox(x, y, 0.375, 0.375, 0.625, 0.625)) return '#cc9f2a';
      return y >= H * 0.2 && y < H * 0.8 ? '#6d1c2b' : '#9a9a98';
    });
    expect(ids(photo)[0]).toBe('maroon');
    expect(ids(photo)).toContain('mustard');
  });

  it('ignores transparent pixels', () => {
    const photo = image((x, y) => (inBox(x, y, 0.2, 0.2, 0.8, 0.8) ? '#1e8383' : null));
    expect(ids(photo)).toEqual(['teal']);
  });

  it('returns measured hex values and is deterministic', () => {
    const photo = image((x, y) => (inBox(x, y, 0.25, 0.2, 0.75, 0.85) ? '#1d2745' : '#f2f2f0'));
    const first = detectColors(photo, W, H);
    expect(first[0]?.hex).toMatch(/^#[0-9a-f]{6}$/);
    expect(detectColors(photo, W, H)).toEqual(first);
  });

  it('returns nothing for a fully transparent image', () => {
    expect(detectColors(new Uint8ClampedArray(W * H * 4), W, H)).toEqual([]);
  });
});

describe('fitWithin', () => {
  it('scales the longest side down and keeps the aspect ratio', () => {
    expect(fitWithin(4000, 3000, 800)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(3024, 4032, 256)).toEqual({ width: 192, height: 256 });
  });

  it('never upscales and never returns 0', () => {
    expect(fitWithin(500, 300, 800)).toEqual({ width: 500, height: 300 });
    expect(fitWithin(10000, 2, 256)).toEqual({ width: 256, height: 1 });
    expect(() => fitWithin(0, 10, 256)).toThrow();
  });
});
