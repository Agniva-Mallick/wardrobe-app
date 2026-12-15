import { PHOTO_CONFIG } from './config';
import { detectColors, type DetectedColor } from './detectColors';
import { fitWithin } from './imageMath';

/**
 * Photo pipeline, entirely on the device (photos never go to an AI service):
 * decode (EXIF orientation applied) → 800 px WebP → 256 px thumbnail → colours from a 64 px copy.
 * Re-encoding through a canvas writes only pixels, so EXIF metadata (GPS location, camera
 * serial) is dropped: a hard privacy requirement (CLAUDE.md).
 */

export interface EncodedImage {
  blob: Blob;
  width: number;
  height: number;
}

export interface ProcessedPhoto {
  full: EncodedImage;
  thumb: EncodedImage;
  colors: DetectedColor[];
  /** Size of the file the user picked, for the bytes-per-item report. */
  originalBytes: number;
}

export class PhotoError extends Error {
  override name = 'PhotoError';
}

type Canvas = HTMLCanvasElement | OffscreenCanvas;
type Context2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

interface Decoded {
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}

/** DOM canvas on the main thread (widest support); OffscreenCanvas inside a worker (slice 4). */
function createCanvas(width: number, height: number): Canvas {
  if (typeof document === 'undefined') return new OffscreenCanvas(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function context2d(canvas: Canvas): Context2D {
  const context = canvas.getContext('2d');
  if (!context) throw new PhotoError('This browser can’t process photos (no canvas support).');
  return context;
}

function canvasToBlob(canvas: Canvas, type: string, quality: number): Promise<Blob> {
  if (!('toBlob' in canvas)) return canvas.convertToBlob({ type, quality });
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new PhotoError('Couldn’t encode the photo.'));
      },
      type,
      quality,
    );
  });
}

/**
 * WebP if the browser can encode it, else JPEG. Safari doesn't throw for an unsupported type:
 * it quietly returns a PNG (many times bigger), so check what actually came back.
 */
export async function encodeWithFallback(
  toBlob: (type: string, quality: number) => Promise<Blob>,
  quality: { webpQuality: number; jpegQuality: number },
): Promise<Blob> {
  const webp = await toBlob('image/webp', quality.webpQuality);
  if (webp.type === 'image/webp') return webp;
  const jpeg = await toBlob('image/jpeg', quality.jpegQuality);
  if (jpeg.type !== 'image/jpeg')
    throw new PhotoError('This browser can’t save photos as WebP or JPEG.');
  return jpeg;
}

async function decode(file: Blob): Promise<Decoded> {
  if (typeof createImageBitmap === 'function') {
    try {
      // 'from-image' applies the EXIF rotation, so portrait phone photos stay upright.
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        release: () => {
          bitmap.close();
        },
      };
    } catch {
      // Some browsers reject the options or the format here but can still decode via <img>.
    }
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch {
    URL.revokeObjectURL(url);
    throw new PhotoError('Couldn’t open this photo. Try a JPEG or PNG from your gallery.');
  }
  return {
    source: img,
    width: img.naturalWidth,
    height: img.naturalHeight,
    release: () => {
      URL.revokeObjectURL(url);
    },
  };
}

/** Draws `source` scaled to fit `maxSide`, on white (so transparent PNGs don't turn black). */
function drawScaled(source: CanvasImageSource, width: number, height: number, maxSide: number) {
  const size = fitWithin(width, height, maxSide);
  const canvas = createCanvas(size.width, size.height);
  const context = context2d(canvas);
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, size.width, size.height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, size.width, size.height);
  return { canvas, context, ...size };
}

export async function processPhoto(file: Blob): Promise<ProcessedPhoto> {
  if (file.type !== '' && !file.type.startsWith('image/')) {
    throw new PhotoError('That file isn’t a photo.');
  }
  if (file.size > PHOTO_CONFIG.maxInputBytes) {
    throw new PhotoError('That photo is too large. Pick one under 40 MB.');
  }

  const decoded = await decode(file);
  try {
    const full = drawScaled(
      decoded.source,
      decoded.width,
      decoded.height,
      PHOTO_CONFIG.full.maxSide,
    );
    // Thumbnail and colour sample come from the 800 px copy: cheaper than the original.
    const thumb = drawScaled(full.canvas, full.width, full.height, PHOTO_CONFIG.thumb.maxSide);
    const sample = drawScaled(
      full.canvas,
      full.width,
      full.height,
      PHOTO_CONFIG.colorSampleMaxSide,
    );
    const pixels = sample.context.getImageData(0, 0, sample.width, sample.height);

    const [fullBlob, thumbBlob] = await Promise.all([
      encodeWithFallback((type, q) => canvasToBlob(full.canvas, type, q), PHOTO_CONFIG.full),
      encodeWithFallback((type, q) => canvasToBlob(thumb.canvas, type, q), PHOTO_CONFIG.thumb),
    ]);

    return {
      full: { blob: fullBlob, width: full.width, height: full.height },
      thumb: { blob: thumbBlob, width: thumb.width, height: thumb.height },
      colors: detectColors(pixels.data, sample.width, sample.height),
      originalBytes: file.size,
    };
  } finally {
    decoded.release();
  }
}
