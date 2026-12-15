import { useId, useState, type SubmitEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { ChoiceChips } from '@/components/ui/ChoiceChips';
import { isItemStatusId, ITEM_STATUSES, statusChange } from '@/domain/itemAttributes';
import type { Item } from '@/lib/supabase/types';
import type { ItemPatch } from './api';

interface StatusPickerProps {
  item: Item;
  onChange: (patch: ItemPatch) => void;
}

const OPTIONS = ITEM_STATUSES.map((status) => ({ value: status.id, label: status.label }));

/** One tap moves an item between clean / laundry / istriwala / lent / stored. */
export function StatusPicker({ item, onChange }: StatusPickerProps) {
  const ids = useId();
  const [askingLentTo, setAskingLentTo] = useState(false);
  const [lentTo, setLentTo] = useState('');

  function askLentTo() {
    setLentTo(item.lent_to ?? '');
    setAskingLentTo(true);
  }

  return (
    <div>
      <ChoiceChips
        legend="Where is it now?"
        options={OPTIONS}
        value={askingLentTo ? 'lent' : isItemStatusId(item.status) ? item.status : null}
        onChange={(status) => {
          if (status === 'lent') {
            askLentTo();
          } else {
            setAskingLentTo(false);
            onChange(statusChange(status));
          }
        }}
      />

      {askingLentTo ? (
        <form
          onSubmit={(event: SubmitEvent<HTMLFormElement>) => {
            event.preventDefault();
            setAskingLentTo(false);
            onChange(statusChange('lent', lentTo));
          }}
          className="mt-3 rounded-xl border border-stone-200 bg-white p-4"
        >
          <label htmlFor={`${ids}-lent-to`} className="mb-1.5 block font-medium">
            Lent to <span className="font-normal text-stone-500">(optional)</span>
          </label>
          <input
            id={`${ids}-lent-to`}
            value={lentTo}
            maxLength={60}
            autoFocus
            onChange={(event) => {
              setLentTo(event.target.value);
            }}
            placeholder="e.g. Riya"
            className="min-h-12 w-full rounded-xl border border-stone-300 bg-white px-4 text-base outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-100"
          />
          <div className="mt-3 flex gap-3">
            <Button type="submit" className="flex-1">
              Mark as lent
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setAskingLentTo(false);
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : item.status === 'lent' ? (
        <p className="mt-2 flex items-center gap-2 text-sm text-stone-600">
          {item.lent_to ? `Lent to ${item.lent_to}.` : 'Lent out.'}
          <button
            type="button"
            onClick={askLentTo}
            className="min-h-11 px-1 font-medium text-brand-700 underline"
          >
            {item.lent_to ? 'Change' : 'Add who'}
          </button>
        </p>
      ) : null}
    </div>
  );
}
