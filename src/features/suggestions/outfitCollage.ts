import { brand } from '@/app/brand';
import { COLLAGE, collageLayout, coverCrop, fitText, type Rect } from './collageData';

export interface CollagePiece {
  name: string;
  /** A (signed) URL of the item's photo; null = draw the item's colours instead. */
  photoUrl: string | null;
  colorHex: readonly string[];
}

export interface CollageInput {
  title: string;
  subtitle?: string;
  pieces: readonly CollagePiece[];
}

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const STONE_900 = '#1c1917';
const STONE_600 = '#57534e';
const STONE_200 = '#e7e5e4';
const STONE_300 = '#d6d3d1';

/**
 * Loads a photo for drawing. CORS mode, like <ItemPhoto>: a cross-origin image loaded without
 * it "taints" the canvas, and a tainted canvas refuses to export the picture.
 */
async function loadImage(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = url;
  await img.decode();
  return img;
}

function roundedPath(ctx: CanvasRenderingContext2D, r: Rect, radius: number) {
  ctx.beginPath();
  // Rounded corners where supported (Chrome 99+, Safari 16+); square ones elsewhere.
  if (typeof ctx.roundRect === 'function') ctx.roundRect(r.x, r.y, r.width, r.height, radius);
  else ctx.rect(r.x, r.y, r.width, r.height);
}

/** The same diagonal colour bands <ItemPhoto> shows for an item without a photo. */
function drawColorBands(ctx: CanvasRenderingContext2D, r: Rect, colors: readonly string[]) {
  if (colors.length <= 1) {
    ctx.fillStyle = colors[0] ?? STONE_200;
    ctx.fillRect(r.x, r.y, r.width, r.height);
    return;
  }
  const gradient = ctx.createLinearGradient(r.x, r.y, r.x + r.width, r.y + r.height);
  const step = 1 / colors.length;
  colors.forEach((hex, i) => {
    gradient.addColorStop(i * step, hex);
    gradient.addColorStop((i + 1) * step, hex);
  });
  ctx.fillStyle = gradient;
  ctx.fillRect(r.x, r.y, r.width, r.height);
}

/**
 * Draws the outfit as one picture (1080×1350 JPEG): the title, a tile per piece with its name,
 * and the app's name at the bottom. Everything happens on the phone; nothing is uploaded.
 */
export async function drawOutfitCollage(input: CollageInput): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = COLLAGE.width;
  canvas.height = COLLAGE.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available');

  // A photo that fails to load (offline, expired link) becomes a colour tile, not an error.
  const pieces = input.pieces.slice(0, COLLAGE.maxPieces);
  const images = await Promise.all(
    pieces.map((piece) =>
      piece.photoUrl ? loadImage(piece.photoUrl).catch(() => null) : Promise.resolve(null),
    ),
  );

  ctx.fillStyle = brand.backgroundColor;
  ctx.fillRect(0, 0, COLLAGE.width, COLLAGE.height);

  const textWidth = COLLAGE.width - 2 * COLLAGE.padding;
  const measure = (s: string) => ctx.measureText(s).width;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = STONE_900;
  ctx.font = `700 60px ${FONT}`;
  ctx.fillText(fitText(input.title, textWidth, measure), COLLAGE.padding, 64);
  if (input.subtitle) {
    ctx.fillStyle = STONE_600;
    ctx.font = `400 36px ${FONT}`;
    ctx.fillText(fitText(input.subtitle, textWidth, measure), COLLAGE.padding, 140);
  }

  collageLayout(pieces.length).forEach((tile, i) => {
    const piece = pieces[i];
    if (!piece) return;
    const image = images[i];
    ctx.save();
    roundedPath(ctx, tile.photo, 28);
    ctx.clip();
    if (image) {
      ctx.fillStyle = STONE_200;
      ctx.fillRect(tile.photo.x, tile.photo.y, tile.photo.width, tile.photo.height);
      const crop = coverCrop(
        image.naturalWidth,
        image.naturalHeight,
        tile.photo.width,
        tile.photo.height,
      );
      ctx.drawImage(
        image,
        crop.x,
        crop.y,
        crop.width,
        crop.height,
        tile.photo.x,
        tile.photo.y,
        tile.photo.width,
        tile.photo.height,
      );
    } else {
      drawColorBands(ctx, tile.photo, piece.colorHex);
    }
    ctx.restore();
    // A thin outline, so a white kurta (photo or colour tile) doesn't melt into the background.
    roundedPath(ctx, tile.photo, 28);
    ctx.lineWidth = 2;
    ctx.strokeStyle = STONE_300;
    ctx.stroke();

    ctx.fillStyle = STONE_900;
    ctx.font = `600 32px ${FONT}`;
    ctx.fillText(fitText(piece.name, tile.label.maxWidth, measure), tile.label.x, tile.label.y);
  });

  ctx.fillStyle = brand.themeColor;
  ctx.font = `700 34px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`Styled with ${brand.name}`, COLLAGE.width / 2, COLLAGE.height - 72);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not make the picture'));
      },
      'image/jpeg',
      0.9,
    );
  });
}
