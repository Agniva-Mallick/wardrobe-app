import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useCallback } from 'react';
import { localIsoDate } from '@/engine/dates';
import { demoRows, type DemoClosetId } from '@/engine/demo/closets';
import { useSession } from '@/features/auth/authContext';
import { newPhotoPaths } from '@/lib/photos/paths';
import { forgetPhotoPaths } from '@/lib/photos/photoUrls';
import type { ProcessedPhoto } from '@/lib/photos/processPhoto';
import { supabasePhotoStore } from '@/lib/photos/supabasePhotoStore';
import { supabase } from '@/lib/supabase/client';
import type { Item, ItemUpdate } from '@/lib/supabase/types';
import { draftToRow, type ItemDraft } from './itemDraft';

/**
 * The whole (non-archived) closet is ONE query. 80–100 rows is a few KB, so filtering and the
 * detail page work from the cache with no extra requests (and offline once loaded).
 */
export const itemKeys = {
  all: (userId: string) => ['items', userId] as const,
};

function itemsQuery(userId: string) {
  return queryOptions({
    queryKey: itemKeys.all(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('items')
        .select('*')
        .is('archived_at', null)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

export function useItems() {
  return useQuery(itemsQuery(useSession().user.id));
}

/** One item from the closet list. `data` is null when it doesn't exist (or was archived). */
export function useItem(id: string) {
  return useQuery({
    ...itemsQuery(useSession().user.id),
    select: useCallback((items: Item[]) => items.find((item) => item.id === id) ?? null, [id]),
  });
}

function replaceInCache(queryClient: QueryClient, userId: string, item: Item) {
  queryClient.setQueryData<Item[]>(itemKeys.all(userId), (items) =>
    items?.map((existing) => (existing.id === item.id ? item : existing)),
  );
}

/** Uploads full + thumb. If either fails, removes whatever did upload and rethrows. */
async function uploadPhoto(userId: string, itemId: string, photo: ProcessedPhoto) {
  const paths = newPhotoPaths(userId, itemId, {
    full: photo.full.blob.type,
    thumb: photo.thumb.blob.type,
  });
  const results = await Promise.allSettled([
    supabasePhotoStore.upload(paths.photoPath, photo.full.blob),
    supabasePhotoStore.upload(paths.thumbPath, photo.thumb.blob),
  ]);
  const failed = results.find((result) => result.status === 'rejected');
  if (failed) {
    await removeQuietly([paths.photoPath, paths.thumbPath]);
    throw failed.reason;
  }
  return paths;
}

/** Best-effort cleanup: a leftover file wastes storage but must not hide the real error. */
async function removeQuietly(paths: readonly (string | null)[]) {
  const existing = paths.filter((path): path is string => path !== null);
  if (existing.length === 0) return;
  try {
    await supabasePhotoStore.remove(existing);
    await forgetPhotoPaths(existing);
  } catch (error) {
    console.warn('Could not delete photo files', existing, error);
  }
}

interface CreateItemInput {
  draft: ItemDraft;
  photo: ProcessedPhoto | null;
}

/**
 * Upload first, then insert the row. The other order could leave a row pointing at a photo
 * that never arrived; this order can at worst leave an orphan file, which we delete on failure.
 */
export function useCreateItem() {
  const userId = useSession().user.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ draft, photo }: CreateItemInput) => {
      const id = crypto.randomUUID(); // known before the insert, so it can name the files
      const paths = photo ? await uploadPhoto(userId, id, photo) : null;
      const { data, error } = await supabase
        .from('items')
        .insert({
          id,
          ...draftToRow(draft),
          photo_path: paths?.photoPath ?? null,
          thumb_path: paths?.thumbPath ?? null,
        })
        .select()
        .single();
      if (error) {
        await removeQuietly([paths?.photoPath ?? null, paths?.thumbPath ?? null]);
        throw error;
      }
      return data;
    },
    onSuccess: (item) => {
      queryClient.setQueryData<Item[]>(itemKeys.all(userId), (items) =>
        items ? [item, ...items] : undefined,
      );
    },
  });
}

interface SaveItemInput {
  item: Item;
  draft: ItemDraft;
  /** A new photo replaces the old one; null keeps it. */
  newPhoto: ProcessedPhoto | null;
}

/** Edit: new photo goes to NEW paths (immutable, see paths.ts); old files go after the update. */
export function useSaveItem() {
  const userId = useSession().user.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ item, draft, newPhoto }: SaveItemInput) => {
      const paths = newPhoto ? await uploadPhoto(userId, item.id, newPhoto) : null;
      const { data, error } = await supabase
        .from('items')
        .update({
          ...draftToRow(draft),
          ...(paths ? { photo_path: paths.photoPath, thumb_path: paths.thumbPath } : {}),
        })
        .eq('id', item.id)
        .select()
        .single();
      if (error) {
        if (paths) await removeQuietly([paths.photoPath, paths.thumbPath]);
        throw error;
      }
      if (paths) await removeQuietly([item.photo_path, item.thumb_path]);
      return data;
    },
    onSuccess: (item) => {
      replaceInCache(queryClient, userId, item);
    },
  });
}

