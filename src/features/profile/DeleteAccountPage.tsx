import { Trash2 } from 'lucide-react';
import { useId, useState, type SubmitEvent } from 'react';
import { BackButton } from '@/components/ui/BackButton';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { PageHeader } from '@/components/ui/PageHeader';
import { useItems } from '@/features/closet/api';
import { useDeleteAccount } from './api';
import type { DeleteProgress } from './deleteAccount';

/** The word to type. Typing it (not just tapping) is the brake on an action with no undo. */
const CONFIRM_WORD = 'delete';

export function DeleteAccountPage() {
  const ids = useId();
  const items = useItems();
  const deletion = useDeleteAccount();
  const [typed, setTyped] = useState('');
  const confirmed = typed.trim().toLowerCase() === CONFIRM_WORD;

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!confirmed || deletion.isPending) return;
    deletion.mutate();
  }

  const itemCount = items.data?.length;
  const photosDeleted =
    deletion.progress?.step === 'account' ||
    (deletion.progress?.step === 'photos' && deletion.progress.done > 0);

  return (
    <>
      <BackButton fallback="/profile" label="Profile" />
      <PageHeader title="Delete account" />

      <section className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-950">
        <p className="font-semibold">This can&apos;t be undone.</p>
        <p className="mt-2">Deleting your account removes all of this from our servers at once:</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            {itemCount === undefined
              ? 'your closet'
              : `your ${String(itemCount)} ${itemCount === 1 ? 'item' : 'items'}`}{' '}
            and their photos
          </li>
          <li>what you wore, laundry status and your plans</li>
          <li>the outfits you were shown and how you reacted to them</li>
          <li>your profile (name and city)</li>
        </ul>
        <p className="mt-2">
          Your Google account isn&apos;t affected. You can sign in again later and start with an
          empty closet.
        </p>
      </section>

      <form noValidate onSubmit={handleSubmit} className="mt-6 flex flex-col gap-3">
        <label htmlFor={`${ids}-confirm`} className="font-medium">
          Type <span className="font-mono font-semibold">DELETE</span> to confirm
        </label>
        <input
          id={`${ids}-confirm`}
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
          }}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          disabled={deletion.isPending}
          className="min-h-12 w-full rounded-xl border border-stone-300 bg-white px-4 text-base outline-none focus:border-red-700 focus:ring-2 focus:ring-red-100 disabled:bg-stone-100"
        />
        <Button
          type="submit"
          variant="danger"
          fullWidth
          disabled={!confirmed}
          loading={deletion.isPending}
        >
          {deletion.isPending ? null : <Trash2 aria-hidden className="size-5" />}
          Delete my account
        </Button>
      </form>

      {deletion.isPending && deletion.progress ? (
        <p role="status" className="mt-3 text-sm text-stone-600">
          {progressText(deletion.progress)}
        </p>
      ) : null}

      {deletion.error ? (
        <p role="alert" className="mt-3 text-sm text-red-700">
          Couldn&apos;t finish: {deletion.error.message}. Your account is still here
          {photosDeleted ? ', but some photos were already deleted' : ''}. Check your connection and
          try again.
        </p>
      ) : null}

      <ButtonLink to="/profile" variant="secondary" fullWidth className="mt-6">
        Keep my account
      </ButtonLink>
    </>
  );
}

function progressText(progress: DeleteProgress): string {
  if (progress.step === 'account') return 'Deleting your account…';
  if (progress.total === 0) return 'Checking your photos…';
  return `Deleting photos… ${String(progress.done)} of ${String(progress.total)}`;
}
