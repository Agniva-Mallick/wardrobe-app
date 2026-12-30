import { History, NotebookPen } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { BackButton } from '@/components/ui/BackButton';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { SLOTS } from '@/domain/categories';
import { itemDisplayName } from '@/domain/itemName';
import { occasionLabel } from '@/domain/occasions';
import { localIsoDate } from '@/engine/dates';
import { useItems } from '@/features/closet/api';
import { ItemPhoto } from '@/features/closet/ItemPhoto';
import type { Item } from '@/lib/supabase/types';
import { useUnlogWear, useWearLogs, WEAR_LOG_DAYS, type WearLog } from './api';
import { dayLabel, groupByDay } from './historyData';

/**
 * Wear history (/today/history): what was logged in the last 60 days, by day, with "Remove"
 * for a "Wore it" tapped by mistake. Removing puts the wear and wash counts back
 * (`unlog_wear()`), so the repeat rule and wash reminders stay right.
 */
export function WearHistoryPage() {
  const [today] = useState(() => localIsoDate());
  const logs = useWearLogs(today);
  const items = useItems();
  const itemsById = new Map((items.data ?? []).map((item) => [item.id, item]));

  return (
    <>
      <BackButton fallback="/today" label="Today" />
      <PageHeader
        title="Wear history"
        subtitle={`What you logged in the last ${String(WEAR_LOG_DAYS)} days.`}
      />

      {logs.isPending ? (
        <div aria-busy="true" aria-label="Loading wear history" className="flex flex-col gap-3">
          <div className="h-28 animate-pulse rounded-2xl bg-stone-200/70" />
          <div className="h-28 animate-pulse rounded-2xl bg-stone-200/70" />
        </div>
      ) : logs.isError ? (
        <p role="alert" className="text-sm text-red-700">
          Couldn&apos;t load your wear history. Check your connection and try again.
        </p>
      ) : logs.data.length === 0 ? (
        <>
          <EmptyState icon={History} title="Nothing logged yet">
            Tap “Wore it” on an outfit, or log what you wore, and it shows up here.
          </EmptyState>
          <ButtonLink to="/today/log" variant="secondary" fullWidth className="mt-4">
            <NotebookPen aria-hidden className="size-5" />
            Log what I wore
          </ButtonLink>
        </>
      ) : (
        <div className="flex flex-col gap-6">
          {groupByDay(logs.data).map((group) => (
            <section key={group.date} aria-label={dayLabel(group.date, today)}>
              <h2 className="mb-2 text-sm font-semibold text-stone-500">
                {dayLabel(group.date, today)}
              </h2>
              <div className="flex flex-col gap-3">
                {group.logs.map((log) => (
                  <WearLogCard key={log.id} log={log} itemsById={itemsById} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

/** Top, bottom, …, footwear, accessories (the closet's order); deleted pieces last. */
const slotIndex = new Map<string, number>(SLOTS.map((slot, index) => [slot.id, index]));

function WearLogCard({ log, itemsById }: { log: WearLog; itemsById: Map<string, Item> }) {
  const unlog = useUnlogWear();
  const [confirming, setConfirming] = useState(false);
  const rank = (id: string) => slotIndex.get(itemsById.get(id)?.category ?? '') ?? SLOTS.length;
  const pieces = [...log.itemIds].sort((a, b) => rank(a) - rank(b));

  return (
    <article className="rounded-2xl border border-stone-200 bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="font-medium">{log.occasion ? occasionLabel(log.occasion) : 'Worn'}</p>
        {confirming ? null : (
          <Button
            variant="danger-ghost"
            size="sm"
            onClick={() => {
              setConfirming(true);
            }}
          >
            Remove
          </Button>
        )}
      </div>

      <ul className="mt-3 flex flex-col gap-2">
        {pieces.map((id) => {
          const item = itemsById.get(id);
          return (
            <li key={id}>
              {item ? (
                <Link
                  to={`/closet/${item.id}`}
                  className="flex items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-brand-700"
                >
                  <ItemPhoto
                    path={item.thumb_path}
                    colorHex={item.color_hex}
                    alt=""
                    className="size-11 shrink-0 rounded-lg"
                  />
                  <span className="text-sm">{itemDisplayName(item)}</span>
                </Link>
              ) : (
                <span className="flex items-center gap-3 text-sm text-stone-500">
                  <span aria-hidden className="size-11 shrink-0 rounded-lg bg-stone-100" />
                  Deleted from your closet
                </span>
              )}
            </li>
          );
        })}
      </ul>

      {confirming ? (
        <div className="mt-4 rounded-xl bg-stone-50 p-3">
          <p className="text-sm text-stone-700">
            Remove this from your history? Each piece&apos;s wear count goes down by one.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setConfirming(false);
              }}
            >
              Keep
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={unlog.isPending}
              onClick={() => {
                unlog.mutate(log);
              }}
            >
              Remove
            </Button>
          </div>
        </div>
      ) : null}

      {unlog.isError ? (
        <p role="alert" className="mt-3 text-sm text-red-700">
          Couldn&apos;t remove it: {unlog.error.message}
        </p>
      ) : null}
    </article>
  );
}
