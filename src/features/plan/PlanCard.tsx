import { AlertTriangle, Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { itemDisplayName } from '@/domain/itemName';
import { occasionLabel } from '@/domain/occasions';
import type { IsoDate } from '@/engine/types';
import { collageDate } from '@/features/suggestions/collageData';
import { OutfitPieces } from '@/features/suggestions/OutfitPieces';
import { ShareOutfit } from '@/features/suggestions/ShareOutfit';
import type { Item } from '@/lib/supabase/types';
import { useDeletePlan } from './api';
import { pieceWarning, planDateLabel, planHeading, type Plan } from './planData';

interface PlanCardProps {
  plan: Plan;
  today: IsoDate;
  itemsById: ReadonlyMap<string, Item>;
  highlighted: boolean;
}

/** One upcoming plan: when, what for, the pieces (with warnings), and Delete. */
export function PlanCard({ plan, today, itemsById, highlighted }: PlanCardProps) {
  const headingId = useId();
  const deletePlan = useDeletePlan();
  const [confirming, setConfirming] = useState(false);

  const pieces = plan.itemIds.map((id) => ({
    id,
    fallbackName: 'Deleted item',
    warning: pieceWarning(itemsById.get(id), plan.date, today),
  }));
  const notReady = pieces.filter((piece) => piece.warning !== null).length;
  const heading = planHeading(plan);

  return (
    <article
      aria-labelledby={headingId}
      className={`rounded-2xl border bg-white p-4 ${highlighted ? 'border-brand-300 ring-2 ring-brand-100' : 'border-stone-200'}`}
    >
      <div className="-mr-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-brand-800">{planDateLabel(plan.date, today)}</p>
          <h2 id={headingId} className="text-lg font-semibold">
            {heading}
          </h2>
          {plan.title ? (
            <p className="text-sm text-stone-600">{occasionLabel(plan.occasion)}</p>
          ) : null}
        </div>
        <ShareOutfit
          className="shrink-0 text-right"
          title={heading}
          subtitle={
            plan.title
              ? `${occasionLabel(plan.occasion)} · ${collageDate(plan.date)}`
              : collageDate(plan.date)
          }
          date={plan.date}
          pieces={pieces}
          itemsById={itemsById}
        />
      </div>

      <OutfitPieces pieces={pieces} itemsById={itemsById} nameOf={itemDisplayName} />

      {notReady > 0 ? (
        <p
          role="note"
          className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950"
        >
          <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
          {notReady === 1
            ? '1 piece may not be ready in time.'
            : `${String(notReady)} pieces may not be ready in time.`}
        </p>
      ) : null}

      {confirming ? (
        <div
          role="group"
          aria-label="Confirm delete"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3"
        >
          <p className="text-sm font-medium text-red-900">Delete the plan “{heading}”?</p>
          {deletePlan.isError ? (
            <p role="alert" className="mt-1 text-sm text-red-700">
              Couldn&apos;t delete it. Check your connection and try again.
            </p>
          ) : null}
          <div className="mt-3 flex gap-3">
            <Button
              variant="danger"
              size="sm"
              className="flex-1"
              loading={deletePlan.isPending}
              onClick={() => {
                deletePlan.mutate(plan.id);
              }}
            >
              Delete
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="flex-1"
              disabled={deletePlan.isPending}
              onClick={() => {
                setConfirming(false);
              }}
            >
              Keep it
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex justify-end">
          <Button
            variant="danger-ghost"
            size="sm"
            onClick={() => {
              setConfirming(true);
            }}
          >
            <Trash2 aria-hidden className="size-4" />
            Delete
          </Button>
        </div>
      )}
    </article>
  );
}
