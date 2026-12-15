import { SearchX } from 'lucide-react';
import type { ReactNode } from 'react';
import { useParams } from 'react-router';
import { BackButton } from '@/components/ui/BackButton';
import { Spinner } from '@/components/ui/Spinner';
import type { Item } from '@/lib/supabase/types';
import { useItem } from './api';

/** Loads the item named by the :itemId route param; renders `children` once it exists. */
export function WithItem({ children }: { children: (item: Item) => ReactNode }) {
  const { itemId = '' } = useParams();
  const item = useItem(itemId);

  if (item.isPending) {
    return (
      <div role="status" className="mt-24 flex justify-center">
        <Spinner className="size-8 text-brand-700" />
        <span className="sr-only">Loading…</span>
      </div>
    );
  }
  if (item.isError || item.data === null) {
    return (
      <>
        <BackButton fallback="/closet" label="Closet" />
        <div className="mt-8 flex flex-col items-center gap-3 text-center">
          <SearchX aria-hidden className="size-10 text-stone-400" strokeWidth={1.5} />
          <p className="text-stone-700">
            {item.isError
              ? 'Couldn’t load this item. Check your connection.'
              : 'This item isn’t in your closet any more.'}
          </p>
        </div>
      </>
    );
  }
  return children(item.data);
}
