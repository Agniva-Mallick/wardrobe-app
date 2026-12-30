import { Heart, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { BackButton } from '@/components/ui/BackButton';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { itemDisplayName } from '@/domain/itemName';
import { useGoBack } from '@/hooks/useGoBack';
import type { Item } from '@/lib/supabase/types';
import { useArchiveItem, usePatchItem } from './api';
import { ItemFacts } from './ItemFacts';
import { ItemPhoto } from './ItemPhoto';
import { StatusPicker } from './StatusPicker';
import { WearItWith } from './WearItWith';
import { WithItem } from './WithItem';

export function ItemDetailPage() {
  // Keyed by id: following a piece from "Wear it with" to another item page reuses this
  // route's component, and an open delete confirmation or a shuffle mustn't carry over.
  return <WithItem>{(item) => <ItemDetails key={item.id} item={item} />}</WithItem>;
}

function ItemDetails({ item }: { item: Item }) {
  const patch = usePatchItem();
  const archive = useArchiveItem();
  const goBack = useGoBack('/closet');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const name = itemDisplayName(item);

  return (
    <>
      <BackButton fallback="/closet" label="Closet" />
      <ItemPhoto
        path={item.photo_path}
        colorHex={item.color_hex}
        alt={name}
        fit="contain"
        className="aspect-square w-full rounded-2xl"
      />

      <div className="mt-4 flex items-start justify-between gap-3">
        <h1 className="min-w-0 text-2xl font-bold tracking-tight">{name}</h1>
        <button
          type="button"
          aria-pressed={item.favorite}
          onClick={() => {
            patch.mutate({ id: item.id, patch: { favorite: !item.favorite } });
          }}
          className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3 text-sm font-medium aria-pressed:border-rose-300 aria-pressed:bg-rose-50 aria-pressed:text-rose-700"
        >
          <Heart
            aria-hidden
            className={`size-5 ${item.favorite ? 'fill-rose-500 text-rose-500' : 'text-stone-500'}`}
          />
          Favourite
        </button>
      </div>

      <div className="mt-5">
        <StatusPicker
          item={item}
          onChange={(change) => {
            patch.mutate({ id: item.id, patch: change });
          }}
        />
        {patch.isError ? (
          <p role="alert" className="mt-2 text-sm text-red-700">
            Couldn&apos;t save that change. Check your connection and try again.
          </p>
        ) : null}
      </div>

      <div className="mt-6">
        <ItemFacts item={item} />
      </div>

      <WearItWith item={item} />

      <div className="mt-6 flex flex-col gap-3">
        <ButtonLink to={`/closet/${item.id}/edit`} variant="secondary" fullWidth>
          <Pencil aria-hidden className="size-5" />
          Edit
        </ButtonLink>

        {confirmingDelete ? (
          <div
            role="group"
            aria-label="Confirm delete"
            className="rounded-2xl border border-red-200 bg-red-50 p-4"
          >
            <p className="font-medium text-red-900">Delete “{name}”?</p>
            <p className="mt-1 text-sm text-red-900/80">
              Its photo is deleted right away. Days you wore it stay in your history.
            </p>
            {archive.isError ? (
              <p role="alert" className="mt-2 text-sm text-red-700">
                Couldn&apos;t delete it. Check your connection and try again.
              </p>
            ) : null}
            <div className="mt-3 flex gap-3">
              <Button
                variant="danger"
                className="flex-1"
                loading={archive.isPending}
                onClick={() => {
                  archive.mutate(item, { onSuccess: goBack });
                }}
              >
                Delete
              </Button>
              <Button
                variant="secondary"
                className="flex-1"
                disabled={archive.isPending}
                onClick={() => {
                  setConfirmingDelete(false);
                }}
              >
                Keep it
              </Button>
            </div>
          </div>
        ) : (
          <Button
            variant="danger-ghost"
            fullWidth
            onClick={() => {
              setConfirmingDelete(true);
            }}
          >
            <Trash2 aria-hidden className="size-5" />
            Delete
          </Button>
        )}
      </div>
    </>
  );
}
