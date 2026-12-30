import { Share2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { itemDisplayName } from '@/domain/itemName';
import { photoUrls } from '@/lib/photos/photoUrls';
import type { Item } from '@/lib/supabase/types';
import { collageFileName, shareCaption } from './collageData';
import { drawOutfitCollage, type CollagePiece } from './outfitCollage';
import type { Piece } from './OutfitPieces';

interface ShareOutfitProps {
  /** Big text on the picture, e.g. "Outfit for College". */
  title: string;
  /** Smaller text under it, e.g. the date. */
  subtitle?: string;
  /** The day it's for (names the file). */
  date: string;
  pieces: readonly Piece[];
  itemsById: ReadonlyMap<string, Item>;
  className?: string;
}

type ShareState =
  | { step: 'idle' }
  | { step: 'working' }
  /** The picture is made but the browser wants a fresh tap before it opens the share sheet. */
  | { step: 'ready'; file: File }
  | { step: 'saved' }
  | { step: 'failed' };

const isDomError = (error: unknown, name: string) =>
  error instanceof DOMException && error.name === name;

function download(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  // Revoking at once can cancel the download in some browsers.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10_000);
}

/**
 * "Share": draws the outfit as one picture on the phone and opens the share sheet (WhatsApp,
 * Instagram, …). Where sharing files isn't supported (most desktops) the picture is
 * downloaded instead. Nothing is uploaded by the app.
 */
export function ShareOutfit({
  title,
  subtitle,
  date,
  pieces,
  itemsById,
  className = '',
}: ShareOutfitProps) {
  const [state, setState] = useState<ShareState>({ step: 'idle' });
  const names = pieces.map((piece) => {
    const row = itemsById.get(piece.id);
    return row ? itemDisplayName(row) : piece.fallbackName;
  });

  async function makeFile(): Promise<File> {
    const collagePieces = await Promise.all(
      pieces.map(async (piece, i): Promise<CollagePiece> => {
        const row = itemsById.get(piece.id);
        // The full photo (800px): the 256px thumbnail looks blurry at this size.
        const path = row?.photo_path ?? row?.thumb_path ?? null;
        const photoUrl = path ? await photoUrls.get(path).catch(() => null) : null;
        return { name: names[i] ?? piece.fallbackName, photoUrl, colorHex: row?.color_hex ?? [] };
      }),
    );
    const blob = await drawOutfitCollage({ title, subtitle, pieces: collagePieces });
    return new File([blob], collageFileName(date), { type: 'image/jpeg' });
  }

  async function send(file: File) {
    try {
      await navigator.share({ files: [file], title, text: shareCaption(title, names) });
      setState({ step: 'idle' });
    } catch (error) {
      // Closing the share sheet isn't an error.
      if (isDomError(error, 'AbortError')) setState({ step: 'idle' });
      // Browsers only open the sheet shortly after a tap; making the picture can take longer
      // (photos to download), so ask for one more tap with the picture ready.
      else if (isDomError(error, 'NotAllowedError')) setState({ step: 'ready', file });
      else setState({ step: 'failed' });
    }
  }

  async function start() {
    setState({ step: 'working' });
    let file: File;
    try {
      file = await makeFile();
    } catch {
      setState({ step: 'failed' });
      return;
    }
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
      await send(file);
    } else {
      download(file);
      setState({ step: 'saved' });
    }
  }

  return (
    <div className={className}>
      <Button
        variant={state.step === 'ready' ? 'secondary' : 'ghost'}
        size="sm"
        loading={state.step === 'working'}
        onClick={() => {
          void (state.step === 'ready' ? send(state.file) : start());
        }}
      >
        <Share2 aria-hidden className="size-4" />
        {state.step === 'ready' ? 'Send picture' : 'Share'}
      </Button>
      {state.step === 'saved' ? (
        <p role="status" className="mt-1 ml-auto max-w-48 text-sm text-stone-600">
          Picture saved to your downloads.
        </p>
      ) : null}
      {state.step === 'failed' ? (
        <p role="alert" className="mt-1 ml-auto max-w-48 text-sm text-red-700">
          Couldn&apos;t make the picture. Try again.
        </p>
      ) : null}
    </div>
  );
}
