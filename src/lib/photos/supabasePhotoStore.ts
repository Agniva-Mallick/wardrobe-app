import { supabase } from '@/lib/supabase/client';
import { PHOTO_CONFIG } from './config';
import type { PhotoStore } from './types';

/** Private bucket created in supabase/migrations/…_storage.sql (1 MiB, WebP/JPEG only). */
const BUCKET = 'closet';
const LIST_PAGE_SIZE = 100;

export const supabasePhotoStore: PhotoStore = {
  async upload(path, blob) {
    const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
      contentType: blob.type,
      cacheControl: String(PHOTO_CONFIG.cacheControlSeconds),
      upsert: false,
    });
    if (error) throw error;
  },

  async remove(paths) {
    if (paths.length === 0) return;
    const { error } = await supabase.storage.from(BUCKET).remove([...paths]);
    if (error) throw error;
  },

  async listFolder(folder) {
    const paths: string[] = [];
    // Storage lists 100 entries per request by default; page through so a big closet (two
    // files per item) is listed completely.
    for (let offset = 0; ; offset += LIST_PAGE_SIZE) {
      const { data, error } = await supabase.storage
        .from(BUCKET)
        .list(folder, { limit: LIST_PAGE_SIZE, offset, sortBy: { column: 'name', order: 'asc' } });
      if (error) throw error;
      // Sub-folders come back with id null; photos are stored directly in the user's folder.
      for (const entry of data) if (entry.id !== null) paths.push(`${folder}/${entry.name}`);
      if (data.length < LIST_PAGE_SIZE) return paths;
    }
  },

  async signUrls(paths, expiresInSeconds) {
    if (paths.length === 0) return new Map();
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrls([...paths], expiresInSeconds);
    if (error) throw error;
    const urls = new Map<string, string>();
    for (const entry of data) {
      if (entry.path && entry.signedUrl && !entry.error) urls.set(entry.path, entry.signedUrl);
    }
    return urls;
  },
};
