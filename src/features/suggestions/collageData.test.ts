import { describe, expect, it } from 'vitest';
import {
  COLLAGE,
  collageDate,
  collageFileName,
  collageLayout,
  coverCrop,
  fitText,
  shareCaption,
  type Rect,
} from './collageData';

const inside = (r: Rect) =>
  r.x >= COLLAGE.padding &&
  r.x + r.width <= COLLAGE.width - COLLAGE.padding &&
  r.y >= COLLAGE.headerHeight &&
  r.y + r.height + COLLAGE.labelHeight <= COLLAGE.height - COLLAGE.footerHeight;

function at<T>(items: readonly T[], i: number): T {
  const item = items[i];
  if (item === undefined) throw new Error(`no item ${String(i)}`);
  return item;
}

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe('collageLayout', () => {
  it('returns no tiles for no pieces', () => {
    expect(collageLayout(0)).toEqual([]);
  });

  it.each([1, 2, 3, 4, 5, 6])(
    'keeps %i tiles inside the picture, 3:4, the same size, not overlapping',
    (n) => {
      const tiles = collageLayout(n).map((t) => t.photo);
      expect(tiles).toHaveLength(n);
      for (const tile of tiles) {
        expect(inside(tile)).toBe(true);
        expect(tile.height / tile.width).toBeCloseTo(4 / 3, 1);
        expect(tile.width).toBe(at(tiles, 0).width);
      }
      for (let i = 0; i < n; i += 1)
        for (let j = i + 1; j < n; j += 1) expect(overlaps(at(tiles, i), at(tiles, j))).toBe(false);
    },
  );

  it('puts 3 pieces as 2 + 1 with the last one centred', () => {
    const tiles = collageLayout(3).map((t) => t.photo);
    const [a, b, c] = [at(tiles, 0), at(tiles, 1), at(tiles, 2)];
    expect(a.y).toBe(b.y);
    expect(c.y).toBeGreaterThan(a.y);
    expect(c.x + c.width / 2).toBeCloseTo(COLLAGE.width / 2, 0);
  });

  it('uses 3 columns for 5 pieces', () => {
    const ys = new Set(collageLayout(5).map((t) => t.photo.y));
    expect(ys.size).toBe(2);
  });

  it('caps the pieces at the maximum', () => {
    expect(collageLayout(9)).toHaveLength(COLLAGE.maxPieces);
  });

  it('puts each name just under its photo, as wide as the photo', () => {
    for (const { photo, label } of collageLayout(4)) {
      expect(label.x).toBe(photo.x);
      expect(label.y).toBeGreaterThan(photo.y + photo.height);
      expect(label.y).toBeLessThan(photo.y + photo.height + COLLAGE.labelHeight);
      expect(label.maxWidth).toBe(photo.width);
    }
  });
});

describe('coverCrop', () => {
  it('crops the sides of a wide image for a tall tile', () => {
    expect(coverCrop(800, 600, 300, 400)).toEqual({ x: 175, y: 0, width: 450, height: 600 });
  });

  it('crops the top and bottom of a tall image for a wide tile', () => {
    expect(coverCrop(600, 1200, 300, 300)).toEqual({ x: 0, y: 300, width: 600, height: 600 });
  });

  it('keeps the whole image when the shapes match', () => {
    expect(coverCrop(600, 800, 300, 400)).toEqual({ x: 0, y: 0, width: 600, height: 800 });
  });
});

describe('fitText', () => {
  // One unit per character.
  const measure = (s: string) => s.length;

  it('keeps text that fits', () => {
    expect(fitText('Navy kurta', 10, measure)).toBe('Navy kurta');
  });

  it('shortens text that does not fit, without a space before the ellipsis', () => {
    // By character, like CSS text-overflow; a cut right after a space drops the space.
    expect(fitText('Navy cotton kurta', 8, measure)).toBe('Navy co…');
    expect(fitText('Navy cotton kurta', 6, measure)).toBe('Navy…');
    expect(fitText('Navy cotton kurta', 12, measure)).toBe('Navy cotton…');
  });

  it('gives up with an empty string when not even the ellipsis fits', () => {
    expect(fitText('Kurta', 0, measure)).toBe('');
  });
});

describe('shareCaption and collageFileName', () => {
  it('lists the pieces after the title', () => {
    expect(shareCaption('Outfit for College', ['Navy kurta', 'White churidar'])).toBe(
      'Outfit for College: Navy kurta, White churidar',
    );
    expect(shareCaption('Outfit for College', [])).toBe('Outfit for College');
  });

  it('names the file after the date', () => {
    expect(collageFileName('2026-12-31')).toBe('outfit-2026-12-31.jpg');
  });
});

describe('collageDate', () => {
  it('writes the date out in full, never "Tomorrow"', () => {
    expect(collageDate('2026-12-31')).toBe('Thu, 31 Dec');
    expect(collageDate('2027-01-09')).toBe('Sat, 9 Jan');
  });
});
