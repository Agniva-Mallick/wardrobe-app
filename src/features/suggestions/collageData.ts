/**
 * Layout and text for the shared outfit picture. Pure (no canvas), so it is unit-tested in
 * Node; `outfitCollage.ts` does the drawing.
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const COLLAGE = {
  /** 4:5 portrait: WhatsApp and Instagram show it whole, without cropping. */
  width: 1080,
  height: 1350,
  padding: 64,
  gap: 32,
  headerHeight: 210,
  footerHeight: 100,
  /** Room under each photo for the piece's name. */
  labelHeight: 64,
  /** height / width: the same 3:4 tiles as the app's outfit cards. */
  tileAspect: 4 / 3,
  /** An outfit has at most 5 pieces (top, bottom, shoes, layer, accessory); 6 fit. */
  maxPieces: 6,
} as const;

export interface CollageTile {
  photo: Rect;
  /** Top-left of the name under the photo; it may be at most `maxWidth` wide. */
  label: { x: number; y: number; maxWidth: number };
}

/**
 * Tiles for `count` pieces: 1 column for one piece, 2 for up to four, 3 for five or six;
 * the tiles are as big as the space allows, the block is centred, and a shorter last row is
 * centred too (3 pieces = 2 + 1).
 */
export function collageLayout(count: number): CollageTile[] {
  const n = Math.min(Math.max(0, Math.floor(count)), COLLAGE.maxPieces);
  if (n === 0) return [];
  const cols = n === 1 ? 1 : n <= 4 ? 2 : 3;
  const rows = Math.ceil(n / cols);
  const areaWidth = COLLAGE.width - 2 * COLLAGE.padding;
  const areaHeight = COLLAGE.height - COLLAGE.headerHeight - COLLAGE.footerHeight;

  const widthFromColumns = (areaWidth - (cols - 1) * COLLAGE.gap) / cols;
  const rowHeight = (areaHeight - (rows - 1) * COLLAGE.gap) / rows;
  const widthFromRows = (rowHeight - COLLAGE.labelHeight) / COLLAGE.tileAspect;
  const tileWidth = Math.floor(Math.min(widthFromColumns, widthFromRows));
  const tileHeight = Math.round(tileWidth * COLLAGE.tileAspect);

  const blockHeight = rows * (tileHeight + COLLAGE.labelHeight) + (rows - 1) * COLLAGE.gap;
  const top = COLLAGE.headerHeight + Math.round((areaHeight - blockHeight) / 2);

  const tiles: CollageTile[] = [];
  for (let i = 0; i < n; i += 1) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const inRow = Math.min(cols, n - row * cols);
    const rowWidth = inRow * tileWidth + (inRow - 1) * COLLAGE.gap;
    const left = Math.round((COLLAGE.width - rowWidth) / 2);
    const x = left + col * (tileWidth + COLLAGE.gap);
    const y = top + row * (tileHeight + COLLAGE.labelHeight + COLLAGE.gap);
    tiles.push({
      photo: { x, y, width: tileWidth, height: tileHeight },
      label: { x, y: y + tileHeight + 14, maxWidth: tileWidth },
    });
  }
  return tiles;
}

/**
 * The part of an image that fills a tile without stretching (CSS `object-fit: cover`): the
 * largest centred crop with the tile's shape.
 */
export function coverCrop(
  imageWidth: number,
  imageHeight: number,
  tileWidth: number,
  tileHeight: number,
): Rect {
  const scale = Math.max(tileWidth / imageWidth, tileHeight / imageHeight);
  const width = tileWidth / scale;
  const height = tileHeight / scale;
  return { x: (imageWidth - width) / 2, y: (imageHeight - height) / 2, width, height };
}

/**
 * `text`, shortened with "…" until `measure` says it fits in `maxWidth` (the canvas can't wrap
 * or ellipsize by itself).
 */
export function fitText(text: string, maxWidth: number, measure: (s: string) => number): string {
  if (measure(text) <= maxWidth) return text;
  let end = text.length;
  while (end > 0 && measure(`${text.slice(0, end).trimEnd()}…`) > maxWidth) end -= 1;
  return end === 0 ? '' : `${text.slice(0, end).trimEnd()}…`;
}

/** The caption that goes with the picture, e.g. "Outfit for College: Navy kurta, …". */
export function shareCaption(title: string, names: readonly string[]): string {
  return names.length === 0 ? title : `${title}: ${names.join(', ')}`;
}

export function collageFileName(date: string): string {
  return `outfit-${date}.jpg`;
}

const collageDayFormat = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

/**
 * The date on the picture, always written out ("Sat, 9 Jan"): a picture sent today is often
 * looked at tomorrow, when "Tomorrow" would be wrong.
 */
export function collageDate(date: string): string {
  return collageDayFormat.format(new Date(`${date}T00:00:00Z`));
}
