import { ImageOff } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode, type SubmitEvent } from 'react';
import { flushSync } from 'react-dom';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { subcategoryLabel } from '@/domain/categories';
import type { BulkEntry, Carried } from './bulkAdd';
import { focusFirstInvalid } from './focusFirstInvalid';
import {
  carryForward,
  colorsFromDetection,
  draftProblems,
  emptyDraft,
  type DefaultedField,
  type ItemDraft,
} from './itemDraft';
import { ItemForm } from './ItemForm';
import { useItemDraft } from './useItemDraft';

interface BulkCardProps {
  entry: BulkEntry;
  position: number;
  total: number;
  carried: Carried | null;
  onSave: (draft: ItemDraft, touched: DefaultedField[]) => void;
  onSkip: () => void;
  onWithoutPhoto: () => void;
}

/** One photo of the batch: wait for it, tag it, or deal with a photo that couldn't be read. */
export function BulkCard(props: BulkCardProps) {
  const { entry, position, total, onSkip, onWithoutPhoto } = props;
  if (entry.status === 'ready') return <BulkCardForm {...props} />;

  return (
    <CardFrame position={position} total={total} fileName={entry.fileName} preview={null}>
      {entry.status === 'failed' ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4">
          <p className="font-medium text-red-900">{entry.error}</p>
          <p className="mt-1 text-sm text-red-900/80">
            You can still add the item with its colours picked by hand.
          </p>
          <Button variant="secondary" className="mt-3" onClick={onWithoutPhoto}>
            <ImageOff aria-hidden className="size-5" />
            Tag without the photo
          </Button>
        </div>
      ) : (
        <div
          role="status"
          className="flex min-h-40 items-center justify-center gap-3 rounded-2xl bg-white text-stone-600"
        >
          <Spinner className="size-6" />
          Preparing photo…
        </div>
      )}
      <ActionBar>
        <Button variant="secondary" fullWidth onClick={onSkip}>
          Skip this photo
        </Button>
      </ActionBar>
    </CardFrame>
  );
}

function BulkCardForm({ entry, position, total, carried, onSave, onSkip }: BulkCardProps) {
  const form = useItemDraft(
    () => ({
      ...(carried ? carryForward(carried.draft) : emptyDraft()),
      colors: entry.processed ? colorsFromDetection(entry.processed.colors) : [],
    }),
    carried?.touched ?? [],
  );
  const [showErrors, setShowErrors] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const carriedType = carried?.draft.subcategory ?? null;

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draftProblems(form.draft).length > 0) {
      flushSync(() => {
        setShowErrors(true);
      });
      focusFirstInvalid(formRef.current);
      return;
    }
    onSave(form.draft, [...form.touched]);
  }

  return (
    <CardFrame
      position={position}
      total={total}
      fileName={entry.fileName}
      preview={entry.previewUrl}
      note={
        carriedType && form.draft.subcategory === carriedType
          ? `${subcategoryLabel(carriedType)}, like the last one. Change it if needed.`
          : null
      }
    >
      <form ref={formRef} noValidate onSubmit={handleSubmit}>
        <ItemForm
          state={form}
          showErrors={showErrors}
          colorsDetected={entry.processed !== null}
          quick
        />
        <ActionBar>
          <Button variant="secondary" onClick={onSkip}>
            Skip
          </Button>
          <Button type="submit" className="flex-1">
            {position === total ? 'Save & finish' : 'Save & next'}
          </Button>
        </ActionBar>
      </form>
    </CardFrame>
  );
}

function CardFrame({
  position,
  total,
  fileName,
  preview,
  note = null,
  children,
}: {
  position: number;
  total: number;
  fileName: string;
  preview: string | null;
  note?: string | null;
  children: ReactNode;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  // A new card starts at the top, and screen readers hear "Photo 4 of 30".
  useEffect(() => {
    window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section aria-labelledby={`card-${String(position)}`} className="flex flex-col gap-5">
      <div className="flex items-center gap-4">
        {preview ? (
          <img
            src={preview}
            alt="The photo being tagged"
            className="aspect-[3/4] w-24 shrink-0 rounded-xl bg-white object-cover"
          />
        ) : (
          <div className="flex aspect-[3/4] w-24 shrink-0 items-center justify-center rounded-xl bg-stone-200 text-xs text-stone-500">
            No photo
          </div>
        )}
        <div className="min-w-0">
          <h2
            id={`card-${String(position)}`}
            ref={headingRef}
            tabIndex={-1}
            className="text-lg font-semibold outline-none"
          >
            Photo {position} of {total}
          </h2>
          <p className="truncate text-sm text-stone-500">{fileName}</p>
          {note ? <p className="mt-1 text-sm text-brand-800">{note}</p> : null}
        </div>
      </div>
      {children}
    </section>
  );
}

/** Thumb-reach buttons, fixed to the bottom of the screen. */
function ActionBar({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-10 border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <div className="mx-auto flex max-w-lg gap-3 px-4 py-3">{children}</div>
    </div>
  );
}
