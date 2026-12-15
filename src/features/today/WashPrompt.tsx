import { WashingMachine } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { statusChange } from '@/domain/itemAttributes';
import { itemDisplayName } from '@/domain/itemName';
import { usePatchItems } from '@/features/closet/api';
import type { Item } from '@/lib/supabase/types';

interface WashPromptProps {
  /** Items that reached their "wears before wash" (washable slots only, see washPromptIds). */
  itemIds: readonly string[];
  itemsById: ReadonlyMap<string, Item>;
}

function listJoin(names: readonly string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1) ?? ''}`;
}

/** After a wear: "Due for a wash: … [Send to laundry] [Not yet]". */
export function WashPrompt({ itemIds, itemsById }: WashPromptProps) {
  const patch = usePatchItems();
  const [answer, setAnswer] = useState<'sent' | 'later' | null>(null);
  const names = itemIds.flatMap((id) => {
    const item = itemsById.get(id);
    return item ? [itemDisplayName(item)] : [];
  });
  if (names.length === 0 || answer === 'later') return null;

  if (answer === 'sent' && patch.isSuccess) {
    return (
      <p role="status" className="mt-3 text-sm text-stone-600">
        Sent to the laundry. They&apos;ll be back in your suggestions once washed.
      </p>
    );
  }

  return (
    <div
      role="group"
      aria-label="Wash reminder"
      className="mt-3 rounded-xl border border-sky-200 bg-sky-50 p-3"
    >
      <p className="flex items-start gap-2 text-sm text-sky-950">
        <WashingMachine aria-hidden className="mt-0.5 size-5 shrink-0" />
        <span>
          Due for a wash: <span className="font-medium">{listJoin(names)}</span>.
        </span>
      </p>
      {patch.isError ? (
        <p role="alert" className="mt-2 text-sm text-red-700">
          Couldn&apos;t update them. Check your connection and try again.
        </p>
      ) : null}
      <div className="mt-3 flex gap-2">
        <Button
          size="sm"
          className="flex-1"
          loading={patch.isPending}
          onClick={() => {
            setAnswer('sent');
            patch.mutate({ ids: itemIds, patch: statusChange('in_laundry') });
          }}
        >
          Send to laundry
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={patch.isPending}
          onClick={() => {
            setAnswer('later');
          }}
        >
          Not yet
        </Button>
      </div>
    </div>
  );
}
