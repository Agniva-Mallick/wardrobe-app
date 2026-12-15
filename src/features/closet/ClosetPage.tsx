import { Images, Plus, SearchX, Shirt } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { useItems } from './api';
import { ClosetFilterBar } from './ClosetFilterBar';
import { DemoClosetPanel } from './DemoClosetPanel';
import {
  filterItems,
  filtersFromParams,
  filtersToParams,
  hasActiveFilters,
  NO_FILTERS,
  type ClosetFilters,
} from './filterItems';
import { ItemTile } from './ItemTile';

export function ClosetPage() {
  const items = useItems();
  const [params, setParams] = useSearchParams();
  // The search box reads LOCAL state, not the URL: a URL change is a router navigation that lands
  // a moment later, and an input controlled by it drops letters typed quickly. The URL still gets
  // every change, so Back from an item restores the search (this page remounts and reads it).
  const [q, setQ] = useState(() => filtersFromParams(params).q);
  const filters = { ...filtersFromParams(params), q };
  const setFilters = (next: ClosetFilters) => {
    setQ(next.q);
    // replace: typing a search shouldn't add a Back-button step per letter.
    setParams(filtersToParams(next), { replace: true });
  };

  const addButton = (
    <ButtonLink to="/closet/new" className="min-h-11 px-4">
      <Plus aria-hidden className="size-5" />
      Add
    </ButtonLink>
  );

  if (items.isPending) {
    return (
      <>
        <PageHeader title="Closet" action={addButton} />
        <ul aria-busy="true" aria-label="Loading your closet" className="grid grid-cols-3 gap-3">
          {Array.from({ length: 9 }, (_, i) => (
            <li key={i} className="aspect-[3/4] animate-pulse rounded-xl bg-stone-200" />
          ))}
        </ul>
      </>
    );
  }

  if (items.isError) {
    return (
      <>
        <PageHeader title="Closet" />
        <div role="alert" className="mt-8 flex flex-col items-center gap-4 text-center">
          <p className="text-stone-700">Couldn&apos;t load your closet. Check your connection.</p>
          <Button
            variant="secondary"
            loading={items.isFetching}
            onClick={() => {
              void items.refetch();
            }}
          >
            Try again
          </Button>
        </div>
      </>
    );
  }

  if (items.data.length === 0) {
    return (
      <>
        <PageHeader title="Closet" action={addButton} />
        <EmptyState icon={Shirt} title="Your closet is empty">
          Snap a photo, tap what it is, done. Got a pile? Pick many photos at once and tag them one
          after another. A plain wall or bedsheet behind the clothes helps the colour detection.
        </EmptyState>
        <ButtonLink to="/closet/new" fullWidth className="mt-6">
          <Plus aria-hidden className="size-5" />
          Add your first item
        </ButtonLink>
        <ButtonLink to="/closet/bulk" variant="secondary" fullWidth className="mt-3">
          <Images aria-hidden className="size-5" />
          Add many at once
        </ButtonLink>
        <DemoClosetPanel className="mt-8" />
      </>
    );
  }

  const shown = filterItems(items.data, filters);
  const total = items.data.length;

  return (
    <>
      <PageHeader
        title="Closet"
        subtitle={`${String(total)} ${total === 1 ? 'item' : 'items'}`}
        action={addButton}
      />
      <ClosetFilterBar filters={filters} onChange={setFilters} />

      {hasActiveFilters(filters) ? (
        <p aria-live="polite" className="mt-4 text-sm text-stone-600">
          Showing {shown.length} of {total}
        </p>
      ) : null}

      {shown.length === 0 ? (
        <div className="mt-8 flex flex-col items-center gap-3 text-center">
          <SearchX aria-hidden className="size-10 text-stone-400" strokeWidth={1.5} />
          <p className="text-stone-700">Nothing matches these filters.</p>
          <Button
            variant="secondary"
            onClick={() => {
              setFilters(NO_FILTERS);
            }}
          >
            Clear filters
          </Button>
        </div>
      ) : (
        <ul aria-label="Your clothes" className="mt-4 grid grid-cols-3 gap-x-3 gap-y-4">
          {shown.map((item) => (
            <li key={item.id}>
              <ItemTile item={item} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
