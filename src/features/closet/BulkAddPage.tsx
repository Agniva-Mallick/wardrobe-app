import { AlertCircle, CheckCircle2, Images, X } from 'lucide-react';
import { useEffect, useId, useReducer, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { Spinner } from '@/components/ui/Spinner';
import { useSession } from '@/features/auth/authContext';
import { readAsDataUrl } from '@/lib/photos/dataUrl';
import {
  createPhotoProcessor,
  ProcessorDisposedError,
  type PhotoProcessor,
} from '@/lib/photos/photoProcessor';
import { PhotoError } from '@/lib/photos/processPhoto';
import { createTaskQueue, QueueClearedError } from '@/lib/taskQueue';
import { useCreateItem } from './api';
import { BulkCard } from './BulkCard';
import {
  bulkReducer,
  countByStatus,
  currentEntry,
  forgetBatch,
  MAX_BATCH,
  readInterruptedBatch,
  rememberBatch,
  unsavedFileNames,
  type BulkEntry,
  type Carried,
} from './bulkAdd';
import type { ItemDraft } from './itemDraft';
import { PhotoTip } from './PhotoTip';

/**
 * Bulk add (brief: ~30 items in under 10 minutes). Pick many photos → they're prepared in the
 * background, two at a time → one card per photo: type, colour, "Save & next". Each item is
 * saved the moment you move on, so an interruption loses at most the photos not yet tagged.
 *
 * Full screen (no bottom nav): a stray tab tap would otherwise throw away a half-done batch.
 */
export function BulkAddPage() {
  const userId = useSession().user.id;
  const navigate = useNavigate();
  const create = useCreateItem();
  const [entries, dispatch] = useReducer(bulkReducer, []);
  const [carried, setCarried] = useState<Carried | null>(null);
  const [interrupted, setInterrupted] = useState(() => readInterruptedBatch(userId));
  const [confirmingExit, setConfirmingExit] = useState(false);
  const [saveQueue] = useState(() => createTaskQueue(2));
  const processorRef = useRef<PhotoProcessor | null>(null);
  const nextKey = useRef(1);

  // Created in an effect (not during render) so StrictMode's mount → unmount → mount gets a
  // fresh processor instead of reusing a disposed one.
  useEffect(() => {
    const processor = createPhotoProcessor({ concurrency: 2 });
    processorRef.current = processor;
    return () => {
      processor.dispose();
      processorRef.current = null;
    };
  }, []);

  // Android Chrome's pull-to-refresh would reload the page halfway through a batch.
  useEffect(() => {
    const root = document.documentElement;
    const before = root.style.overscrollBehaviorY;
    root.style.overscrollBehaviorY = 'contain';
    return () => {
      root.style.overscrollBehaviorY = before;
    };
  }, []);

  const unsaved = unsavedFileNames(entries);
  const hasUnsaved = unsaved.length > 0;

  // Closing the tab or reloading with photos not yet saved: the browser asks first.
  useEffect(() => {
    if (!hasUnsaved) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [hasUnsaved]);

  // If it happens anyway, the next visit can say which photos weren't saved.
  useEffect(() => {
    if (entries.length > 0) rememberBatch(userId, entries);
  }, [entries, userId]);

  function addFiles(files: File[]) {
    const processor = processorRef.current;
    if (!processor) return;
    setInterrupted(null);
    const picked = files.slice(0, Math.max(0, MAX_BATCH - entries.length));
    const added = picked.map((file) => ({ file, key: `photo-${String(nextKey.current++)}` }));
    dispatch({
      type: 'added',
      entries: added.map(({ key, file }) => ({ key, fileName: file.name || 'Photo' })),
    });
    for (const { key, file } of added) {
      processor
        .process(file)
        .then(async (processed) => {
          // The thumbnail is plenty for the card preview and keeps memory low on long batches.
          const previewUrl = await readAsDataUrl(processed.thumb.blob);
          dispatch({ type: 'processed', key, processed, previewUrl });
        })
        .catch((error: unknown) => {
          if (error instanceof QueueClearedError || error instanceof ProcessorDisposedError) return;
          dispatch({
            type: 'processFailed',
            key,
            message: error instanceof PhotoError ? error.message : 'Couldn’t read this photo.',
          });
        });
    }
  }

  function save(entry: BulkEntry, draft: ItemDraft) {
    dispatch({ type: 'saving', key: entry.key, draft });
    saveQueue
      .push(() => create.mutateAsync({ draft, photo: entry.processed }))
      .then(() => {
        dispatch({ type: 'saved', key: entry.key });
      })
      .catch(() => {
        dispatch({
          type: 'saveFailed',
          key: entry.key,
          message: 'Couldn’t save. Check your connection.',
        });
      });
  }

  function leave() {
    forgetBatch(userId);
    void navigate('/closet');
  }

  const counts = countByStatus(entries);
  const needsAttention = counts.processing + counts.ready + counts.failed + counts.save_failed > 0;
  const current = currentEntry(entries);

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
      <header className="sticky top-0 z-10 -mx-4 mb-4 bg-stone-50/95 px-4 pt-1 pb-3 backdrop-blur">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              if (needsAttention) setConfirmingExit(true);
              else leave();
            }}
            className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-lg pr-3 pl-1 text-sm font-medium text-stone-600 hover:bg-stone-100"
          >
            <X aria-hidden className="size-5" />
            {entries.length > 0 && !current ? 'Close' : 'Exit'}
          </button>
          <h1 className="text-lg font-bold">Add many</h1>
          <p className="min-w-16 text-right text-sm text-stone-500" aria-live="polite">
            {entries.length > 0 ? `${String(counts.saved + counts.saving)} saved` : ''}
          </p>
        </div>
        {entries.length > 0 ? (
          <ProgressBar
            done={entries.length - counts.processing - counts.ready - counts.failed}
            total={entries.length}
          />
        ) : null}
        {confirmingExit ? (
          <div
            role="group"
            aria-label="Confirm exit"
            className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-4"
          >
            <p className="font-medium text-amber-950">
              Leave now? {unsaved.length - counts.saving}{' '}
              {unsaved.length - counts.saving === 1 ? 'photo isn’t' : 'photos aren’t'} saved yet.
            </p>
            <p className="mt-1 text-sm text-amber-900">
              Items you already saved stay in your closet.
            </p>
            <div className="mt-3 flex gap-3">
              <Button variant="secondary" className="flex-1" onClick={leave}>
                Leave
              </Button>
              <Button
                className="flex-1"
                onClick={() => {
                  setConfirmingExit(false);
                }}
              >
                Keep going
              </Button>
            </div>
          </div>
        ) : null}
      </header>

      {entries.length === 0 ? (
        <PickScreen
          interrupted={interrupted}
          onDismissInterrupted={() => {
            setInterrupted(null);
            forgetBatch(userId);
          }}
          onPick={addFiles}
        />
      ) : current ? (
        <BulkCard
          key={current.key}
          entry={current}
          position={entries.indexOf(current) + 1}
          total={entries.length}
          carried={carried}
          onSave={(draft, touched) => {
            setCarried({ draft, touched });
            save(current, draft);
          }}
          onSkip={() => {
            dispatch({ type: 'skipped', key: current.key });
          }}
          onWithoutPhoto={() => {
            dispatch({ type: 'withoutPhoto', key: current.key });
          }}
        />
      ) : (
        <Summary
          entries={entries}
          canAddMore={entries.length < MAX_BATCH}
          onRetry={(entry) => {
            if (entry.draft) save(entry, entry.draft);
          }}
          onSkip={(entry) => {
            dispatch({ type: 'skipped', key: entry.key });
          }}
          onPick={addFiles}
        />
      )}
    </div>
  );
}

