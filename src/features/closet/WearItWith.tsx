import { RotateCcw, Shuffle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { itemDisplayName } from '@/domain/itemName';
import { occasionLabel, type OccasionId } from '@/domain/occasions';
import { hashString } from '@/domain/random';
import { ENGINE_CONFIG } from '@/engine/config';
import { localIsoDate } from '@/engine/dates';
import { toEngineItem } from '@/engine/items';
import { suggestOutfits } from '@/engine/suggest';
import { outfitCountsWith, wholeCloset } from '@/engine/unlocks';
import { pieceWarning } from '@/features/plan/planData';
import { useProfile } from '@/features/profile/api';
import { OutfitPieces, OutfitReasons } from '@/features/suggestions/OutfitPieces';
import { defaultOccasion } from '@/features/suggestions/suggestionData';
import type { Item } from '@/lib/supabase/types';
import { useItems } from './api';
import { outfitsLabel, startingOccasion } from './wearItWithData';

const MAX = ENGINE_CONFIG.unlocks.maxCount;
const NO_KEYS: readonly string[] = [];

interface Request {
  occasion: OccasionId | null;
  round: number;
  seenKeys: readonly string[];
}

/**
 * "Wear it with": what the rest of the closet makes with this piece, per occasion. These are
 * ideas, not today's outfit: the whole closet counts (the wash gives clothes back), weather is
 * left out, and nothing goes to `suggestion_events` (browsing "what goes with this" isn't a
 * choice of what to wear, so it would muddy the ranker's training data).
 */
export function WearItWith({ item }: { item: Item }) {
  const items = useItems();
  const profile = useProfile();
  const [params, setParams] = useSearchParams();
  const today = localIsoDate();

  const closet = useMemo(
    () => wholeCloset((items.data ?? []).flatMap((row) => toEngineItem(row) ?? [])),
    [items.data],
  );
  const counts = useMemo(() => outfitCountsWith(item.id, closet, today), [item.id, closet, today]);

  const asked = params.get('with');
  const occasion =
    counts.byOccasion.find((entry) => entry.occasion === asked)?.occasion ??
    startingOccasion(
      counts.byOccasion,
      item.occasion_tags,
      defaultOccasion(profile.data?.default_occasion),
    );

  const [shuffle, setShuffle] = useState<Request>({ occasion, round: 0, seenKeys: NO_KEYS });
  const request: Request =
    shuffle.occasion === occasion ? shuffle : { occasion, round: 0, seenKeys: NO_KEYS };

  const result = useMemo(
    () =>
      occasion === null
        ? null
        : suggestOutfits({
            occasion,
            date: today,
            weather: null,
            items: closet,
            seed: hashString(`${item.id}|${occasion}`) + request.round,
            excludeKeys: request.seenKeys,
            anchorItemId: item.id,
          }),
    [occasion, today, closet, item.id, request.round, request.seenKeys],
  );

  const itemsById = useMemo(
    () => new Map((items.data ?? []).map((row) => [row.id, row])),
    [items.data],
  );

  function pick(id: OccasionId) {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.set('with', id);
        return next;
      },
      { replace: true },
    );
  }

  return (
    <section aria-labelledby="wear-it-with" className="mt-8">
      <h2 id="wear-it-with" className="text-lg font-semibold">
        Wear it with
      </h2>
      {counts.total === 0 ? (
        <p className="mt-1 text-sm text-stone-600">
          Nothing in your closet makes an outfit with it yet. Add a few more pieces and ideas will
          show up here.
        </p>
      ) : (
        <>
          <p className="mt-1 text-sm text-stone-600">
            Goes into <strong className="text-stone-900">{outfitsLabel(counts.total, MAX)}</strong>{' '}
            from your closet.
          </p>
          <div
            role="group"
            aria-label="Occasion"
            className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1"
          >
            {counts.byOccasion.map((entry) => (
              <button
                key={entry.occasion}
                type="button"
                aria-pressed={entry.occasion === occasion}
                // "College 4 outfits": the visible "College 4" alone reads as a bare number. The
                // name must contain the visible text (WCAG 2.5.3, so voice control works).
                aria-label={`${occasionLabel(entry.occasion)} ${outfitsLabel(entry.count, MAX)}`}
                onClick={() => {
                  pick(entry.occasion);
                }}
                className="flex min-h-11 shrink-0 items-center rounded-full border border-stone-300 bg-white px-4 text-sm font-medium whitespace-nowrap aria-pressed:border-brand-700 aria-pressed:bg-brand-700 aria-pressed:text-white"
              >
                {occasionLabel(entry.occasion)}{' '}
                {/* Same colour as the label: a faded count on teal failed contrast (3.7:1). */}
                <span className="ml-1.5 text-xs font-semibold tabular-nums">
                  {entry.count >= MAX ? `${String(MAX)}+` : entry.count}
                </span>
              </button>
            ))}
          </div>

          {result && result.suggestions.length > 0 ? (
            <ul aria-label="Outfits" className="mt-3 space-y-3">
              {result.suggestions.map((suggestion, index) => (
                <li
                  key={suggestion.key}
                  aria-label={`Outfit ${String(index + 1)}`}
                  className="rounded-2xl border border-stone-200 bg-white p-4"
                >
                  <OutfitPieces
                    pieces={suggestion.pieces
                      .filter((piece) => piece.item.id !== item.id)
                      .map((piece) => ({
                        id: piece.item.id,
                        fallbackName: piece.item.name,
                        // Ideas include clothes that are away; say which ("In laundry").
                        warning: pieceWarning(itemsById.get(piece.item.id), today, today),
                      }))}
                    itemsById={itemsById}
                    nameOf={itemDisplayName}
                  />
                  <OutfitReasons reasons={suggestion.reasons} />
                </li>
              ))}
            </ul>
          ) : result?.missing ? (
            <p className="mt-3 text-sm text-stone-600">{result.missing}</p>
          ) : null}

          <div className="mt-3">
            {result && result.suggestions.length > 0 ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setShuffle({
                    occasion,
                    round: request.round + 1,
                    seenKeys: [...request.seenKeys, ...result.suggestions.map((s) => s.key)],
                  });
                }}
              >
                <Shuffle aria-hidden className="size-4" />
                Other outfits
              </Button>
            ) : request.round > 0 ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setShuffle({ occasion, round: 0, seenKeys: NO_KEYS });
                }}
              >
                <RotateCcw aria-hidden className="size-4" />
                Start over
              </Button>
            ) : null}
          </div>
          <p className="mt-3 text-xs text-stone-500">
            Ideas from your whole closet, including clothes in the wash. Today picks from
            what&apos;s ready to wear.
          </p>
        </>
      )}
    </section>
  );
}
