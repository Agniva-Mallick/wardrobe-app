import { CalendarHeart, Check } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { itemDisplayName } from '@/domain/itemName';
import { occasionLabel } from '@/domain/occasions';
import type { IsoDate } from '@/engine/types';
import { pieceWarning, planHeading, type Plan } from '@/features/plan/planData';
import { OutfitPieces } from '@/features/suggestions/OutfitPieces';
import type { Item } from '@/lib/supabase/types';
import { useLogWear } from './api';
import { washPromptIds } from './todayData';
import { WashPrompt } from './WashPrompt';

interface PlannedTodayCardProps {
  plan: Plan;
  today: IsoDate;
  itemsById: ReadonlyMap<string, Item>;
  /** Every piece is already logged for today (e.g. after a reload). */
  alreadyWorn: boolean;
}

/** An outfit planned for today, at the top of Today, with Wore it. */
export function PlannedTodayCard({ plan, today, itemsById, alreadyWorn }: PlannedTodayCardProps) {
  const headingId = useId();
  const logWear = useLogWear();
  const [dueForWash, setDueForWash] = useState<string[] | null>(null);
  const worn = alreadyWorn || dueForWash !== null;
  // Only pieces still in the closet can be logged.
  const wearable = plan.itemIds.filter((id) => itemsById.has(id));

  function woreIt() {
    logWear.mutate(
      {
        itemIds: wearable,
        wornOn: today,
        occasion: plan.occasion,
        ...(plan.outfitId ? { outfitId: plan.outfitId } : {}),
      },
      {
        onSuccess: ({ dueForWash: due }) => {
          setDueForWash(washPromptIds(due, [...itemsById.values()]));
        },
      },
    );
  }

  return (
    <article
      aria-labelledby={headingId}
      className="rounded-2xl border border-brand-300 bg-brand-50 p-4"
    >
      <h2 id={headingId} className="flex items-center gap-2 font-semibold text-brand-900">
        <CalendarHeart aria-hidden className="size-5 shrink-0" />
        Planned: {planHeading(plan)}
      </h2>
      {plan.title ? (
        <p className="text-sm text-brand-900/80">{occasionLabel(plan.occasion)}</p>
      ) : null}

      <OutfitPieces
        pieces={plan.itemIds.map((id) => ({
          id,
          fallbackName: 'Deleted item',
          warning: worn ? null : pieceWarning(itemsById.get(id), today, today),
        }))}
        itemsById={itemsById}
        nameOf={itemDisplayName}
      />

      {worn ? (
        <>
          <p role="status" className="mt-4 flex items-center gap-2 font-medium text-brand-800">
            <Check aria-hidden className="size-5" />
            Logged for today
          </p>
          <WashPrompt itemIds={dueForWash ?? []} itemsById={itemsById} />
        </>
      ) : (
        <>
          {logWear.isError ? (
            <p role="alert" className="mt-3 text-sm text-red-700">
              Couldn&apos;t log that. Check your connection and try again.
            </p>
          ) : null}
          <Button
            className="mt-4"
            fullWidth
            loading={logWear.isPending}
            disabled={wearable.length === 0}
            onClick={woreIt}
          >
            <Check aria-hidden className="size-5" />
            Wore it
          </Button>
        </>
      )}
    </article>
  );
}
