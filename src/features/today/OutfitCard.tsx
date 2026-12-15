import { Check, Sparkles, ThumbsUp, X } from 'lucide-react';
import { useId, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { itemDisplayName } from '@/domain/itemName';
import type { Suggestion } from '@/engine/types';
import { ItemPhoto } from '@/features/closet/ItemPhoto';
import type { Item } from '@/lib/supabase/types';
import { useLogWear, useReactToSuggestion } from './api';
import { saveAction, savedActions, type SuggestionAction } from './shownLog';
import { outfitItemIds, washPromptIds, type TodayScreen } from './todayData';
import { WashPrompt } from './WashPrompt';

interface OutfitCardProps {
  screen: TodayScreen;
  suggestion: Suggestion;
  index: number;
  itemsById: ReadonlyMap<string, Item>;
}

/** One suggestion: its pieces, why it works, and Wore it / Like / Skip. */
export function OutfitCard({ screen, suggestion, index, itemsById }: OutfitCardProps) {
  const headingId = useId();
  const logWear = useLogWear();
  const react = useReactToSuggestion();
  // Restored for a screen seen earlier today (see shownLog.ts).
  const [action, setAction] = useState<SuggestionAction>(
    () => savedActions(screen.date, screen.signature)[suggestion.key] ?? 'shown',
  );
  const [dueForWash, setDueForWash] = useState<string[]>([]);

  function choose(next: SuggestionAction) {
    setAction(next);
    saveAction(screen.date, screen.signature, suggestion.key, next);
    react.mutate({ screen, outfitKey: suggestion.key, action: next });
  }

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

  if (action === 'skipped') {
    return (
      <article
        aria-labelledby={headingId}
        className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-stone-300 px-4 py-2"
      >
        <h2 id={headingId} className="text-sm text-stone-500">
          {title} skipped
        </h2>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            choose('shown');
          }}
        >
          Undo
        </Button>
      </article>
    );
  }

  return (
    <article
      aria-labelledby={headingId}
      className={`rounded-2xl border bg-white p-4 ${action === 'worn' ? 'border-brand-300 ring-2 ring-brand-100' : 'border-stone-200'}`}
    >
      <h2 id={headingId} className="text-sm font-semibold text-stone-500">
        {title}
      </h2>

      <ul aria-label="Pieces" className="mt-2 grid grid-cols-4 gap-2">
        {suggestion.pieces.map(({ item: piece }) => {
          const row = itemsById.get(piece.id);
          const name = row ? itemDisplayName(row) : piece.name;
          return (
            <li key={piece.id} className="min-w-0">
              <Link
                to={`/closet/${piece.id}`}
                className="block rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
              >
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
              </Link>
            </li>
          );
        })}
      </ul>

      <ul aria-label="Why it works" className="mt-3 space-y-1">
        {suggestion.reasons.map((reason) => (
          <li key={reason} className="flex items-start gap-2 text-sm text-stone-700">
            <Sparkles aria-hidden className="mt-0.5 size-4 shrink-0 text-brand-600" />
            {reason}
          </li>
        ))}
      </ul>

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