function ProgressBar({ done, total }: { done: number; total: number }) {
  return (
    <div
      role="progressbar"
      aria-label="Photos done"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-200"
    >
      <div
        className="h-full rounded-full bg-brand-600 transition-[width]"
        style={{ width: `${String(total === 0 ? 0 : (done / total) * 100)}%` }}
      />
    </div>
  );
}

/** A big "choose photos" target. A <label> for a hidden multi-select file input. */
function PickPhotos({ onPick, label }: { onPick: (files: File[]) => void; label: string }) {
  const id = useId();
  return (
    <>
      <label
        htmlFor={id}
        className="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-stone-300 bg-white px-4 text-center font-medium hover:border-brand-600 has-focus-visible:ring-2 has-focus-visible:ring-brand-700"
      >
        <Images aria-hidden className="size-8 text-brand-700" strokeWidth={1.75} />
        {label}
      </label>
      <input
        id={id}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        onChange={(event: ChangeEvent<HTMLInputElement>) => {
          const files = [...(event.currentTarget.files ?? [])];
          event.currentTarget.value = '';
          if (files.length > 0) onPick(files);
        }}
      />
    </>
  );
}

function PickScreen({
  interrupted,
  onDismissInterrupted,
  onPick,
}: {
  interrupted: ReturnType<typeof readInterruptedBatch>;
  onDismissInterrupted: () => void;
  onPick: (files: File[]) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      {interrupted ? (
        <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm">
          <p className="font-medium text-amber-950">
            Your last batch stopped early: {interrupted.saved} of {interrupted.total} saved.
          </p>
          <p className="mt-1 text-amber-900">
            Not saved: {interrupted.unsaved.slice(0, 8).join(', ')}
            {interrupted.unsaved.length > 8
              ? ` and ${String(interrupted.unsaved.length - 8)} more`
              : ''}
            . Pick those photos again to finish.
          </p>
          <button
            type="button"
            onClick={onDismissInterrupted}
            className="mt-2 min-h-11 font-medium text-amber-950 underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}
      <p className="text-stone-600">
        Pick up to {MAX_BATCH} photos. Then tag them one by one: what it is, its colour, next. Each
        item is saved as you go.
      </p>
      <PickPhotos onPick={onPick} label="Choose photos" />
      <PhotoTip />
    </div>
  );
}

function Summary({
  entries,
  canAddMore,
  onRetry,
  onSkip,
  onPick,
}: {
  entries: BulkEntry[];
  canAddMore: boolean;
  onRetry: (entry: BulkEntry) => void;
  onSkip: (entry: BulkEntry) => void;
  onPick: (files: File[]) => void;
}) {
  const counts = countByStatus(entries);
  const failed = entries.filter((entry) => entry.status === 'save_failed');
  const finished = counts.saving === 0 && failed.length === 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-2 py-4 text-center">
        {finished ? (
          <CheckCircle2 aria-hidden className="size-12 text-brand-600" strokeWidth={1.5} />
        ) : counts.saving > 0 ? (
          <Spinner className="size-10 text-brand-700" />
        ) : (
          <AlertCircle aria-hidden className="size-12 text-amber-600" strokeWidth={1.5} />
        )}
        <h2 className="text-xl font-bold">{finished ? 'All done' : 'Almost done'}</h2>
        <p role="status" className="text-stone-600">
          {counts.saved} {counts.saved === 1 ? 'item' : 'items'} saved
          {counts.skipped > 0 ? `, ${String(counts.skipped)} skipped` : ''}.
          {counts.saving > 0 ? ` Uploading ${String(counts.saving)} more…` : ''}
        </p>
      </div>

      {failed.length > 0 ? (
        <ul aria-label="Not saved" className="flex flex-col gap-2">
          {failed.map((entry) => (
            <li
              key={entry.key}
              className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-3"
            >
              {entry.previewUrl ? (
                <img src={entry.previewUrl} alt="" className="size-12 rounded-lg object-cover" />
              ) : null}
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate font-medium">{entry.fileName}</p>
                <p className="text-red-800">{entry.error}</p>
              </div>
              <Button
                variant="secondary"
                className="min-h-11 px-3 text-sm"
                onClick={() => {
                  onRetry(entry);
                }}
              >
                Retry
              </Button>
              <Button
                variant="ghost"
                className="min-h-11 px-3 text-sm"
                onClick={() => {
                  onSkip(entry);
                }}
              >
                Skip
              </Button>
            </li>
          ))}
        </ul>
      ) : null}

      <ButtonLink to="/closet" fullWidth>
        See your closet
      </ButtonLink>
      {canAddMore ? <PickPhotos onPick={onPick} label="Add more photos" /> : null}
    </div>
  );
}
