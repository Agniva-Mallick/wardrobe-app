import { Shirt, WashingMachine } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { statusChange } from '@/domain/itemAttributes';
import { itemDisplayName } from '@/domain/itemName';
import { usePatchItems } from '@/features/closet/api';
import { ItemPhoto } from '@/features/closet/ItemPhoto';
import type { Item } from '@/lib/supabase/types';
import { backFromWash } from './todayData';

type Batch = 'wash' | 'istri';

const plural = (count: number, one: string, many: string) =>
  `${String(count)} ${count === 1 ? one : many}`;

/**
 * Laundry → istriwala → closet (PLAN change 13). "Back from wash" sends what needs ironing
 * (shirts, kurtas, sarees, …) to the istriwala and the rest straight to clean; "Back from istri"
 * returns ironed clothes. Everything returned is ticked; untick what's still out.
 */
export function LaundryCard({ items }: { items: readonly Item[] }) {
  const listId = useId();
  const patch = usePatchItems();
  const [open, setOpen] = useState<Batch | null>(null);
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const inWash = items.filter((item) => item.status === 'in_laundry');
  const atIstri = items.filter((item) => item.status === 'at_ironing');
  if (inWash.length === 0 && atIstri.length === 0 && message === null) return null;

  const batch = open === 'wash' ? inWash : open === 'istri' ? atIstri : [];
  const ticked = batch.filter((item) => !unticked.has(item.id));

  function start(next: Batch) {
    setOpen(next);
    setUnticked(new Set());
    setMessage(null);
    setFailed(false);
  }

  async function confirm() {
    setFailed(false);
    try {
      if (open === 'wash') {
        const { toIroning, toClean } = backFromWash(ticked);
        await Promise.all([
          patch.mutateAsync({ ids: toIroning, patch: statusChange('at_ironing') }),
          patch.mutateAsync({ ids: toClean, patch: statusChange('clean') }),
        ]);
        setMessage(
          [
            toClean.length > 0
              ? `${plural(toClean.length, 'item', 'items')} back in your closet.`
              : '',
            toIroning.length > 0
              ? `${plural(toIroning.length, 'item', 'items')} off to the istriwala.`
              : '',
          ]
            .filter(Boolean)
            .join(' '),
        );
      } else {
        await patch.mutateAsync({
          ids: ticked.map((item) => item.id),
          patch: statusChange('clean'),
        });
        setMessage(`${plural(ticked.length, 'item', 'items')} back in your closet, ironed.`);
      }
      setOpen(null);
    } catch {
      setFailed(true);
    }
  }

  return (
    <section
      aria-labelledby={`${listId}-title`}
      className="rounded-2xl border border-stone-200 bg-white p-4"
    >
      <h2 id={`${listId}-title`} className="flex items-center gap-2 font-semibold">
        <WashingMachine aria-hidden className="size-5 text-sky-700" />
        Laundry
      </h2>
      <p className="mt-1 text-sm text-stone-600">
        {[
          inWash.length > 0 ? `${String(inWash.length)} in the wash` : '',
          atIstri.length > 0 ? `${String(atIstri.length)} at the istriwala` : '',
        ]
          .filter(Boolean)
          .join(' · ') || 'Nothing out right now.'}
      </p>
      {message ? (
        <p role="status" className="mt-2 text-sm font-medium text-brand-800">
          {message}
        </p>
      ) : null}

      {open ? (
        <div className="mt-3">
          <p className="text-sm text-stone-600">
            {open === 'wash'
              ? 'Untick anything still in the wash. Shirts, kurtas, sarees and others that need ironing go to the istriwala; the rest go back in your closet.'
              : 'Untick anything the istriwala still has.'}
          </p>
          <ul aria-label="Items" className="mt-2 divide-y divide-stone-100">
            {batch.map((item) => (
              <li key={item.id}>
                <label className="flex min-h-14 cursor-pointer items-center gap-3 py-1.5">
                  <input
                    type="checkbox"
                    checked={!unticked.has(item.id)}
                    onChange={() => {
                      setUnticked((current) => {
                        const next = new Set(current);
                        if (next.has(item.id)) next.delete(item.id);
                        else next.add(item.id);
                        return next;
                      });
                    }}
                    className="size-5 accent-brand-700"
                  />
                  <ItemPhoto
                    path={item.thumb_path}
                    colorHex={item.color_hex}
                    alt=""
                    className="size-10 shrink-0 rounded-md"
                  />
                  <span className="min-w-0 text-sm font-medium">{itemDisplayName(item)}</span>
                </label>
              </li>
            ))}
          </ul>
          {failed ? (
            <p role="alert" className="mt-2 text-sm text-red-700">
              Couldn&apos;t update them. Check your connection and try again.
            </p>
          ) : null}
          <div className="mt-3 flex gap-2">
            <Button
              className="flex-1"
              disabled={ticked.length === 0}
              loading={patch.isPending}
              onClick={() => {
                void confirm();
              }}
            >
              {`Done (${String(ticked.length)})`}
            </Button>
            <Button
              variant="ghost"
              disabled={patch.isPending}
              onClick={() => {
                setOpen(null);
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {inWash.length > 0 ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                start('wash');
              }}
            >
              <WashingMachine aria-hidden className="size-4" />
              Back from wash
            </Button>
          ) : null}
          {atIstri.length > 0 ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                start('istri');
              }}
            >
              <Shirt aria-hidden className="size-4" />
              Back from istri
            </Button>
          ) : null}
        </div>
      )}
    </section>
  );
}
