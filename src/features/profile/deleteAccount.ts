import type { PhotoStore } from '@/lib/photos/types';

/** Photos per Storage delete request: small requests, so a big closet shows real progress. */
export const DELETE_BATCH_SIZE = 100;

export type DeleteProgress = { step: 'photos'; done: number; total: number } | { step: 'account' };

export interface DeleteAccountDeps {
  photos: Pick<PhotoStore, 'listFolder' | 'remove'>;
  /** Deletes the user; every row cascades (supabase/migrations/…_delete_account.sql). */
  deleteUser: () => Promise<void>;
}

/**
 * Deletes the signed-in user's photos, then the account itself.
 *
 * Photos go first because the database refuses to delete an account that still has photos
 * (storage rows aren't linked to the user, so they would be orphaned). If anything fails, the
 * account is still there and running this again finishes the job: it lists whatever is left.
 */
export async function deleteAccount(
  userId: string,
  deps: DeleteAccountDeps,
  onProgress: (progress: DeleteProgress) => void = () => undefined,
): Promise<void> {
  const paths = await deps.photos.listFolder(userId);
  onProgress({ step: 'photos', done: 0, total: paths.length });

  for (let start = 0; start < paths.length; start += DELETE_BATCH_SIZE) {
    const batch = paths.slice(start, start + DELETE_BATCH_SIZE);
    await deps.photos.remove(batch);
    onProgress({ step: 'photos', done: start + batch.length, total: paths.length });
  }

  onProgress({ step: 'account' });
  await deps.deleteUser();
}
