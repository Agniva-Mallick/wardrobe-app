import { useRef, useState, type SubmitEvent } from 'react';
import { flushSync } from 'react-dom';
import { BackButton } from '@/components/ui/BackButton';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { useGoBack } from '@/hooks/useGoBack';
import type { Item } from '@/lib/supabase/types';
import { useSaveItem } from './api';
import { focusFirstInvalid } from './focusFirstInvalid';
import { colorsFromDetection, DEFAULTED_FIELDS, draftFromItem, draftProblems } from './itemDraft';
import { ItemForm } from './ItemForm';
import { ItemPhoto } from './ItemPhoto';
import { PhotoPicker, type PickedPhoto } from './PhotoPicker';
import { useItemDraft } from './useItemDraft';
import { WithItem } from './WithItem';

export function EditItemPage() {
  // key: a different item gets a fresh form instead of the previous item's draft.
  return <WithItem>{(item) => <EditItemForm key={item.id} item={item} />}</WithItem>;
}

function EditItemForm({ item }: { item: Item }) {
  const save = useSaveItem();
  const goBack = useGoBack(`/closet/${item.id}`);
  // Saved values count as "touched": changing the type must not overwrite them with defaults.
  const form = useItemDraft(() => draftFromItem(item), DEFAULTED_FIELDS);
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [pickingPhoto, setPickingPhoto] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const detected = photo ? colorsFromDetection(photo.processed.colors) : [];
  const detectedDiffers =
    detected.length > 0 &&
    detected.map((color) => color.id).join() !== form.draft.colors.map((color) => color.id).join();

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draftProblems(form.draft).length > 0) {
      flushSync(() => {
        setShowErrors(true);
      });
      focusFirstInvalid(formRef.current);
      return;
    }
    save.mutate(
      { item, draft: form.draft, newPhoto: photo?.processed ?? null },
      { onSuccess: goBack },
    );
  }

  return (
    <>
      <BackButton fallback={`/closet/${item.id}`} label="Back" />
      <PageHeader title="Edit item" />
      <form ref={formRef} noValidate onSubmit={handleSubmit} className="flex flex-col gap-6">
        <div className="flex items-center gap-4">
          {photo ? (
            <img
              src={photo.previewUrl}
              alt="The new photo"
              className="aspect-[3/4] w-28 rounded-xl bg-white object-cover"
            />
          ) : (
            <ItemPhoto
              path={item.thumb_path}
              colorHex={item.color_hex}
              alt="Current photo"
              className="aspect-[3/4] w-28 shrink-0 rounded-xl"
            />
          )}
          <div className="flex flex-col gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setPickingPhoto((open) => !open);
              }}
            >
              {item.photo_path || photo ? 'Replace photo' : 'Add a photo'}
            </Button>
            {detectedDiffers ? (
              <Button
                variant="ghost"
                className="min-h-11 px-3 text-sm"
                onClick={() => {
                  form.update('colors', detected);
                }}
              >
                Use colours from the new photo
              </Button>
            ) : null}
          </div>
        </div>
        {pickingPhoto ? (
          <PhotoPicker
            compact
            onPicked={(picked) => {
              setPhoto(picked);
              setPickingPhoto(false);
            }}
          />
        ) : null}

        <ItemForm state={form} showErrors={showErrors} colorsDetected={false} />

        {save.isError ? (
          <p role="alert" className="text-sm text-red-700">
            Couldn&apos;t save. Check your connection and try again.
          </p>
        ) : null}
        <Button type="submit" fullWidth loading={save.isPending}>
          Save changes
        </Button>
      </form>
    </>
  );
}
