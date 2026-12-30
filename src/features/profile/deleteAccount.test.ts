import { describe, expect, it, vi } from 'vitest';
import { DELETE_BATCH_SIZE, deleteAccount, type DeleteProgress } from './deleteAccount';

const USER = 'user-1';

function fakeDeps(fileCount: number) {
  const calls: string[] = [];
  const paths = Array.from({ length: fileCount }, (_, i) => `${USER}/item-${String(i)}.webp`);
  const deps = {
    photos: {
      listFolder: vi.fn((folder: string) => {
        calls.push(`list ${folder}`);
        return Promise.resolve(paths);
      }),
      remove: vi.fn((batch: readonly string[]) => {
        calls.push(`remove ${String(batch.length)}`);
        return Promise.resolve();
      }),
    },
    deleteUser: vi.fn(() => {
      calls.push('delete user');
      return Promise.resolve();
    }),
  };
  return { deps, calls, paths };
}

describe('deleteAccount', () => {
  it('deletes every photo in batches, then the account', async () => {
    const { deps, calls, paths } = fakeDeps(DELETE_BATCH_SIZE * 2 + 50);
    const progress: DeleteProgress[] = [];

    await deleteAccount(USER, deps, (p) => progress.push(p));

    expect(calls).toEqual(['list user-1', 'remove 100', 'remove 100', 'remove 50', 'delete user']);
    expect(deps.photos.remove.mock.calls.flatMap(([batch]) => batch)).toEqual(paths);
    expect(progress).toEqual([
      { step: 'photos', done: 0, total: 250 },
      { step: 'photos', done: 100, total: 250 },
      { step: 'photos', done: 200, total: 250 },
      { step: 'photos', done: 250, total: 250 },
      { step: 'account' },
    ]);
  });

  it('deletes the account straight away when there are no photos', async () => {
    const { deps, calls } = fakeDeps(0);
    await deleteAccount(USER, deps);
    expect(calls).toEqual(['list user-1', 'delete user']);
  });

  it('keeps the account when a photo batch fails', async () => {
    const { deps } = fakeDeps(150);
    deps.photos.remove.mockRejectedValueOnce(new Error('network down'));

    await expect(deleteAccount(USER, deps)).rejects.toThrow('network down');
    expect(deps.deleteUser).not.toHaveBeenCalled();
  });

  it('passes on a failure to delete the account', async () => {
    const { deps } = fakeDeps(2);
    deps.deleteUser.mockRejectedValueOnce(new Error('photos still stored'));
    await expect(deleteAccount(USER, deps)).rejects.toThrow('photos still stored');
  });
});
