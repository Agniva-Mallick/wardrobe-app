import { Check } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { BackButton } from '@/components/ui/BackButton';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { ChoiceChips } from '@/components/ui/ChoiceChips';
import { SLOTS } from '@/domain/categories';
import { itemDisplayName } from '@/domain/itemName';
import { addDays, localIsoDate } from '@/engine/dates';
import { useItems } from '@/features/closet/api';
import { ItemPhoto } from '@/features/closet/ItemPhoto';
import { useProfile } from '@/features/profile/api';
import { OccasionSelect } from '@/features/suggestions/OccasionSelect';
import { defaultOccasion } from '@/features/suggestions/suggestionData';
import type { Item } from '@/lib/supabase/types';
import { useLogWear } from './api';
import { washPromptIds } from './todayData';
import { WashPrompt } from './WashPrompt';

type Day = 'today' | 'yesterday';
const DAY_OPTIONS = [
  { value: 'today' as const, label: 'Today' },
  { value: 'yesterday' as const, label: 'Yesterday' },
];

/**
 * "Log what I wore" (PLAN change 7): for days the user didn't wear a suggestion, so wear history,
 * the repeat rule and wash counts stay right. Clean items only, grouped by slot.
 */
export function LogWearPage() {
  const items = useItems();
  const profile = useProfile();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [today] = useState(() => localIsoDate());
  const [occasion, setOccasion] = useState(() =>
    defaultOccasion(params.get('occasion') ?? profile.data?.default_occasion),
  );
  const [day, setDay] = useState<Day>('today');
  const [selected, setSelected] = useState<readonly string[]>([]);
  const logWear = useLogWear();
  const [done, setDone] = useState<{ count: number; due: string[] } | null>(null);

  const all = items.data ?? [];
  const itemsById = new Map(all.map((item) => [item.id, item]));

  if (done) {
    return (
      <>
        <h1 className="text-2xl font-bold tracking-tight">Logged</h1>
        <p role="status" className="mt-2 flex items-center gap-2 text-stone-700">
          <Check aria-hidden className="size-5 text-brand-700" />
          {done.count === 1 ? '1 item' : `${String(done.count)} items`} logged for{' '}
          {day === 'today' ? 'today' : 'yesterday'}.
        </p>
        <WashPrompt itemIds={done.due} itemsById={itemsById} />
        <ButtonLink to="/today" fullWidth className="mt-6">
          Back to Today
        </ButtonLink>
      </>
    );
  }

  const clean = all.filter((item) => item.status === 'clean');
  const groups = SLOTS.map((slot) => ({
    slot,
    items: clean.filter((item) => item.category === slot.id),
  })).filter((group) => group.items.length > 0);

  function toggle(id: string) {
    setSelected((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );
  }

  function save() {
    logWear.mutate(
      {
        itemIds: selected,
        wornOn: day === 'today' ? today : addDays(today, -1),
        occasion,
      },
      {
        onSuccess: ({ dueForWash }) => {
          const due = washPromptIds(dueForWash, all);
          if (due.length === 0) {
            void navigate('/today');
          } else {
            setDone({ count: selected.length, due });
          }
        },
      },
    );
  }

  return (
    <>
      <BackButton fallback="/today" label="Today" />
      <h1 className="text-2xl font-bold tracking-tight">Log what I wore</h1>
      <p className="mt-1 text-sm text-stone-600">
        Keeps repeats and wash reminders right on days you didn&apos;t wear a suggestion.
      </p>

      <div className="mt-4 space-y-4">
        <ChoiceChips legend="When" options={DAY_OPTIONS} value={day} onChange={setDay} />
        <OccasionSelect label="Where to" value={occasion} onChange={setOccasion} />
      </div>

      {items.isPending ? (
        <p className="mt-6 text-sm text-stone-500">Loading your closet…</p>
      ) : groups.length === 0 ? (
        <p className="mt-6 text-sm text-stone-600">No clean clothes in your closet right now.</p>
      ) : (
        groups.map(({ slot, items: slotItems }) => (
          <section key={slot.id} aria-label={slot.plural} className="mt-6">
            <h2 className="mb-2 font-semibold">{slot.plural}</h2>
            <ul className="grid grid-cols-3 gap-3">
              {slotItems.map((item) => (
                <li key={item.id}>
                  <PickTile
                    item={item}
                    picked={selected.includes(item.id)}
                    onToggle={() => {
                      toggle(item.id);
                    }}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] -mx-4 mt-6 bg-stone-50/95 px-4 py-3 backdrop-blur">
        {logWear.isError ? (
          <p role="alert" className="mb-2 text-sm text-red-700">
            Couldn&apos;t log that. Check your connection and try again.
          </p>
        ) : null}
        <Button
          fullWidth
          disabled={selected.length === 0}
          loading={logWear.isPending}
          onClick={save}
        >
          {selected.length === 0
            ? 'Pick what you wore'
            : `Log ${selected.length === 1 ? '1 item' : `${String(selected.length)} items`}`}
        </Button>
      </div>
    </>
  );
}

function PickTile({
  item,
  picked,
  onToggle,
}: {
  item: Item;
  picked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={picked}
      onClick={onToggle}
      className="group block w-full rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
    >
      <div className="relative">
        <ItemPhoto
          path={item.thumb_path}
          colorHex={item.color_hex}
          alt=""
          className={`aspect-[3/4] rounded-xl ${picked ? 'ring-3 ring-brand-700' : ''}`}
        />
        {picked ? (
          <span
            aria-hidden
            className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-brand-700 text-white"
          >
            <Check className="size-4" />
          </span>
        ) : null}
      </div>
      <span className="mt-1.5 line-clamp-2 text-sm leading-snug font-medium">
        {itemDisplayName(item)}
        {item.is_demo ? <span className="sr-only">, demo item</span> : null}
      </span>
    </button>
  );
}