/** The quick changes on the detail page (status, lent to, favourite). */
export type ItemPatch = Pick<ItemUpdate, 'status' | 'lent_to' | 'wears_since_wash' | 'favorite'>;

/**
 * Optimistic: the chip changes the moment it's tapped. On failure the closet is refetched
 * (not rolled back to a snapshot, which could undo a second tap made in the meantime).
 */
export function usePatchItem() {
  const userId = useSession().user.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: ItemPatch }) => {
      const { data, error } = await supabase
        .from('items')
        .update(patch)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onMutate: async ({ id, patch }) => {
      await queryClient.cancelQueries({ queryKey: itemKeys.all(userId) });
      queryClient.setQueryData<Item[]>(itemKeys.all(userId), (items) =>
        items?.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      );
    },
    onSuccess: (item) => {
      replaceInCache(queryClient, userId, item);
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: itemKeys.all(userId) });
    },
  });
}

/**
 * The same change for many items in one request (laundry: "back from wash", "send to laundry").
 * Optimistic like `usePatchItem`; on failure the closet is refetched.
 */
export function usePatchItems() {
  const userId = useSession().user.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ ids, patch }: { ids: readonly string[]; patch: ItemPatch }) => {
      if (ids.length === 0) return [];
      const { data, error } = await supabase
        .from('items')
        .update(patch)
        .in('id', [...ids])
        .select();
      if (error) throw error;
      return data;
    },
    onMutate: async ({ ids, patch }) => {
      await queryClient.cancelQueries({ queryKey: itemKeys.all(userId) });
      const changed = new Set(ids);
      queryClient.setQueryData<Item[]>(itemKeys.all(userId), (items) =>
        items?.map((item) => (changed.has(item.id) ? { ...item, ...patch } : item)),
      );
    },
    onSuccess: (updated) => {
      for (const item of updated) replaceInCache(queryClient, userId, item);
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: itemKeys.all(userId) });
    },
  });
}

/**
 * "Delete" = archive (wear history stays consistent), but the photos are deleted for real.
 * Files go FIRST: if that fails nothing has changed and the user can retry; if the row update
 * then fails, the item is still listed (as a colour tile) and a retry finishes the job. Either
 * way, "Deleted" is never shown while the photo still exists.
 */
export function useArchiveItem() {
  const userId = useSession().user.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (item: Item) => {
      const paths = [item.photo_path, item.thumb_path].filter((path) => path !== null);
      if (paths.length > 0) {
        await supabasePhotoStore.remove(paths);
        await forgetPhotoPaths(paths);
      }
      const { error } = await supabase
        .from('items')
        .update({ archived_at: new Date().toISOString(), photo_path: null, thumb_path: null })
        .eq('id', item.id);
      if (error) throw error;
      return item.id;
    },
    onSuccess: (id) => {
      queryClient.setQueryData<Item[]>(itemKeys.all(userId), (items) =>
        items?.filter((item) => item.id !== id),
      );
    },
  });
}

/** Inserts a demo closet (~30 photo-less items, `is_demo`) in one request. */
export function useLoadDemoCloset() {
  const userId = useSession().user.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (closet: DemoClosetId) => {
      const { data, error } = await supabase
        .from('items')
        .insert(demoRows(closet, localIsoDate()))
        .select();
      if (error) throw error;
      return data;
    },
    onSuccess: (inserted) => {
      queryClient.setQueryData<Item[]>(itemKeys.all(userId), (items) => [
        ...inserted,
        ...(items ?? []),
      ]);
    },
  });
}

/**
 * Deletes every demo item (not archive: they aren't the user's clothes, and archived copies would
 * pile up with each load). A photo the user added to a demo item is removed from storage first.
 */
export function useClearDemoItems() {
  const userId = useSession().user.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const cached = queryClient.getQueryData<Item[]>(itemKeys.all(userId)) ?? [];
      const paths = cached
        .filter((item) => item.is_demo)
        .flatMap((item) => [item.photo_path, item.thumb_path])
        .filter((path) => path !== null);
      if (paths.length > 0) {
        await supabasePhotoStore.remove(paths);
        await forgetPhotoPaths(paths);
      }
      const { error } = await supabase.from('items').delete().eq('is_demo', true);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.setQueryData<Item[]>(itemKeys.all(userId), (items) =>
        items?.filter((item) => !item.is_demo),
      );
    },
  });
}
