import { CalendarPlus, X } from 'lucide-react';
import { useId } from 'react';
import { useNavigate } from 'react-router';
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
import { useSavePlan } from './api';

interface PlanOutfitCardProps {
  screen: SuggestionScreen;
  suggestion: Suggestion;
  index: number;
  itemsById: ReadonlyMap<string, Item>;
  title: string;
}

/** One suggestion for a planned day: its pieces, why it works, and Save / Skip. */
export function PlanOutfitCard({
  screen,
  suggestion,
  index,
  itemsById,
  title,
}: PlanOutfitCardProps) {
  const headingId = useId();
  const navigate = useNavigate();
  const savePlan = useSavePlan();
  const [action, choose] = useSuggestionAction(screen, suggestion.key);

  function save() {
    savePlan.mutate(
      {
        date: screen.date,
        occasion: screen.occasion,
        itemIds: outfitItemIds(suggestion),
        title: title.trim() || null,
      },
      {
        onSuccess: (planId) => {
          // Saving is the strongest "I like this" a plan screen gets.
          choose('liked');
          void navigate('/plan', { state: { savedPlanId: planId } });
        },
      },
    );
  }

  const heading = `Outfit ${String(index + 1)}`;
  const pieces = suggestion.pieces.map(({ item }) => ({ id: item.id, fallbackName: item.name }));

  if (action === 'skipped') {
    return (
      <SkippedOutfit
        headingId={headingId}
        title={heading}
        onUndo={() => {
          choose('shown');
        }}
      />
    );
  }

  return (
    <article
      aria-labelledby={headingId}
      className="rounded-2xl border border-stone-200 bg-white p-4"
    >
      <div className="-mt-2 -mr-2 flex items-start justify-between gap-2">
        <h2 id={headingId} className="py-3 text-sm font-semibold text-stone-500">
          {heading}
        </h2>
        {/* Sharing a candidate before saving: "which one should I wear?" */}
        <ShareOutfit
          className="text-right"
          title={title.trim() || `Outfit for ${occasionLabel(screen.occasion)}`}
          subtitle={collageDate(screen.date)}
          date={screen.date}
          pieces={pieces}
          itemsById={itemsById}
        />
      </div>

      <OutfitPieces pieces={pieces} itemsById={itemsById} nameOf={itemDisplayName} />
      <OutfitReasons reasons={suggestion.reasons} />

      {savePlan.isError ? (
        <p role="alert" className="mt-3 text-sm text-red-700">
          Couldn&apos;t save the plan. Check your connection and try again.
        </p>
      ) : null}
      <div className="mt-4 flex gap-2">
        <Button className="flex-1" loading={savePlan.isPending} onClick={save}>
          <CalendarPlus aria-hidden className="size-5" />
          Save this outfit
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={savePlan.isPending}
          onClick={() => {
            choose('skipped');
          }}
        >
          <X aria-hidden className="size-4" />
          Skip
        </Button>
      </div>
    </article>
  );
}
