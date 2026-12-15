import { CheckCircle2, ImageOff, Lightbulb } from 'lucide-react';
import { useRef, useState, type SubmitEvent } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router';
import { BackButton } from '@/components/ui/BackButton';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { itemDisplayName } from '@/domain/itemName';
import { useCreateItem } from './api';
import { focusFirstInvalid } from './focusFirstInvalid';
import { colorsFromDetection, draftProblems, emptyDraft } from './itemDraft';
import { ItemForm } from './ItemForm';
import { PhotoPicker, type PickedPhoto } from './PhotoPicker';
import { useItemDraft } from './useItemDraft';

/** Single add: photo (or none) → tag → save. Bulk add is slice 4. */
export function AddItemPage() {
  const navigate = useNavigate();
  const create = useCreateItem();
  const form = useItemDraft(emptyDraft);
  const [stage, setStage] = useState<'photo' | 'tag'>('photo');
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  function handlePicked(picked: PickedPhoto) {
    setPhoto(picked);
    form.update('colors', colorsFromDetection(picked.processed.colors));
    setStage('tag');
  }

  function save(addAnother: boolean) {
    if (draftProblems(form.draft).length > 0) {
      flushSync(() => {
        setShowErrors(true);
      });
      focusFirstInvalid(formRef.current);
      return;
    }
    create.mutate(
      { draft: form.draft, photo: photo?.processed ?? null },
      {
        onSuccess: (item) => {
          if (addAnother) {
            form.reset(emptyDraft());
            setPhoto(null);
            setShowErrors(false);
            setLastSaved(itemDisplayName(item));
            setStage('photo');
            window.scrollTo({ top: 0 });
          } else {
            // replace: Back from the new item goes to the closet, not to an empty add form.
            void navigate(`/closet/${item.id}`, { replace: true });
          }
        },
      },
    );
  }

  if (stage === 'photo') {
    return (
      <>
        <BackButton fallback="/closet" label="Closet" />
        <PageHeader title="Add an item" />
        {lastSaved ? (
          <p
            role="status"
            className="mb-4 flex items-center gap-2 rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-800"
          >
            <CheckCircle2 aria-hidden className="size-5 shrink-0" />
            Saved “{lastSaved}”. Next one?
          </p>
        ) : null}
        <PhotoPicker onPicked={handlePicked} />
        <div className="mt-4 flex gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
          <Lightbulb aria-hidden className="size-5 shrink-0" />
          <p>
            For the best colours: lay it flat or hang it against a plain wall or bedsheet that
            contrasts with it (dark clothes on a light sheet, light on dark), in daylight, filling
            most of the photo.
          </p>
        </div>
        <Button
          variant="ghost"
          fullWidth
          className="mt-4"
          onClick={() => {
            setPhoto(null);
            setStage('tag');
          }}
        >
          <ImageOff aria-hidden className="size-5" />
          Continue without a photo
        </Button>
      </>
    );
  }

  return (
    <>
      <BackButton fallback="/closet" label="Closet" />
      <PageHeader title="Add an item" />
      <form
        ref={formRef}
        noValidate
        onSubmit={(event: SubmitEvent<HTMLFormElement>) => {
          event.preventDefault();
          save(false);
        }}
        className="flex flex-col gap-6"
      >
        <div className="flex items-center gap-4">
          {photo ? (
            <img
              src={photo.previewUrl}
              alt="The photo you picked"
              className="aspect-[3/4] w-28 rounded-xl bg-white object-cover"
            />
          ) : (
            <div className="flex aspect-[3/4] w-28 items-center justify-center rounded-xl bg-stone-200 text-center text-xs text-stone-500">
              No photo
            </div>
          )}
          <Button
            variant="secondary"
            onClick={() => {
              setStage('photo');
            }}
          >
            {photo ? 'Change photo' : 'Add a photo'}
          </Button>
        </div>

        <ItemForm state={form} showErrors={showErrors} colorsDetected={photo !== null} />

        {create.isError ? (
          <p role="alert" className="text-sm text-red-700">
            Couldn&apos;t save. Check your connection and try again.
          </p>
        ) : null}
        <div className="flex flex-col gap-3">
          <Button type="submit" fullWidth loading={create.isPending}>
            Save
          </Button>
          <Button
            variant="secondary"
            fullWidth
            disabled={create.isPending}
            onClick={() => {
              save(true);
            }}
          >
            Save and add another
          </Button>
        </div>
      </form>
    </>
  );
}
