import { Check, ThumbsUp, X } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { itemDisplayName } from '@/domain/itemName';
import { occasionLabel } from '@/domain/occasions';
import type { Suggestion } from '@/engine/types';
import { collageDate } from '@/features/suggestions/collageData';
import { OutfitPieces, OutfitReasons } from '@/features/suggestions/OutfitPieces';
import { ShareOutfit } from '@/features/suggestions/ShareOutfit';
import { SkippedOutfit } from '@/features/suggestions/SkippedOutfit';
import { outfitItemIds, type SuggestionScreen } from '@/features/suggestions/suggestionData';
import { useSuggestionAction } from '@/features/suggestions/useSuggestionAction';
import type { Item } from '@/lib/supabase/types';
import { useLogWear } from './api';
import { washPromptIds } from './todayData';
import { WashPrompt } from './WashPrompt';

interface OutfitCardProps {
  screen: SuggestionScreen;
  suggestion: Suggestion;
  index: number;
  itemsById: ReadonlyMap<string, Item>;
}

/** One suggestion on Today: its pieces, why it works, and Wore it / Like / Skip. */
export function OutfitCard({ screen, suggestion, index, itemsById }: OutfitCardProps) {
  const headingId = useId();
  const logWear = useLogWear();
  const [action, choose] = useSuggestionAction(screen, suggestion.key);
  const [dueForWash, setDueForWash] = useState<string[]>([]);

  function woreIt() {
    logWear.mutate(
      { itemIds: outfitItemIds(suggestion), wornOn: screen.date, occasion: screen.occasion },
      {
        onSuccess: ({ dueForWash: due }) => {
          setDueForWash(washPromptIds(due, [...itemsById.values()]));
          choose('worn');
        },
      },
    );
  }

  const title = `Outfit ${String(index + 1)}`;
  const pieces = suggestion.pieces.map(({ item }) => ({ id: item.id, fallbackName: item.name }));

  if (action === 'skipped') {
    return (
      <SkippedOutfit
        headingId={headingId}
        title={title}
        onUndo={() => {
          choose('shown');
        }}
      />
    );
  }

  return (
    <article
      aria-labelledby={headingId}
      className={`rounded-2xl border bg-white p-4 ${action === 'worn' ? 'border-brand-300 ring-2 ring-brand-100' : 'border-stone-200'}`}
    >
      <div className="-mt-2 -mr-2 flex items-start justify-between gap-2">
        <h2 id={headingId} className="py-3 text-sm font-semibold text-stone-500">
          {title}
        </h2>
        <ShareOutfit
          className="text-right"
          title={`Outfit for ${occasionLabel(screen.occasion)}`}
          subtitle={collageDate(screen.date)}
          date={screen.date}
          pieces={pieces}
          itemsById={itemsById}
        />
      </div>

      <OutfitPieces pieces={pieces} itemsById={itemsById} nameOf={itemDisplayName} />
      <OutfitReasons reasons={suggestion.reasons} />

      {action === 'worn' ? (
        <>
          <p role="status" className="mt-4 flex items-center gap-2 font-medium text-brand-800">
            <Check aria-hidden className="size-5" />
            Logged for today
          </p>
          <WashPrompt itemIds={dueForWash} itemsById={itemsById} />
        </>
      ) : (
        <>
          {logWear.isError ? (
            <p role="alert" className="mt-3 text-sm text-red-700">
              Couldn&apos;t log that. Check your connection and try again.
            </p>
          ) : null}
          <div className="mt-4 flex gap-2">
            {/* Wore it gets the room; Like and Skip stay compact so all three fit a 360px phone. */}
            <Button className="flex-1" loading={logWear.isPending} onClick={woreIt}>
              <Check aria-hidden className="size-5" />
              Wore it
            </Button>
            <Button
              variant="secondary"
              size="sm"
              aria-pressed={action === 'liked'}
              className="aria-pressed:border-brand-700 aria-pressed:bg-brand-50 aria-pressed:text-brand-800"
              disabled={logWear.isPending}
              onClick={() => {
                choose(action === 'liked' ? 'shown' : 'liked');
              }}
            >
              <ThumbsUp aria-hidden className="size-4" />
              Like
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={logWear.isPending}
              onClick={() => {
                choose('skipped');
              }}
            >
              <X aria-hidden className="size-4" />
              Skip
            </Button>
          </div>
        </>
      )}
    </article>
  );
}
