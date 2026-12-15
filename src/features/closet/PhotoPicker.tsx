import { Camera, ImagePlus } from 'lucide-react';
import { useId, useState, type ChangeEvent } from 'react';
import { Spinner } from '@/components/ui/Spinner';
import { PhotoError, processPhoto, type ProcessedPhoto } from '@/lib/photos/processPhoto';

export interface PickedPhoto {
  processed: ProcessedPhoto;
  /** data: URL of the processed image, for the preview (nothing to revoke, StrictMode-safe). */
  previewUrl: string;
}

interface PhotoPickerProps {
  onPicked: (photo: PickedPhoto) => void;
  compact?: boolean;
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read the image'));
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error('Could not read the image'));
    };
    reader.readAsDataURL(blob);
  });
}

const tile =
  'flex min-h-28 flex-1 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-stone-300 bg-white px-3 text-center font-medium hover:border-brand-600 has-focus-visible:ring-2 has-focus-visible:ring-brand-700';

/**
 * Camera or gallery. Everything happens on the phone: resize, re-encode (drops EXIF/GPS),
 * thumbnail and colour detection. Only the two small re-encoded files are uploaded later.
 */
export function PhotoPicker({ onPicked, compact = false }: PhotoPickerProps) {
  const ids = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = ''; // so picking the same file again still fires `change`
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const processed = await processPhoto(file);
      onPicked({ processed, previewUrl: await readAsDataUrl(processed.full.blob) });
    } catch (caught) {
      setError(
        caught instanceof PhotoError
          ? caught.message
          : "Couldn't read that photo. Try another one, or take a new photo.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (busy) {
    return (
      <div
        role="status"
        className="flex min-h-28 items-center justify-center gap-3 rounded-2xl bg-white text-stone-600"
      >
        <Spinner className="size-6" />
        Preparing photo…
      </div>
    );
  }

  return (
    <div>
      <div className={`flex gap-3 ${compact ? '' : 'flex-col sm:flex-row'}`}>
        <label htmlFor={`${ids}-camera`} className={tile}>
          <Camera aria-hidden className="size-7 text-brand-700" strokeWidth={1.75} />
          Take a photo
        </label>
        <input
          id={`${ids}-camera`}
          type="file"
          accept="image/*"
          // Opens the rear camera straight away on phones (ignored on desktop).
          capture="environment"
          className="sr-only"
          onChange={(event) => {
            void handleChange(event);
          }}
        />
        <label htmlFor={`${ids}-gallery`} className={tile}>
          <ImagePlus aria-hidden className="size-7 text-brand-700" strokeWidth={1.75} />
          Choose from gallery
        </label>
        <input
          id={`${ids}-gallery`}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(event) => {
            void handleChange(event);
          }}
        />
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
