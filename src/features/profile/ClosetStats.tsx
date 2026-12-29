import { useId, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { itemDisplayName } from '@/domain/itemName';
import { localIsoDate } from '@/engine/dates';
import { useItems } from '@/features/closet/api';
import type { Item } from '@/lib/supabase/types';
import { closetStats, FORGOTTEN_DAYS } from './statsData';

const shortDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });

function ItemList({
  title,
  items,
  note,
}: {
  title: string;
  items: readonly Item[];
  note: (item: Item) => ReactNode;
}) {
  if (items.length === 0) return null;
  return (
    <div className="mt-4">
      <h3 className="text-sm font-medium text-stone-500">{title}</h3>
      <ul className="mt-1 divide-y divide-stone-100">
        {items.map((item) => (
          <li key={item.id}>
            <Link
              to={`/closet/${item.id}`}
              className="flex min-h-11 items-center justify-between gap-3 text-sm hover:text-brand-800"
            >
              <span className="min-w-0 truncate font-medium">{itemDisplayName(item)}</span>
              <span className="shrink-0 text-stone-500">{note(item)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** "Your closet" on Profile: counts, most worn, forgotten and lent clothes. */
export function ClosetStats() {
  const items = useItems();
  const headingId = useId();
  const [today] = useState(() => localIsoDate());
  if (items.isPending) {
    // Holds the space while the closet loads (opening Profile directly), so the sections
    // below don't jump down when the numbers arrive (Lighthouse measured a 0.23 layout shift).
    return (
      <div
        aria-busy="true"
        aria-label="Loading closet stats"
        className="mt-6 h-96 animate-pulse rounded-2xl bg-stone-200"
      />
    );
  }
  if (!items.data || items.data.length === 0) return null;

  // The closet as loaded (archived items never are), straight from the cache.
  const stats = closetStats(items.data, today);

  return (
    <section
      aria-labelledby={headingId}
      className="mt-6 rounded-2xl border border-stone-200 bg-white p-4"
    >
      <h2 id={headingId} className="font-semibold">
        Your closet
      </h2>
      <p className="mt-1 text-sm text-stone-600">
        {stats.total === 1 ? '1 item' : `${String(stats.total)} items`} · {stats.wornRecently} worn
        in the last 30 days
      </p>
      <ul aria-label="Items per type" className="mt-3 grid grid-cols-3 gap-2">
        {stats.bySlot.map((slot) => (
          <li key={slot.slot} className="rounded-xl bg-stone-50 px-2 py-2 text-center">
            <span className="block text-lg font-semibold">{slot.count}</span>
            <span className="block text-xs text-stone-600">{slot.label}</span>
          </li>
        ))}
      </ul>

      <ItemList
        title="Most worn"
        items={stats.mostWorn}
        note={(item) => (item.wear_count === 1 ? '1 wear' : `${String(item.wear_count)} wears`)}
      />
      <ItemList
        title={
          stats.forgottenCount > stats.forgotten.length
            ? `Not worn in ${String(FORGOTTEN_DAYS)} days (${String(stats.forgottenCount)})`
            : `Not worn in ${String(FORGOTTEN_DAYS)} days`
        }
        items={stats.forgotten}
        note={(item) =>
          item.last_worn_on
            ? `since ${shortDate.format(new Date(`${item.last_worn_on}T00:00:00`))}`
            : 'never worn'
        }
      />
      <ItemList
        title="Lent out"
        items={stats.lent}
        note={(item) => (item.lent_to ? `to ${item.lent_to}` : '')}
      />
    </section>
  );
}
