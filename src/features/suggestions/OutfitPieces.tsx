import { Sparkles } from 'lucide-react';
import { Link } from 'react-router';
import { ItemPhoto } from '@/features/closet/ItemPhoto';
import type { Item } from '@/lib/supabase/types';

export interface Piece {
  id: string;
  /** Shown when the item isn't in the closet any more (deleted since). */
  fallbackName: string;
  /** A warning under the photo, e.g. "In the wash". */
  warning?: string | null;
}

interface OutfitPiecesProps {
  pieces: readonly Piece[];
  itemsById: ReadonlyMap<string, Item>;
  /** Names come from the live closet row, so a renamed item shows its new name. */
  nameOf: (item: Item) => string;
}

/** The pieces of an outfit as photo tiles, each linking to the item's page. */
export function OutfitPieces({ pieces, itemsById, nameOf }: OutfitPiecesProps) {
  return (
    <ul aria-label="Pieces" className="mt-2 grid grid-cols-4 gap-2">
      {pieces.map((piece) => {
        const row = itemsById.get(piece.id);
        const name = row ? nameOf(row) : piece.fallbackName;
        const tile = (
          <>
            <ItemPhoto
              path={row?.thumb_path ?? null}
              colorHex={row?.color_hex ?? []}
              alt=""
              className="aspect-[3/4] rounded-lg"
            />
            <span className="mt-1 line-clamp-2 text-xs leading-snug font-medium">
              {name}
              {row?.is_demo ? <span className="sr-only"> (demo item)</span> : null}
            </span>
            {piece.warning ? (
              <span className="mt-0.5 block text-xs leading-snug font-medium text-amber-800">
                {piece.warning}
              </span>
            ) : null}
          </>
        );
        return (
          <li key={piece.id} className="min-w-0">
            {row ? (
              <Link
                to={`/closet/${piece.id}`}
                className="block rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
              >
                {tile}
              </Link>
            ) : (
              <div className="opacity-60">{tile}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** "Why it works": the engine's 1–3 reasons. */
export function OutfitReasons({ reasons }: { reasons: readonly string[] }) {
  return (
    <ul aria-label="Why it works" className="mt-3 space-y-1">
      {reasons.map((reason) => (
        <li key={reason} className="flex items-start gap-2 text-sm text-stone-700">
          <Sparkles aria-hidden className="mt-0.5 size-4 shrink-0 text-brand-600" />
          {reason}
        </li>
      ))}
    </ul>
  );
}
